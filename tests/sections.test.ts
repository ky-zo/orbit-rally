import { test } from 'node:test'
import assert from 'node:assert/strict'
import { onFord, FORD } from '../src/client/render/ford.ts'
import { circleDiff, getCircuit } from '../src/shared/circuit.ts'
import { TRACKS } from '../src/shared/data.ts'
import { coverDistance, panorama, tunnel } from '../src/client/render/sections.ts'

test('the viewing window follows the lower road on every lap and never cuts through the upper deck', () => {
  const tracks = TRACKS.map((_, i) => getCircuit(i))
  assert.equal(tracks.flatMap((c) => c.crossings).length, 6)
  for (const c of tracks) {
    for (let lap = 0; lap < 3; lap++) {
      for (const { over, under } of c.crossings) {
        assert.ok(coverDistance(c, lap * c.length + under) < -c.gate)
        assert.ok(coverDistance(c, lap * c.length + over) > 21)
        assert.equal(panorama(c, lap * c.length + over), 1)
      }
    }
  }
})

test('each camera pullback is continuous even at the lap boundary', () => {
  for (const [i] of TRACKS.entries()) {
    const c = getCircuit(i)
    let last = panorama(c, -0.5)
    for (let s = 0; s < c.length + 0.5; s += 0.5) {
      const v = panorama(c, s)
      assert.ok(v >= 0 && v <= 1)
      assert.ok(Math.abs(v - last) < 0.015)
      last = v
    }
  }
})

test('both tunnel portals have level clearance and room to land after the previous jump', () => {
  for (const i of [3, 4, 8]) {
    const c = getCircuit(i)
    const t = tunnel(c)!
    assert.ok(t.half >= 14)
    for (const end of [t.center - t.half, t.center + t.half]) {
      assert.ok(Math.abs(coverDistance(c, end)) < 1e-6)
      assert.ok(
        c.jumps.every((jump) => {
          const fromRamp = circleDiff(end - jump, c.length)
          return fromRamp < -10 || fromRamp > 70
        }),
      )
    }
    assert.ok(coverDistance(c, t.center) < -10)
    assert.ok(
      c.crossings.every(({ under, over }) =>
        [under, over].every((s) => Math.abs(circleDiff(s - t.center, c.length)) > t.half + 26),
      ),
    )
  }
})

test('water spray and splash are active on all three laps of Pinewood only', () => {
  for (const [index] of TRACKS.entries()) {
    const c = getCircuit(index)
    for (const lap of [0, 1, 2]) {
      assert.equal(onFord(c, lap * c.length + FORD), index === 3)
      assert.equal(onFord(c, lap * c.length + FORD + 12), false)
    }
  }
})
