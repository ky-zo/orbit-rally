import { getCircuit } from '../src/shared/circuit.ts'
import { TRACKS, VEHICLES, LAPS } from '../src/shared/data.ts'
import { DIFFICULTIES, Heat } from '../src/shared/race.ts'

// Rotate cars between starting slots and measure the whole field over several races.
const runs = Number(process.argv[2] ?? 8)
for (const [track, def] of TRACKS.entries()) {
  console.log(def.name, ' winner   mean   last   walls  slides')
  for (const [level, name] of DIFFICULTIES.entries()) {
    let podium = 0,
      podiumLast = 0,
      mean = 0,
      walls = 0,
      slides = 0
    for (let seed = 0; seed < runs; seed++) {
      const drivers = VEHICLES.map((car, i) => ({
        id: String(i),
        slot: i,
        name: car.name,
        model: (i + seed) % VEHICLES.length,
        paint: i,
        bot: true,
        assist: true,
      }))
      const h = new Heat(getCircuit(track), drivers, seed, level)
      const drifting = drivers.map(() => false)
      while (!h.done) {
        h.step()
        h.cars.forEach((v, i) => {
          if (v.finished) return
          if (v.hit === 0.38) walls++
          if (v.slide && !drifting[i]) slides++
          drifting[i] = v.slide
        })
      }
      if (h.cars.some((v) => v.laps.length !== LAPS))
        throw Error('DNF on ' + def.name + ' at ' + name + ' seed ' + seed)
      const times = h.cars.map((v) => v.finished)
      podium += Math.min(...times)
      podiumLast += Math.max(...times)
      mean += times.reduce((sum, time) => sum + time, 0) / h.cars.length
    }
    const perCar = runs * VEHICLES.length
    console.log(
      name.padEnd(15),
      [podium / runs, mean / runs, podiumLast / runs, walls / perCar, slides / perCar]
        .map((x) => x.toFixed(1).padStart(6))
        .join(' '),
    )
  }
}
