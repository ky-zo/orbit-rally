import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ButtonSteering } from '../src/client/inputs.ts'
import { Playback } from '../src/client/net.ts'
import { IDLE } from '../src/shared/race.ts'

test('Holding a direction reaches full lock even with key repeat, then releases promptly', () => {
  const buttons = new ButtonSteering()
  buttons.update(true, false, 0)
  let turn = 0
  for (let ms = 10; ms <= 200; ms += 10) {
    buttons.update(true, false, ms)
    const next = buttons.sample(ms)
    assert.ok(next < 0 && next <= turn + 1e-8)
    turn = next
  }
  assert.ok(Math.abs(turn + 1) < 1e-8)
  buttons.update(false, false, 201)
  assert.equal(buttons.sample(220), -1 / 20) // Held for the first millisecond of the frame.
  assert.equal(buttons.sample(240), 0)
})

test('Opposing keys cancel and clearing the controls discards pending taps', () => {
  const buttons = new ButtonSteering()
  buttons.update(true, false, 0)
  assert.ok(buttons.sample(20) < 0)
  buttons.update(true, true, 21)
  assert.equal(buttons.sample(30), 0)
  buttons.update(false, true, 31)
  assert.ok(buttons.sample(40) > 0)
  buttons.update(false, false, 41)
  buttons.clear()
  assert.equal(buttons.sample(50), 0)
})

function freeDrive() {
  return new Playback(
    {
      type: 'race',
      freeDrive: true,
      track: 0,
      level: 2,
      seed: 0,
      code: '',
      cup: false,
      roster: [{ slot: 0, id: 'local', name: 'Scout', model: 0, paint: 0, bot: false }],
    },
    'local',
  )
}

for (const hz of [30, 60, 90, 120, 144]) {
  test('Free Drive at ' + hz + ' Hz gives a small, smooth correction even for a tap between frames', () => {
    const buttons = new ButtonSteering()
    const car = freeDrive()
    const straight = freeDrive()
    for (let i = 0; i <= hz * 1.5; i++) {
      const now = (i * 1000) / hz
      if (i === hz + 1) {
        buttons.update(false, true, 1001)
        buttons.update(false, false, 1005)
      }
      const previous = car.cars[0].s
      car.sample(now, { ...IDLE, gas: 1, steer: buttons.sample(now) }, 0)
      straight.sample(now, { ...IDLE, gas: 1 }, 0)
      if (i > hz) {
        const speed = (car.cars[0].s - previous) * hz
        assert.ok(speed > 10 && speed < 30, 'car should move smoothly every frame')
      }
    }
    const degrees = ((car.cars[0].yaw - straight.cars[0].yaw) * 180) / Math.PI
    assert.ok(degrees > 0.8 && degrees < 1.6, 'tap turned ' + degrees + ' degrees')
  })
}

test('A typical 60 ms correction uses less than half the steering of a full-lock tap', () => {
  const buttons = new ButtonSteering()
  buttons.update(false, true, 0)
  let total = 0
  for (let ms = 20; ms <= 100; ms += 20) {
    if (ms === 60) buttons.update(false, false, ms)
    total += buttons.sample(ms) * 20
  }
  assert.ok(total > 15 && total < 30)
})

test('Free Drive interpolates motion off the road and snaps back on recovery', () => {
  const car = freeDrive()
  let moving = 0
  for (let i = 0; i <= 600; i++) {
    const before = car.cars[0].roam
    car.sample((i * 1000) / 120, { ...IDLE, gas: 1, steer: i >= 120 && i < 200 ? -1 : 0 }, 0)
    const after = car.cars[0].roam
    if (before && after) {
      assert.notDeepEqual(before.normal, after.normal)
      assert.ok(Math.abs(Math.hypot(...after.forward) - 1) < 1e-6)
      moving++
    }
  }
  assert.ok(moving > 60)
  car.sample(5050, { ...IDLE, reset: true }, 0)
  assert.equal(car.cars[0].roam, undefined)
  assert.ok(car.cars[0].recovery > 0)
})
