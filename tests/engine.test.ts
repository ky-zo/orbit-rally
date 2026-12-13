import { test } from 'node:test'
import assert from 'node:assert/strict'
import { circleDiff, getCircuit, lateral } from '../src/shared/circuit.ts'
import { FIXED, LAPS, RADIUS, SLOTS, TRACKS, type Driver } from '../src/shared/data.ts'
import { advance, formatTime, gridCar, Heat, IDLE, ranking, sanitizeInput } from '../src/shared/race.ts'

function contestants() {
  return Array.from({ length: SLOTS }, (_, i): Driver => ({
    id: String(i),
    slot: i,
    paint: i,
    model: i,
    bot: true,
    name: 'Racer ' + i,
    assist: true,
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
          assert.ok(Number.isFinite(v.s) && Math.abs(v.x) <= circuit.outer(v.s))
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
  assert.ok(Math.abs(game.cars[0].s - c.length * 0.63) < 0.05)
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
