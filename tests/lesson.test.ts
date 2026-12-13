import assert from 'node:assert/strict'
import test from 'node:test'
import { DrivingLesson, gateAhead } from '../src/client/lesson.ts'
import { VEHICLES } from '../src/shared/data.ts'
import { IDLE, sanitizeInput } from '../src/shared/race.ts'

const gas = { ...IDLE, gas: 1 }
const left = { ...gas, steer: -1 }
const right = { ...gas, steer: 1 }
const brake = sanitizeInput({ brake: 1, stop: true })

for (const [model, spec] of VEHICLES.entries()) {
  test('Practice lot teaches the full sequence with ' + spec.name, () => {
    const lesson = new DrivingLesson(model)
    const drive = (input: typeof gas, ticks: number) => {
      for (let i = 0; i < ticks; i++) lesson.tick(input)
    }
    drive(gas, 120)
    assert.equal(lesson.car.speed, 0)
    drive(right, 60)
    assert.equal(lesson.stage, 'left')
    drive(left, 60)
    assert.equal(lesson.stage, 'right')
    drive(right, 60)
    assert.equal(lesson.stage, 'brake')
    drive(brake, 100)
    assert.equal(lesson.car.speed, 0)
    assert.equal(lesson.stage, 'drift')
    drive({ ...left, drift: true }, 150)
    assert.ok(lesson.car.charge >= 0.62)
    drive(gas, 45)
    assert.equal(lesson.stage, 'gates')
    assert.ok(lesson.car.boost > 0)
    assert.ok(lesson.gate)
    drive(gas, 80)
    assert.equal(lesson.passed, 1)
    drive(gas, 40)
    assert.ok(lesson.gate)
    drive(left, 9)
    drive(gas, 95)
    assert.equal(lesson.stage, 'done')
    assert.equal(lesson.passed, 2)
  })
}

test('A missed checkpoint resets ahead without counting as a pass', () => {
  const lesson = new DrivingLesson(0)
  lesson.started = true
  lesson.step = 4
  lesson.gate = gateAhead(lesson.pose, 1, 14)
  lesson.car.speed = 14
  for (let i = 0; i < 14; i++) lesson.tick(gas)
  assert.equal(lesson.passed, 0)
  assert.ok(lesson.missed)
  for (let i = 0; i < 30; i++) lesson.tick(gas)
  assert.ok(lesson.gate)
  for (let i = 0; i < 90; i++) lesson.tick(gas)
  assert.equal(lesson.passed, 1)
})

test('Drift instructions follow the actual thumbs, including pressing Drift first', () => {
  for (const first of [left, { ...gas, drift: true }]) {
    const lesson = new DrivingLesson(0)
    lesson.started = true
    lesson.step = 3
    lesson.car.speed = 14
    lesson.tick(gas)
    assert.equal(lesson.driftCue, 'steer')
    for (let i = 0; i < 120; i++) lesson.tick(first)
    assert.equal(lesson.driftCue, first.drift ? 'add-steer' : 'add-drift')
    lesson.tick({ ...left, drift: true })
    assert.equal(lesson.driftCue, 'hold')
    lesson.tick(gas)
    assert.equal(lesson.driftCue, 'steer')
    for (let i = 0; i < 66; i++) lesson.tick({ ...left, drift: true })
    assert.equal(lesson.driftCue, 'release')
    lesson.tick(first)
    assert.equal(lesson.driftCue, first.drift ? 'lift-drift' : 'lift-steer')
    lesson.tick(gas)
    assert.equal(lesson.stage, 'gates')
    assert.ok(lesson.car.boost > 0)
  }
})

test('Practice car circles the planet and remains on the sphere', () => {
  const lesson = new DrivingLesson(0)
  lesson.started = true
  lesson.car.speed = 14
  const start = lesson.pose.clone()
  for (let i = 0; i < 808; i++) lesson.tick(gas)
  assert.ok(Math.abs(lesson.pose.length() - 1) < 1e-10)
  assert.ok(lesson.pose.angleTo(start) < 0.01)
})
