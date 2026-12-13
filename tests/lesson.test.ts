import assert from 'node:assert/strict'
import test from 'node:test'
import { DrivingLesson } from '../src/client/lesson.ts'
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
  lesson.gate = { x: 14, s: 1, yaw: 0 }
  lesson.car.speed = 14
  for (let i = 0; i < 14; i++) lesson.tick(gas)
  assert.equal(lesson.passed, 0)
  assert.ok(lesson.missed)
  for (let i = 0; i < 30; i++) lesson.tick(gas)
  assert.ok(lesson.gate && lesson.gate.s > lesson.car.s)
  assert.equal(lesson.passed, 0)
})
