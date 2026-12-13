import { test } from 'node:test'
import assert from 'node:assert/strict'
import { circleDiff, getCircuit, lateral } from '../src/shared/circuit.ts'
import { FIXED, LAPS, RADIUS, SLOTS, TRACKS, type Driver } from '../src/shared/data.ts'
import {
  RECOVERY_DISTANCE,
  advance,
  formatTime,
  gridCar,
  Heat,
  IDLE,
  ranking,
  sanitizeInput,
} from '../src/shared/race.ts'

function contestants() {
  return Array.from({ length: SLOTS }, (_, i): Driver => ({
    id: String(i),
    slot: i,
    paint: i,
    model: i,
    bot: true,
    name: 'Racer ' + i,
  }))
}
for (const [index, track] of TRACKS.entries()) {
  test(track.name + ' has a closed, driveable ribbon without overlapping edges', () => {
    const c = getCircuit(index)
    assert.ok(c.length > (index < 5 ? 650 : 550))
    assert.ok(c.position(0).distanceTo(c.position(c.length)) < 1e-6)
    assert.ok(c.position(-1).distanceTo(c.position(c.length - 1)) < 1e-6)
    for (let i = 0; i < c.size; i += 7) {
      const f = c.samples[i]
      assert.ok(Math.abs(f.n.length() - 1) < 1e-6)
      assert.ok(Math.abs(f.ahead.dot(f.n)) < 1e-6)
      assert.ok(Math.abs(f.right.dot(f.n)) < 1e-6)
      assert.ok(Math.abs(f.k) * c.gate < 0.94)
      assert.ok(
        Math.abs(c.position(c.step * i, c.gate).length() - RADIUS - f.elevation - f.bank * c.gate) < 1e-5,
      )
      assert.ok(Math.abs(lateral(f, c.gate).angleTo(f.n) * RADIUS - c.gate) < 1e-5)
      const separation = Math.ceil(25 / c.step)
      for (let j = i + separation; j < i + c.size - separation; j += 9) {
        const g = c.samples[j % c.size]
        const gap = f.n.distanceTo(g.n) * RADIUS
        if (gap > c.def.width + 1) continue
        const high = f.elevation > g.elevation
        const top = (high ? i : j) * c.step,
          bottom = (high ? j : i) * c.step
        assert.ok(
          c.crossings.some(
            ({ over, under }) =>
              Math.abs(circleDiff(top - over, c.length)) < 20 &&
              Math.abs(circleDiff(bottom - under, c.length)) < 20,
          ),
          'Unexpected intersection at sample ' + i,
        )
        const clearance = Math.abs(f.elevation - g.elevation) - c.gate * (Math.abs(f.bank) + Math.abs(g.bank))
        assert.ok(clearance > 9, 'Insufficient clearance at sample ' + i)
      }
    }
  })

  if (index < 5)
    test(track.name + ' has grade-separated crossings with flat decks', () => {
      const c = getCircuit(index)
      assert.ok(c.crossings.length >= 1)
      for (const { over, under } of c.crossings) {
        const top = c.frame(over),
          bottom = c.frame(under)
        assert.ok(top.n.distanceTo(bottom.n) * RADIUS < 0.001)
        assert.ok(Math.abs(top.ahead.dot(bottom.ahead)) < 0.4)
        assert.ok(top.elevation - bottom.elevation >= 10)
        assert.equal(c.bridgeLift(under), 0)
        for (let d = -10; d <= 10; d++) {
          const f = c.frame(over + d)
          assert.ok(Math.abs(f.elevation - top.elevation) < 1e-4)
          assert.ok(Math.abs(f.bank) < 1e-4)
        }
      }
    })

  test(track.name + ' supports complete six-car heats with consistent timing', () => {
    const circuit = getCircuit(index)
    for (const seed of [0, 2, 15, 4106]) {
      const sim = new Heat(circuit, contestants(), seed)
      let height = 0,
        boosted = false
      while (!sim.done && sim.tick < 9500) {
        sim.step()
        for (const v of sim.cars) {
          assert.ok(Number.isFinite(v.s) && Math.abs(v.x) <= circuit.outer(v.s) + RECOVERY_DISTANCE + 2)
          const arm = circuit.forkAt(v.s)
          if (arm) assert.ok(Math.abs(v.x) >= arm.inner)
          height = Math.max(v.air, height)
          if (v.boost > 0) boosted = true
          if (v.air > 0.1)
            for (const { under } of circuit.crossings)
              assert.ok(
                Math.abs(circleDiff(v.s - under, circuit.length)) > circuit.gate + 2,
                'A jump intersects the underpass',
              )
        }
      }
      for (const v of sim.cars) {
        assert.equal(v.laps.length, LAPS)
        assert.ok(v.laps.every((t) => t > 8 && t < 60))
        assert.ok(v.finished > 45 && v.finished < 125)
        assert.ok(Math.abs(v.finished - v.laps.reduce((x, y) => x + y)) < 0.0001)
      }
      assert.ok(sim.done)
      const order = ranking(sim.cars)
      assert.equal(sim.cars[order[0]].finished, Math.min(...sim.cars.map((v) => v.finished)))
      if (circuit.jumps.length) assert.ok(height > 1)
      if (circuit.boosts.length) assert.ok(boosted)
    }
  })
}

