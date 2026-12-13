import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCircuit } from '../src/shared/circuit.ts'
import { LAPS, TRACKS, VEHICLES } from '../src/shared/data.ts'
import { DIFFICULTIES, Heat, IDLE, cpuPilot, sanitizeInput } from '../src/shared/race.ts'

function drivers(offset: number) {
  return VEHICLES.map((car, i) => ({
    name: car.name,
    slot: i,
    id: String(i),
    paint: i,
    model: (i + offset) % VEHICLES.length,
    bot: true,
  }))
}

for (const [track, def] of TRACKS.entries()) {
  test(def.name + ' fields get progressively faster at each tier', () => {
    const circuit = getCircuit(track)
    let previousTime = Infinity,
      previousWinner = Infinity
    for (const [level, tier] of DIFFICULTIES.entries()) {
      let total = 0,
        winner = 0
      for (const seed of [0, 2, 4]) {
        const heat = new Heat(circuit, drivers(seed), seed, level)
        while (!heat.done) heat.step()
        const times = heat.cars.map((v) => v.finished)
        assert.ok(
          heat.cars.every((v) => v.laps.length === LAPS),
          tier + ' failed to complete the race',
        )
        total += times.reduce((sum, time) => sum + time, 0) / heat.cars.length
        winner += Math.min(...times)
      }
      assert.ok(total < previousTime, tier + ' field did not improve')
      assert.ok(winner < previousWinner, tier + ' leader did not improve')
      previousTime = total
      previousWinner = winner
    }
  })
}

test('default Pro opponents beat an unsteered full-throttle car on every track', () => {
  TRACKS.forEach((track, index) => {
    const roster = drivers(index)
    roster[0].bot = false
    const heat = new Heat(getCircuit(index), roster, 42)
    assert.equal(DIFFICULTIES[heat.difficulty], 'Pro')
    heat.inputs[0] = { ...IDLE, gas: 1 }
    while (!heat.done) heat.step()
    assert.ok(heat.cars.slice(1).every((v) => v.finished > 0))
    assert.ok(
      heat.cars.slice(1).every((v) => v.finished < (heat.cars[0].finished || Infinity)),
      track.name,
    )
  })
})

test('Legend drifts and boosts are reproducible using normal player controls', () => {
  // Sunshine GP has no boost pads. Every boost here has to come from a drift.
  const circuit = getCircuit(0)
  const driver = drivers(1)[0]
  const cpu = new Heat(circuit, [driver], 42, 3)
  const player = new Heat(circuit, [{ ...driver, bot: false }], 42, 0)
  let drifted = false,
    boosted = false
  while (!cpu.done) {
    player.inputs[0] = sanitizeInput(
      cpuPilot(circuit, cpu.cars, 0, cpu.skills[0], cpu.difficulty, driver.model),
    )
    cpu.step()
    player.step()
    drifted ||= cpu.cars[0].slide
    boosted ||= cpu.cars[0].boost > 0
    assert.deepEqual(player.cars[0], cpu.cars[0])
  }
  assert.ok(drifted && boosted)
  assert.equal(cpu.cars[0].laps.length, LAPS)
})
