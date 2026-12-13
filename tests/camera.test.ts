import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { SteadyCamera } from '../src/client/render/steady.ts'
import { getCircuit, lateral } from '../src/shared/circuit.ts'
import { TRACKS } from '../src/shared/data.ts'

for (const [id, def] of TRACKS.entries()) {
  test(def.name + ' transports the camera through hairpins without steering the screen', () => {
    const c = getCircuit(id)
    for (const fps of [30, 60, 120]) {
      const stable = new SteadyCamera()
      const dt = 1 / fps,
        rate = 1 - Math.exp(-dt * 7.5)
      const q = stable.step(c, -6, dt).clone()
      const previous = new Quaternion()
      let turn = 0,
        spin = 0,
        deviation = 0
      for (let s = -6; s <= c.length * 2; s += dt * 38) {
        previous.copy(q)
        q.slerp(stable.step(c, s, dt), rate)
        turn = Math.max(turn, previous.angleTo(q) * fps)
        spin = Math.max(spin, Math.abs(previous.invert().premultiply(q).z) * 2 * fps)
        for (const side of [-1, 1]) {
          const focus = lateral(c.frame(s), side * (c.gate - 1)).applyQuaternion(q)
          deviation = Math.max(deviation, focus.angleTo(new Vector3(0, 0, 1)))
        }
      }
      if (fps === 60 && process.env.REPORT_CAMERA)
        console.log(def.name, ...[turn, spin, deviation].map((n) => ((n * 180) / Math.PI).toFixed(2)))
      assert.ok(turn < 0.85, 'camera should never spin through a corner')
      assert.ok(spin < 0.06, 'keep the screen axes steady')
      assert.ok(deviation < 0.51, 'car must remain on the near side of the planet')
    }
  })
}