test('countdown locks the grid, lap time excludes it and recovery cannot skip a lap', () => {
  const drivers = contestants().slice(0, 1)
  drivers[0].bot = false
  const c = getCircuit(0)
  const game = new Heat(c, drivers)
  game.inputs[0] = { ...IDLE, gas: 1 }
  for (let i = 0; i < 180; i++) game.step()
  assert.deepEqual(game.cars[0], gridCar(0))
  while (game.clock < 1) game.step()
  assert.ok(game.cars[0].speed > 9)
  game.cars[0].s = c.length * 0.63
  game.inputs[0] = { ...IDLE, reset: true }
  game.step()
  assert.equal(game.cars[0].laps.length, 0)
  assert.equal(game.cars[0].s, -6)
  assert.ok(game.cars[0].recovery > 1)
})

test('brake, reverse, charge a drift and release a boost', () => {
  const c = getCircuit(0),
    d = contestants()[0],
    v = gridCar(0)
  for (let i = 0; i < 60; i++) advance(v, d, { ...IDLE, brake: 1 }, c, FIXED)
  assert.ok(v.speed < 0)
  v.speed = 23
  v.s = 0
  v.x = -2.1
  v.yaw = 0
  for (let i = 0; i < 35; i++) advance(v, d, { ...IDLE, gas: 1, drift: true, steer: 0.98 }, c, FIXED)
  assert.ok(v.charge > 0.62)
  advance(v, d, { ...IDLE, gas: 1 }, c, FIXED)
  assert.ok(v.boost > 0.5)
  assert.equal(v.charge, 0)
})

test('blocking an idle car cannot hang a heat forever', () => {
  const drivers = contestants()
  drivers[0].bot = false
  const game = new Heat(getCircuit(2), drivers)
  while (!game.done && game.tick < 14000) game.step()
  assert.ok(game.done)
  assert.equal(game.cars[0].finished, 0)
  assert.ok(game.cars.slice(1).every((x) => x.finished > 0))
})
test('ignores invalid controls and formats rollover times', () => {
  assert.deepEqual(sanitizeInput({ gas: Infinity, brake: -5, drift: true, steer: -10 }), {
    ...IDLE,
    drift: true,
    steer: -1,
  })
  assert.equal(formatTime(59.9996), '1:00.000')
  assert.equal(formatTime(60.001), '1:00.001')
  assert.equal(formatTime(Infinity), '--:--.---')
})

