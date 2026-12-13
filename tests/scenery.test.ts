import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Mesh } from 'three'
import { getCircuit } from '../src/shared/circuit.ts'
import { RADIUS, TRACKS } from '../src/shared/data.ts'
import { finishBuild } from '../src/client/render/kit.ts'
import { Landscape } from '../src/client/render/land.ts'
import { buildScenery } from '../src/client/render/scenery.ts'
for (let i = 0; i < TRACKS.length; i++) {
  test(TRACKS[i].name + ' keeps scenery clear of the racing line', () => {
    const c = getCircuit(i)
    const s = finishBuild(buildScenery(new Landscape(c, { value: 0 })))
    s.animated.forEach((f) => f(1))
    s.root.updateMatrixWorld(true)
    const collisions = new Set<number>()
    s.root.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const p = o.geometry.attributes.position
      const n = new Vector3()
      for (let j = 0; j < p.count; j++) {
        n.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld)
        const h = n.length() - RADIUS
        const { distance: d, f, s: at, side } = c.closest(n.normalize())
        const ground = f.elevation + f.bank * d * side
        if (
          h > ground - 0.067 &&
          h < ground + 2.57 &&
          d < c.outer(at) - 0.89 &&
          (!c.forkAt(at) || d > c.forkAt(at)!.inner + 0.65)
        ) {
          collisions.add(Math.round(at))
        }
      }
    })
    assert.deepEqual([...collisions], [], 'Prop inside the road near metres ' + [...collisions].join(', '))
  })
}
