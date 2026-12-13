import { Quaternion, Vector3 } from 'three'
import { FIXED, VEHICLES } from '../shared/data.ts'
import { driveWheels, gridCar, IDLE, type Controls } from '../shared/race.ts'

export const lessons = ['left', 'right', 'brake', 'drift', 'gates', 'done'] as const
export const halfGate = 11
export const practiceRadius = 30
const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const back = new Vector3(0, 0, 1)

// A car and each gate have a tangent frame on the globe. Local +Y points
// away from the surface, -Z is forward and +X points to the driver's right.
export function gateAhead(pose: Quaternion, meters: number, offset: number) {
  return pose
    .clone()
    .multiply(new Quaternion().setFromAxisAngle(right, -meters / practiceRadius))
    .multiply(new Quaternion().setFromAxisAngle(back, -offset / practiceRadius))
}

export class DrivingLesson {
  car = gridCar(0)
  readonly pose = new Quaternion()
  private rotation = new Quaternion()
  private axis = new Vector3()
  private previous = new Vector3()
  step = 0
  started = false
  passed = 0
  missed = false
  gate?: Quaternion
  private turned = 0
  private straight = 0
  private drifted = false
  private input: Controls = IDLE
  constructor(private model: number) {}
  get stage() {
    return lessons[this.step]
  }
  tick(input: Controls) {
    this.input = input
    if (this.stage === 'done') return
    if (!this.started && !input.steer) return
    this.started = true
    const car = this.car
    const spec = VEHICLES[this.model]
    car.boost = Math.max(0, car.boost - FIXED)
    // Allow a drag while accelerating away from the stop.
    const pedals =
      input.drift && (car.speed <= 10 || (this.stage === 'drift' && !input.steer))
        ? { ...input, drift: false }
        : input
    const yawRate = driveWheels(car, pedals, FIXED, spec, spec.grip, 14, 0)
    this.previous.copy(up).applyQuaternion(this.pose)
    const speed = Math.hypot(car.speed, car.slip)
    if (speed > 0) {
      this.axis.set(-car.speed, 0, -car.slip).normalize()
      this.pose.multiply(this.rotation.setFromAxisAngle(this.axis, (speed * FIXED) / practiceRadius))
    }
    this.pose.multiply(this.rotation.setFromAxisAngle(up, -yawRate * FIXED)).normalize()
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
        if (input.stop && car.speed === 0) {
          car.boost = 0
          this.step++
        }
        break
      case 'drift':
        if (car.boost > 0) this.drifted = true
        if (this.drifted && !input.drift && !input.steer) this.step++
        break
      case 'gates': {
        if (!this.gate) {
          this.straight = Math.abs(car.steering) < 0.12 ? this.straight + FIXED : 0
          if (this.straight > 0.3) {
            this.gate = gateAhead(this.pose, 21, this.passed === 1 && !this.missed ? -8 : 0)
            this.straight = 0
            this.missed = false
          }
          break
        }
        const inverse = this.rotation.copy(this.gate).invert()
        const from = this.previous.applyQuaternion(inverse)
        const to = this.axis.copy(up).applyQuaternion(this.pose).applyQuaternion(inverse)
        const forward = from.z > 0 && to.z <= 0
        const crossing = forward && from.lerp(to, from.z / (from.z - to.z))
        if (crossing && Math.abs(Math.atan2(crossing.x, crossing.y)) * practiceRadius <= halfGate) {
          this.passed++
          this.gate = undefined
          if (this.passed === 2) this.step++
        } else if (to.z < -1 / practiceRadius || to.y < Math.cos(30 / practiceRadius)) {
          this.missed = true
          this.gate = undefined
        }
        break
      }
    }
  }
  get driftCue() {
    if (this.stage !== 'drift') return ''
    if (this.drifted) return 'straighten'
    if (this.input.brake) return 'speed'
    if (this.car.charge >= 0.62) return 'release'
    if (this.input.steer && this.input.drift) return 'hold'
    if (this.input.steer) return this.input.steer < 0 ? 'drag-left' : 'drag-right'
    return 'start'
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
        switch (this.driftCue) {
          case 'speed':
            return ['Let go', 'Lift your thumb to accelerate']
          case 'drag-left':
            return ['Drag left', 'Slide your thumb toward the left edge']
          case 'drag-right':
            return ['Drag right', 'Slide your thumb toward the right edge']
          case 'hold':
            return ['Keep holding', 'Lift your thumb when this turns blue']
          case 'release':
            return ['Lift your thumb!', 'Release now for a speed boost']
          case 'straighten':
            return ['Boost!', 'Let go to straighten up']
          default:
            return ['Start a drift', 'Tap the left side and drag left']
        }
      case 'gates':
        if (this.car.boost > 0 && !this.passed) return ['Boost!', 'Aim for the yellow flags']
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