test('A side impact carries a rival beyond the road edge and reset returns it to the track', () => {
  const c = getCircuit(0)
  const heat = new Heat(
    c,
    contestants()
      .slice(0, 2)
      .map((d) => ({ ...d, bot: false })),
  )
  while (heat.clock < 0) heat.step()
  const [a, b] = heat.cars
  Object.assign(a, { s: 0, x: c.gate - 4.4, speed: 28, yaw: 0.65 })
  Object.assign(b, { s: 0, x: c.gate - 1.3, speed: 22 })
  heat.step()
  assert.ok(b.shove > 0)
  for (let i = 0; i < 15; i++) heat.step()
  assert.ok(b.x > c.gate)
  heat.inputs[1] = { ...IDLE, reset: true }
  heat.step()
  assert.ok(Math.abs(b.x) < c.gate && b.shove === 0)
})

function contactHeat() {
  // Isolate contact from cornering without changing the cached circuit.
  const straight = Object.assign(Object.create(getCircuit(0)), { curvature: () => 0 })
  const heat = new Heat(
    straight,
    contestants()
      .slice(0, 2)
      .map((d) => ({ ...d, model: 0, bot: false })),
  )
  while (heat.clock < 0) heat.step()
  const [a, b] = heat.cars
  Object.assign(a, { s: 0, x: -1.35 })
  Object.assign(b, { s: 0, x: 1.35 })
  return { heat, a, b }
}

test('Cars under equal side pressure stay together without a delayed rebound', () => {
  const { heat, a, b } = contactHeat()
  a.slip = 5
  b.slip = -5
  for (let i = 0; i < 30; i++) {
    heat.step()
    assert.ok(Math.abs(b.x - a.x - 2.75) < 1e-8)
    assert.ok(Math.abs(a.x + b.x) < 1e-8)
  }
})

test('A sideways push moves both cars together without a steering kick', () => {
  const { heat, a, b } = contactHeat()
  a.shove = 7
  for (let i = 0; i < 15; i++) {
    heat.step()
    assert.ok(b.shove > 0 && Math.abs(a.shove - b.shove) < 1e-8)
    assert.ok(Math.abs(b.x - a.x - 2.75) < 1e-8)
    assert.equal(a.yaw, 0)
    assert.equal(b.yaw, 0)
  }
  assert.ok(b.x > 2.5)
})

test('Overlapping doors slide past without catching on the other car', () => {
  for (const offset of [-1.8, -1.1, -0.5, 0.5, 1.1, 1.8]) {
    const { heat, a, b } = contactHeat()
    a.s = offset
    heat.step()
    assert.equal(a.s, offset)
    assert.equal(b.s, 0)
    assert.ok(Math.abs(b.x - a.x - 2.75) < 1e-8)
  }
})

test('A rear bump matches speeds instead of launching the leading car', () => {
  const { heat, a, b } = contactHeat()
  Object.assign(a, { s: -5.14, x: 0, speed: 26 })
  Object.assign(b, { x: 0, speed: 14 })
  heat.step()
  assert.ok(a.speed > 14 && a.speed < 26)
  assert.ok(Math.abs(a.speed - b.speed) < 1e-8)
  for (let i = 0; i < 15; i++) heat.step()
  assert.ok(Math.abs(b.s - a.s - 5.134) < 1e-8)
})

test('A driver leaning into a rival can hold contact under power', () => {
  const { heat, a, b } = contactHeat()
  Object.assign(a, { x: -1.46, speed: 20, yaw: 0.14 })
  Object.assign(b, { x: 1.46, speed: 20 })
  heat.inputs[0] = heat.inputs[1] = { ...IDLE, gas: 1 }
  for (let i = 0; i < 36; i++) {
    const lastX = a.x
    heat.step()
    assert.ok(a.x > lastX, 'The pushing driver keeps moving into the turn')
    assert.ok(b.x - a.x < 3, 'The cars stay within rubbing distance')
  }
  assert.ok(b.x > 3 && a.speed > 23 && b.speed > 23)
})
