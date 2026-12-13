import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finishRound, POINTS, restoreCup, standings, startCup } from '../src/client/championship.ts'
import { SLOTS, SERIES_SIZE } from '../src/shared/data.ts'
import { cpuPilot, gridCar } from '../src/shared/race.ts'
import { Rooms, type Peer } from '../src/shared/rooms.ts'
import type { FinishRecord } from '../src/shared/records.ts'

const grid = Array.from({ length: SLOTS }, (_, i) => ({ model: i, paint: i, name: 'D' + i }))

for (const first of [0, SERIES_SIZE])
  test(
    (first ? 'Grand Prix' : 'Originals') +
      ' all five rounds persist the same drivers, award points once, and settle the bots',
    () => {
      let cup = startCup(grid[0], 2, 2113, first)
      const records: FinishRecord[] = []
      const driverKey = 'abcd'.repeat(16)
      let opponents: unknown
      for (let track = first; track < first + SERIES_SIZE; track++) {
        const rooms = new Rooms(false, (r) => records.push(r))
        const human: Peer = { id: 'D' + track, send: () => {} }
        rooms.handle(human, {
          type: 'join',
          mode: 'cup',
          level: cup.level,
          track,
          cupSeed: cup.seed,
          profile: cup.driver,
          driverKey,
        })
        rooms.handle(human, { type: 'start' })
        rooms.step()
        const heat = human.room!.heat!
        const ai = heat.drivers.slice(1)
        if (track === first) opponents = ai
        assert.deepEqual(ai, opponents)
        assert.equal(heat.difficulty, 2)
        // The server should settle all remaining racing positions as soon as
        // the first human crosses the finish line in an individual event.
        while (heat.clock < 40) rooms.step()
        heat.cars[0] = gridCar(0)
        heat.cars[0].s = heat.c.length * 3 - 0.1
        heat.cars[0].speed = 18
        heat.cars[0].laps = [16, 17]
        heat.cars[0].checkpoint = heat.c.checkpoints.length - 1
        heat.cars[0].time = 33

        rooms.step()
        assert.ok(heat.done)
        assert.equal(rooms.rooms.size, 0)
        assert.ok(heat.cars.every((car) => car.finished > 0))
        const times = heat.cars.map((v) => v.finished)
        assert.ok(finishRound(cup, track, heat.drivers, times))
        assert.equal(finishRound(cup, track, heat.drivers, times), false)
        assert.equal(
          standings(cup).reduce((n, d) => n + d.points, 0),
          (track - first + 1) * POINTS.reduce<number>((a, b) => a + b, 0),
        )
        const restored = restoreCup(JSON.parse(JSON.stringify(cup)))
        assert.deepEqual(restored, cup)
        cup = restored!
      }
      assert.equal(standings(cup)[0].points, 75)
      assert.equal(standings(cup)[0].wins, 5)
      assert.equal(records.length, 5)
      assert.ok(
        records.every(
          (r, i) => r.mode === 'cup' && r.key === driverKey && r.track === first + i && r.botLevel === 2,
        ),
      )
    },
  )

test('The final table uses wins and total time to break ties and gives a DNF no points', () => {
  const cup = startCup(grid[0], 3, 78)
  assert.ok(finishRound(cup, 0, grid, [50, 46, 51, 54, 57, 0]))
  assert.ok(finishRound(cup, 1, grid, [47, 52, 53, 55, 58, 0]))
  const results = standings(cup)
  assert.equal(results[0].points, results[1].points)
  assert.equal(results[0].slot, 0)
  assert.equal(results[5].points, 0)
  assert.equal(results[5].lastPosition, 0)
  assert.equal(restoreCup({ ...cup, rounds: [[1]] }), undefined)
  assert.equal(restoreCup({ ...cup, level: -1 }), undefined)
  assert.equal(restoreCup({ ...cup, driver: { ...grid[0], model: 64 } }), undefined)
})

test('Public drivers never join a personal cup and only a solo heat accepts pause', () => {
  const r = new Rooms()
  const first: Peer = { id: 'a', send: () => {} }
  const second: Peer = { id: 'b', send: () => {} }
  const setup = { type: 'join', track: 0, profile: grid[1] } as const
  r.handle(first, { ...setup, mode: 'cup', cupSeed: 234, level: 1 })
  r.handle(second, { ...setup, mode: 'public', level: 232 })
  assert.notEqual(first.room, second.room)
  for (const p of [first, second]) r.handle(p, { type: 'start' })
  r.step()
  assert.equal(first.room?.heat?.difficulty, 1)
  assert.equal(second.room?.heat?.difficulty, 2)
  for (const p of [first, second]) r.handle(p, { type: 'pause', paused: true })
  for (let n = 0; n < 50; n++) r.step()
  assert.equal(first.room?.heat?.tick, 0)
  assert.equal(second.room?.heat?.tick, 50)
  r.handle(first, { type: 'pause', paused: false })
  r.step()
  assert.equal(first.room?.heat?.tick, 1)
})
test('Driver fingerprints stay out of the race feed, and opting out publishes nothing', () => {
  const saved: FinishRecord[] = []
  const key = '7a'.repeat(32)
  const rooms = new Rooms(false, (r) => saved.push(r))
  const player: Peer = { id: 'one', send: (event) => assert.equal(JSON.stringify(event).includes(key), false) }
  const guest: Peer = { id: 'two', send: (event) => assert.equal(JSON.stringify(event).includes(key), false) }
  const setup = { type: 'join', mode: 'public', track: 0, level: 0 } as const
  rooms.handle(player, { ...setup, profile: grid[0], driverKey: key })
  rooms.handle(guest, { ...setup, profile: grid[4] })
  rooms.handle(player, { type: 'start' })
  for (let i = 0; i < 13000 && rooms.rooms.size; i++) {
    if (i % 10 === 1) {
      for (const p of [player, guest]) {
        const heat = p.room?.heat
        if (heat)
          rooms.handle(p, {
            type: 'drive',
            controls: cpuPilot(heat.c, heat.cars, p.slot!, 0.6, 2, heat.drivers[p.slot!].model),
          })
      }
    }
    rooms.step()
  }
  assert.equal(saved.length, 1)
  assert.equal(saved[0].name, 'D0')
  assert.equal(saved[0].key, key)
})

test('Mixed schedules survive reload, reject out-of-order rounds and migrate older saves', () => {
  const tracks = [9, 1, 6, 0, 4]
  const cup = startCup(grid[0], 2, 123, 0, tracks)
  const times = [60, 61, 62, 63, 64, 65]
  assert.equal(finishRound(cup, 0, grid, times), false)
  assert.ok(finishRound(cup, 9, grid, times))
  const saved = restoreCup(JSON.parse(JSON.stringify(cup)))!
  assert.deepEqual(saved.tracks, tracks)
  assert.ok(finishRound(saved, 1, grid, times))
  assert.equal(restoreCup({ ...cup, tracks: [0, 1, 2, 3, 10] }), undefined)
  assert.deepEqual(restoreCup({ ...startCup(grid[0], 2, 123, 5), tracks: undefined })?.tracks, [5, 6, 7, 8, 9])
})
