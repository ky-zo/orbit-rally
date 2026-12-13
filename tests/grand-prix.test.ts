import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCircuit } from '../src/shared/circuit.ts'
import { TRACKS } from '../src/shared/data.ts'
import { GRAND_PRIX } from '../src/shared/grand-prix.ts'

// Sample the actual driving line after projection and smoothing. A positive
// fraction marks a right-hand bend and a negative fraction a left-hander.
const turns = [
  [-0.047, 0.066, -0.094, -0.607], // Singapore's opening turns and the hairpin
  [0.093, -0.116, -0.617, 0.641, -0.668], // Rettifilo and Ascari
  [0.05, -0.081, -0.615, 0.645], // Jones, Brabham and the lakeside esses
  [0.07, -0.212, 0.333, -0.388, 0.898], // Sainte Dévote through La Rascasse
  [0.054, -0.161, 0.179, -0.2, 0.936, -0.954], // La Source, Raidillon and the Bus Stop
]

for (const [i, def] of GRAND_PRIX.entries()) {
  test(def.name + ' preserves the direction of signature turns and a continuous map', () => {
    const c = getCircuit(TRACKS.indexOf(def))
    for (const turn of turns[i]) {
      const direction = c.curvature(Math.abs(turn) * c.length)
      assert.ok(direction * Math.sign(turn) > 0.025, 'Unexpected turn at ' + Math.abs(turn))
    }
    // A seam in the projected map would draw a false straight across the screen.
    let prior = c.samples.at(-1)!.n
    for (const { n, slope } of c.samples) {
      const delta = Math.atan2(n.x, n.z) - Math.atan2(prior.x, prior.z)
      assert.ok(Math.abs(delta) < 0.03)
      assert.ok(Math.abs(slope) < 0.3)
      prior = n
    }
  })
}

test('Spa rises from Eau Rouge through Raidillon before cresting on Kemmel', () => {
  const c = getCircuit(TRACKS.indexOf(GRAND_PRIX[4]))
  const valley = c.height(0.15 * c.length)
  const climb = c.height(0.23 * c.length)
  const crest = c.height(0.317 * c.length)
  assert.ok(climb - valley > 8)
  assert.ok(crest > climb && crest - c.height(0.73 * c.length) > 9)
})
