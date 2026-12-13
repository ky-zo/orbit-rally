import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { getCircuit, lateral } from '../src/shared/circuit.ts'
import { TRACKS, FIXED, START_TIME } from '../src/shared/data.ts'
import { Heat, IDLE, gridCar, advance, cpuPilot } from '../src/shared/race.ts'
import { leaveRoad } from '../src/shared/roam.ts'
const player = { slot: 0, id: '0', name: 'Scout', model: 0, paint: 0, bot: false }

for (const [i, track] of TRACKS.entries()) {
  const c = getCircuit(i)
  test(track.name + ' clocks a complete lap using standard driver inputs', () => {
    const heat = new Heat(c, [player], 0, 0, true)
    const car = heat.cars[0]
    const visited = new Set<number>()
    while (heat.clock < 80 && !car.laps.length) {
      visited.add(car.checkpoint)
      const controls = cpuPilot(c, heat.cars, 0, 0.2, 0, 0)
      if (car.speed > 17) controls.gas = 0
      heat.inputs[0] = controls
      heat.step()
    }
    assert.equal(visited.size, c.checkpoints.length)
    assert.equal(car.laps.length, 1)
    assert.ok(car.laps[0] > 25 && car.laps[0] < 60)
    assert.equal(car.finished, 0)
  })
  test(track.name + ' requires forward, ordered checkpoints for timed laps', () => {
    const heat = new Heat(c, [player], 0, 2, true)
    const car = heat.cars[0]
    const gates = c.checkpoints
    assert.equal(gates.length, 11)
    const cross = (gate: number, reverse = false, miss = false) => {
      const at = gates[gate]
      const arm = c.forkAt(at)
      Object.assign(car, {
        s: at + (reverse ? 0.1 : -0.1),
        x: miss ? c.checkpointEdge(at) + 0.7 : (arm?.center ?? 0),
        speed: reverse ? -8 : 18,
        yaw: 0,
      })
      heat.step()
    }
    cross(0)
    cross(2)
    cross(1, true)
    cross(1, false, true)
    car.roam = undefined
    cross(10)
    assert.equal(car.checkpoint, 1)
    assert.equal(car.laps.length, 0)
    for (let j = 1; j <= 10; j++) cross(j)
    assert.equal(car.laps.length, 1)
    assert.equal(car.checkpoint, 1)
    assert.equal(car.finished, 0)
    heat.tick = 240 / FIXED
    heat.step()
    assert.equal(heat.done, false)
  })
  test(track.name + ' counts both shoulders and rejects misses on every gate', () => {
    for (const [index, at] of c.checkpoints.entries())
      for (const side of [-1, 1]) {
        for (const [delta, reverse, pass] of [
          [-0.3, false, true],
          [0.3, false, false],
          [-0.3, true, false],
        ] as const) {
          const heat = new Heat(c, [player], 0, 2, true)
          const v = heat.cars[0]
          Object.assign(v, {
            s: at + (reverse ? 0.04 : -0.04),
            x: side * (c.checkpointEdge(at) + delta),
            speed: reverse ? -8 : 22,
            checkpoint: index,
          })
          leaveRoad(c, v)
          heat.step()
          assert.equal(
            v.checkpoint,
            pass ? (index === 10 ? 1 : index + 1) : index,
            'gate ' + index + ' side ' + side + ' delta ' + delta + ' reverse ' + reverse,
          )
        }
      }
  })
  test(track.name + ' lets a driver leave, explore and recover without scoring', () => {
    const heat = new Heat(c, [player], 0, 2, true)
    const car = heat.cars[0]
    Object.assign(car, { s: 0, x: c.gate - 0.3, speed: 22, yaw: 1.27, checkpoint: 1 })
    heat.inputs[0] = { ...IDLE, gas: 1 }
    const origin = lateral(c.frame(0), car.x)
    let far = 0
    for (let step = 0; step < 550; step++) {
      heat.step()
      if (car.roam) {
        const n = new Vector3().fromArray(car.roam.normal)
        assert.ok(Math.abs(n.length() - 1) < 1e-6)
        assert.ok(Math.abs(n.dot(new Vector3().fromArray(car.roam.forward))) < 1e-6)
        far = Math.max(far, n.angleTo(origin))
      }
      assert.equal(car.recovery, 0)
    }
    assert.ok(far > 0.55, 'Travelled over 30 metres from road')
    assert.equal(car.laps.length, 0)
    car.checkpoint = 1
    leaveRoad(c, car)
    heat.inputs[0] = { ...IDLE, reset: true }
    heat.step()
    assert.equal(car.roam, undefined)
    assert.equal(car.checkpoint, 1)
    assert.ok(Math.abs(car.x) < c.gate)
  })
  test(track.name + ' allows a side hit to push a steering bot fully clear of either edge', () => {
    for (const side of [-1, 1]) {
      const heat = new Heat(c, [player, { ...player, id: '1', slot: 1, bot: true, model: 1 }])
      heat.tick = Math.round(START_TIME / FIXED)
      const [a, b] = heat.cars
      Object.assign(a, { s: 0, x: side * (c.gate - 4.4), speed: 28, yaw: side * 0.55 })
      Object.assign(b, { s: 0, x: side * (c.gate - 1.3), speed: 22 })
      heat.inputs[0] = { ...IDLE, gas: 1, steer: -side }
      let max = 0
      for (let frame = 0; frame < 90; frame++) {
        heat.step()
        max = Math.max(max, b.x * side - c.outer(b.s))
      }
      assert.ok(max > 2.6, 'Rival passed former invisible wall')
      assert.ok(b.speed < 18)
    }
  })
}
test('rejoining a different stretch preserves heading and cannot collect intervening gates', () => {
  const c = getCircuit(0)
  const car = { ...gridCar(0), checkpoint: 1, s: c.checkpoints[5], x: c.gate + 0.5, yaw: -1, speed: 18 }
  leaveRoad(c, car)
  advance(car, player, IDLE, c, FIXED)
  assert.equal(car.roam, undefined)
  assert.equal(car.checkpoint, 1)
  assert.ok(Math.abs(car.yaw + 1) < 0.1)
})
