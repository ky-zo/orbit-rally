import { getCircuit } from '../src/shared/circuit.ts'
import { TRACKS } from '../src/shared/data.ts'
import { Heat, IDLE } from '../src/shared/race.ts'
for (const [index, t] of TRACKS.entries()) {
  const c = getCircuit(index)
  const h = new Heat(
    c,
    Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      name: 'Test',
      slot: i,
      model: i,
      paint: i,
      bot: true,
      assist: true,
    })),
  )
  const hits = [0, 0, 0, 0, 0, 0],
    air = [0, 0, 0, 0, 0, 0],
    boost = [0, 0, 0, 0, 0, 0]
  while (!h.done) {
    h.step()
    h.cars.forEach((v, i) => {
      if (v.hit === 0.38) hits[i]++
      air[i] = Math.max(v.air, air[i])
      boost[i] = Math.max(v.boost, boost[i])
    })
  }
  console.log(
    t.name,
    'bots',
    h.cars.map((v) => v.finished.toFixed(1)).join(' '),
    'hits',
    hits.join(' '),
    'max jump',
    Math.max(...air).toFixed(1),
    'boost',
    Math.max(...boost),
  )
  const h2 = new Heat(c, [{ ...h.drivers[0], bot: false }])
  h2.inputs[0] = { ...IDLE, gas: 1 }
  while (!h2.done) h2.step()
  console.log('gas only', h2.cars[0].finished.toFixed(1), 'distance', h2.cars[0].s.toFixed(1))
}
