import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Playback } from '../src/client/net.ts'
import { getCircuit } from '../src/shared/circuit.ts'
import { FIXED, START_TIME } from '../src/shared/data.ts'
import type { RaceStart, State } from '../src/shared/protocol.ts'
import { Heat, IDLE } from '../src/shared/race.ts'

const gas = { ...IDLE, gas: 1 }
function setup(track: number) {
  const start: RaceStart = {
    type: 'race',
    track,
    seed: 723,
    level: 2,
    code: '',
    cup: true,
    roster: Array.from({ length: 6 }, (_, i) => ({
      bot: i !== 0,
      slot: i,
      id: String(i),
      name: 'Car' + i,
      model: i,
      paint: i,
    })),
  }
  const server = new Heat(getCircuit(track), start.roster, start.seed, start.level)
  server.inputs[0] = gas
  const client = new Playback(start, '0')
  function snapshot(): State {
    return structuredClone({
      type: 'state',
      tick: server.tick,
      cars: server.cars,
      inputs: server.inputs,
      finishBy: server.finishBy,
      done: server.done,
    })
  }
  return { server, client, snapshot }
}

for (const [track, hz] of [
  [0, 60],
  [1, 120],
  [2, 90],
  [8, 144],
])
  test('The field keeps moving at ' + hz + ' Hz through stalls and bursts on track ' + track, () => {
    const { server, client, snapshot } = setup(track)
    const pending: State[] = []
    let last = client.cars,
      clock = client.clock,
      moving = 0
    const hzMs = 1000 / hz
    for (let frame = 0; frame < 15 * hz; frame++) {
      const ms = frame * hzMs
      const tick = Math.floor(ms * 0.06 + 1e-7)
      if (frame === 0) pending.push(snapshot())
      while (server.tick < tick) {
        server.step()
        if (server.tick % 3 === 0) pending.push(snapshot())
      }
      // Block delivery for almost half a second, then deliver the full burst.
      if (ms % 2300 < 1850) while (pending.length) client.push(pending.shift()!, ms)
      client.sample(ms, gas, 0)
      assert.ok(client.clock >= clock - 1e-8)
      clock = client.clock
      for (let i = 1; i < 6; i++) {
        const v = client.cars[i],
          d = v.s - last[i].s
        assert.ok(Number.isFinite(d))
        if (v.speed > 10 && last[i].speed > 10) {
          assert.ok(d > 0.0001, 'A moving bot froze or moved backwards on frame ' + frame)
          assert.ok(d < 80 / hz, 'A bot jumped forward on frame ' + frame)
          moving++
        }
        const arm = client.c.forkAt(v.s)
        if (arm) assert.ok(Math.abs(v.x) >= arm.inner)
        assert.ok(Math.abs(v.s - server.cars[i].s) < 1.6, 'Predicted bot diverged from the server')
      }
      last = client.cars
    }
    assert.ok(moving > hz * 40)
  })

test('Solo pause, late packets and a stalled connection cannot advance the race indefinitely', () => {
  const { server, client, snapshot } = setup(5)
  while (server.tick < 540) server.step()
  const event = snapshot(),
    unchanged = structuredClone(event)
  client.push(event, 0)
  client.sample(0, gas, 0)
  const stopped = client.clock
  client.resume()
  client.sample(30000, gas, 0)
  assert.equal(client.clock, stopped)
  for (let i = 0; i < 3; i++) server.step()
  client.push(snapshot(), 30050)
  client.push(event, 30051)
  client.sample(30055, gas, 0)
  assert.equal(client.state?.tick, 543)
  assert.ok(Math.abs(client.clock - stopped - 0.055) < 1e-6)
  for (let i = 1; i < 120; i++) client.sample(30055 + (i * 1000) / 60, gas, 0)
  assert.ok(client.clock - server.clock <= 0.60001)
  assert.deepEqual(event, unchanged)
})

test('Prediction cannot record a lap or a result before the authoritative timing packet', () => {
  const { client, server, snapshot } = setup(6)
  server.tick = Math.round((60 + START_TIME) / FIXED)
  const me = server.cars[0]
  me.s = server.c.length * 3 - 0.13
  me.speed = 26
  me.laps = [20, 20]
  me.checkpoint = server.c.checkpoints.length - 1
  me.time = 40
  client.push(snapshot(), 0)
  client.sample(0, gas, 110)
  assert.equal(client.cars[0].finished, 0)
  assert.equal(client.cars[0].laps.length, 2)
  server.step()
  assert.ok(me.finished > 0)
  client.push(snapshot(), 50)
  client.sample(50, gas, 110)
  assert.deepEqual(client.cars, server.cars)
})
