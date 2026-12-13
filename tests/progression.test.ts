import assert from 'node:assert/strict'
import test from 'node:test'
import { VEHICLES } from '../src/shared/data.ts'
import { startCup } from '../src/client/championship.ts'
import {
  available,
  awardXP,
  finishXP,
  garage,
  lapXP,
  nextCar,
  restoreProgress,
} from '../src/client/progression.ts'

test('Fresh garage opens every car once, with the fastest car last', () => {
  const p = restoreProgress({})
  assert.deepEqual(
    garage.filter((t) => available(p, t.model)).map((t) => t.model),
    [0],
  )
  assert.equal(new Set(garage.map((t) => t.model)).size, VEHICLES.length)
  for (const t of garage.slice(1)) {
    assert.equal(nextCar(p), t)
    p.xp = t.xp - 1
    assert.equal(available(p, t.model), false)
    assert.ok(awardXP(p, 1).includes(VEHICLES[t.model].name + ' unlocked'))
    assert.equal(available(p, t.model), true)
  }
  assert.equal(nextCar(p), undefined)
  assert.equal(VEHICLES[garage.at(-1)!.model].top, Math.max(...VEHICLES.map((v) => v.top)))
})
test('A finish or four completed timed laps unlock the first upgrade', () => {
  const p = restoreProgress({})
  assert.equal(finishXP(6), 100)
  assert.deepEqual([1, 2, 3].map(finishXP), [150, 130, 115])
  assert.match(awardXP(p, finishXP(6)), /Pocket RS unlocked/)
  assert.ok(VEHICLES[2].turn > VEHICLES[0].turn && VEHICLES[2].accel > VEHICLES[0].accel)
  const free = restoreProgress({})
  for (let i = 0; i < 4; i++) awardXP(free, lapXP)
  assert.deepEqual(free, p)
})
test('Existing drivers keep current and cup cars and receive one-time credit for prior records', () => {
  const driver = { model: 1, paint: 1, name: 'Scout' }
  const old = {
    driver,
    cup: startCup({ ...driver, model: 4 }, 2, 123),
    otherCup: startCup({ ...driver, model: 5 }, 2, 124, 5),
    bests: { 0: { lap: 20, race: 64 } },
    freeBests: { 3: 27 },
  }
  const p = restoreProgress(old)
  assert.equal(p.xp, 125)
  assert.ok([1, 4, 5].every((m) => available(p, m)))
  assert.equal(nextCar(p)?.model, 3)
  awardXP(p, finishXP(2))
  assert.deepEqual(restoreProgress({ ...old, ...p }), p)
  assert.equal(nextCar(p), undefined)
  assert.equal(restoreProgress({ xp: -2 }).xp, 0)
})
