import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCircuit } from '../src/shared/circuit.ts'
import { FIXED, LAPS, TRACKS, VEHICLES, type Driver } from '../src/shared/data.ts'
import { advance, cpuPilot, DIFFICULTIES, gridCar, Heat, IDLE } from '../src/shared/race.ts'

const drivers = VEHICLES.map((car, i): Driver => ({
  name: car.name,
  id: String(i),
  slot: i,
  model: i,
  paint: i,
  bot: true,
}))

test('Turbo Heights and Mushroom Wilds both offer route choices', () => {
  assert.ok(getCircuit(1).forks.length)
  assert.ok(getCircuit(2).forks.length)
})

for (const [track, def] of TRACKS.entries()) {
  const c = getCircuit(track)
  for (const fork of c.forks) {
    test(def.name + ' branches smoothly and rewards the longer route with a boost', () => {
      for (const s of [fork.start, fork.end]) {
        const arm = c.forkAt(s)!
        assert.equal(arm.inner, 0)
        assert.equal(arm.outer, c.gate)
        assert.ok(Math.abs(arm.slope) < 1e-8)
      }
      const at = c.forkAt(fork.boost)!
      assert.ok(at.center > c.gate)
      assert.ok(at.inner > 3)
      assert.ok(c.onBoost(c.length + fork.boost, fork.side * at.center))
      assert.ok(!c.onBoost(fork.boost, -fork.side * at.center))
      assert.ok(!c.onBoost(fork.boost, 0))

      function length(side: number) {
        let previous = c.position(fork.start, (side * c.gate) / 2),
          distance = 0
        for (let i = 1; i <= 200; i++) {
          const s = fork.start + ((fork.end - fork.start) * i) / 200
          const arm = c.forkAt(s)!
          assert.ok(arm.width >= c.gate)
          assert.ok(Math.abs(c.curvature(s)) * arm.outer < 0.94)
          const p = c.position(s, side * arm.center)
          distance += p.distanceTo(previous)
          previous = p
        }
        return distance
      }
      assert.ok(length(fork.side) > length(-fork.side))
    })

    test(def.name + ' lets a driver choose, stay on one branch and merge', () => {
      for (const side of [-1, 1]) {
        const v = { ...gridCar(0), s: fork.start - 1, x: side * 2, speed: 15 }
        const driver = { ...drivers[0], bot: false }
        let boosted = false,
          outside = false
        for (let i = 0; i < 600 && v.s < fork.end; i++) {
          const input = v.s < fork.start + 2 ? { ...IDLE, gas: 1, steer: side } : cpuPilot(c, [v], 0, 0.5, 1, 0)
          if (v.speed > 17) input.gas = 0
          advance(v, driver, input, c, FIXED)
          boosted ||= v.boost > 0
          outside ||= Math.abs(v.x) > c.gate
          const arm = c.forkAt(v.s)
          if (arm) assert.ok(v.x * side >= arm.inner && v.x * side < arm.outer)
        }
        assert.ok(v.s >= fork.end && Math.abs(v.x) < c.gate)
        assert.equal(boosted, side === fork.side)
        assert.ok(outside)

        v.checkpoint = c.checkpoints.findIndex((s) => s > fork.boost)
        v.s = fork.boost
        v.speed = 25
        v.x = side * c.forkAt(v.s)!.center
        advance(v, driver, { ...IDLE, reset: true }, c, FIXED)
        assert.ok(v.x * side > c.gate)
        for (let i = 0; i < 65; i++) {
          advance(v, driver, { ...IDLE, gas: 1, steer: -side }, c, FIXED)
          if (v.roam) break
          assert.ok(v.x * side >= c.forkAt(v.s)!.inner)
        }
        assert.ok(v.roam, 'The median is open to exploration')
      }
    })

    test(def.name + ' cars on opposite sides of the divider do not bump each other', () => {
      const h = new Heat(
        c,
        drivers.slice(0, 2).map((d) => ({ ...d, bot: false })),
      )
      while (h.clock < 0) h.step()
      const [a, b] = h.cars
      a.s = b.s = fork.start + 1.5
      a.x = -0.9
      b.x = 0.9
      h.step()
      assert.equal(a.x, -0.9)
      assert.equal(b.x, 0.9)
      a.x = 2.2
      h.step()
      assert.ok(a.x > 2.2 && b.x < 0.9)
    })

    test(def.name + ' bots use both branches and finish at every difficulty', () => {
      for (const level of DIFFICULTIES.keys()) {
        const h = new Heat(c, drivers, 3, level)
        const routes = drivers.map(() => new Map<number, number>())
        while (!h.done) {
          h.step()
          h.cars.forEach((v, i) => {
            if (!c.forkAt(v.s)) return
            const lap = v.laps.length,
              side = Math.sign(v.x)
            const chosen = routes[i].get(lap)
            if (chosen) assert.equal(side, chosen)
            else routes[i].set(lap, side)
          })
        }
        assert.ok(h.cars.every((v, i) => v.finished && routes[i].size === LAPS))
        for (let lap = 0; lap < LAPS; lap++) assert.equal(new Set(routes.map((r) => r.get(lap))).size, 2)
      }
    })
  }
}
