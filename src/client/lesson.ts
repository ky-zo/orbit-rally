import { FIXED, VEHICLES } from '../shared/data.ts'
import { driveWheels, gridCar, type Controls } from '../shared/race.ts'

export const lessons = ['left', 'right', 'brake', 'drift', 'gates', 'done'] as const
export const halfGate = 11

export class DrivingLesson {
  car = { ...gridCar(0), s: 0, x: 0 }
  step = 0
  started = false
  passed = 0
  missed = false
  gate?: { x: number; s: number; yaw: number }
  private turned = 0
  private straight = 0
  private drifted = false
  constructor(private model: number) {}
  get stage() {
    return lessons[this.step]
  }
  tick(input: Controls) {
    if (this.stage === 'done') return
    if (!this.started && !input.steer) return
    this.started = true
    const car = this.car
    const spec = VEHICLES[this.model]
    car.boost = Math.max(0, car.boost - FIXED)
    // Let beginners hold Drift early while accelerating away from the stop.
    const pedals = car.speed <= 10 && input.drift ? { ...input, drift: false } : input
    const yawRate = driveWheels(car, pedals, FIXED, spec, spec.grip, 14, 0)
    const sin = Math.sin(car.yaw),
      cos = Math.cos(car.yaw)
    const dx = (car.speed * sin + car.slip * cos) * FIXED
    const ds = (car.speed * cos - car.slip * sin) * FIXED
    car.x += dx
    car.s += ds
    car.yaw += yawRate * FIXED
    switch (this.stage) {
      case 'left':
      case 'right': {
        const sign = this.stage === 'left' ? -1 : 1
        if (input.steer * sign > 0) this.turned += Math.max(0, yawRate * sign * FIXED)
        if (this.turned >= 0.36) {
          this.turned = 0
          this.step++
        }
        break
      }
      case 'brake':
        if (input.stop && car.speed === 0) this.step++
        break
      case 'drift':
        if (car.boost > 0) this.drifted = true
        if (this.drifted && !input.drift && !input.steer) this.step++
        break
      case 'gates': {
        if (!this.gate) {
          this.straight = Math.abs(car.steering) < 0.12 ? this.straight + FIXED : 0
          if (this.straight > 0.3) {
            const offset = this.passed === 1 && !this.missed ? -8 : 0
            this.gate = { x: car.x + 21 * sin + offset * cos, s: car.s + 21 * cos - offset * sin, yaw: car.yaw }
            this.straight = 0
            this.missed = false
          }
          break
        }
        const x = car.x - this.gate.x,
          s = car.s - this.gate.s
        const a = Math.sin(this.gate.yaw),
          b = Math.cos(this.gate.yaw)
        const distance = x * a + s * b
        const step = dx * a + ds * b
        const across = x * b - s * a
        if (
          distance >= 0 &&
          distance < step &&
          Math.abs(across - ((dx * b - ds * a) * distance) / step) <= halfGate
        ) {
          this.passed++
          this.gate = undefined
          if (this.passed === 2) this.step++
        } else if (distance > 1 || Math.hypot(x, s) > 30) {
          // Put another attempt ahead of the driver, never award a missed gate.
          this.missed = true
          this.gate = undefined
        }
        break
      }
    }
  }
  get hint() {
    switch (this.stage) {
      case 'left':
        return [
          'Turn left',
          this.started ? 'Hold the left side of the screen' : 'Hold the left side to start. Gas is automatic.',
        ]
      case 'right':
        return ['Turn right', 'Now hold the right side of the screen']
      case 'brake':
        return ['Swipe down', 'Swipe down and hold until you stop']
      case 'drift':
        if (this.car.speed <= 10) return ['Pick up speed', 'Lift your fingers to accelerate']
        return this.drifted
          ? ['Boost!', 'Lift both fingers to line up']
          : this.car.charge >= 0.62
            ? ['Release for boost', 'Lift both fingers now']
            : ['Drift through a turn', 'Hold the left side and Drift until the bar turns blue']
      case 'gates':
        return [
          this.missed ? 'Try again' : 'Checkpoint ' + (this.passed + 1) + ' of 2',
          !this.gate
            ? 'Lift your fingers to line up'
            : this.passed && !this.missed
              ? 'Tap left to aim between the flags'
              : 'Drive between the yellow flags',
        ]
      case 'done':
        return ['Ready to race!', 'Pass every checkpoint in order to count a lap']
    }
  }
}
