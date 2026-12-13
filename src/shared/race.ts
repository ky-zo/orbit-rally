import {
  CLOCK_LIMIT,
  FIXED,
  LAPS,
  RADIUS,
  START_TIME,
  VEHICLES,
  clamp,
  mix,
  randomStream,
  smooth,
  type Driver,
} from './data.ts'
import { circleDiff, type Circuit } from './circuit.ts'

export interface Controls {
  gas: number
  brake: number
  steer: number
  drift: boolean
  reset: boolean
}
export const IDLE: Controls = Object.freeze({ gas: 0, brake: 0, steer: 0, drift: false, reset: false })

export function sanitizeInput(message: Partial<Controls>): Controls {
  const axis = (x: unknown) => (typeof x === 'number' && isFinite(x) ? clamp(x, -1, 1) : 0)
  return {
    gas: Math.max(0, axis(message.gas)),
    brake: Math.max(0, axis(message.brake)),
    steer: axis(message.steer),
    drift: message.drift === true,
    reset: message.reset === true,
  }
}
export interface VehicleState {
  s: number
  x: number
  yaw: number
  speed: number
  steering: number
  slip: number
  boost: number
  charge: number
  air: number
  vy: number
  hit: number
  recovery: number
  slide: boolean
  laps: number[]
  time: number
  finished: number
}
export function gridCar(i: number): VehicleState {
  return {
    s: -5.75 - 7.5 * Math.floor(i / 2) - 1.45 * (i % 2),
    x: i % 2 ? 2.58 : -2.58,
    yaw: 0,
    speed: 0,
    steering: 0,
    slip: 0,
    boost: 0,
    charge: 0,
    air: 0,
    vy: 0,
    hit: 0,
    recovery: 0,
    slide: false,
    laps: [],
    time: 0,
    finished: 0,
  }
}
export const raceOrder = (a: VehicleState, b: VehicleState) =>
  a.finished && b.finished ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.s - a.s
export function ranking(cars: VehicleState[]) {
  return cars.map((_, i) => i).sort((a, b) => raceOrder(cars[a], cars[b]))
}
export function raceLap(v: VehicleState) {
  return Math.min(LAPS, v.laps.length + 1)
}
export function currentLapTime(v: VehicleState, clock: number) {
  return v.finished ? v.laps.at(-1)! : Math.max(0, clock - v.time)
}
export function formatTime(t: number, short = false) {
  if (!Number.isFinite(t) || t < 0) return short ? '--:--' : '--:--.---'
  const ms = Math.round(t * 1000)
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    (short ? '' : '.' + String(ms % 1000).padStart(3, '0'))
  )
}
function wheelMargin(c: Circuit) {
  return c.index === 2 || c.index === 3 ? 0.78 : 1.195
}

type Arm = ReturnType<Circuit['forkAt']>

// The sign of x locks in the chosen arm. Ease the wheel clearance in at the
// nose of the divider so a car arriving on the centre line never teleports.
function insideLimit(arm: NonNullable<Arm>, margin: number) {
  return arm.inner + margin * smooth(0, 6, arm.distance)
}

export function roadClamp(c: Circuit, arm: Arm, x: number, side: number) {
  const margin = wheelMargin(c)
  if (!arm) return clamp(x, margin - c.gate, c.gate - margin)
  return side * clamp(side * x, insideLimit(arm, margin), arm.outer - margin)
}

function armHeading(arm: Arm, side: number, metric: number) {
  return arm ? Math.atan2(side * arm.slope, metric) : 0
}

/**
 * Vehicle integration in the moving frame of the road. s measures distance
 * around the loop, x measures signed geodesic distance across it. The metric
 * and parallel transport terms keep the inside of a hairpin shorter.
 */
export function advance(v: VehicleState, driver: Driver, input: Controls, c: Circuit, dt: number) {
  const spec = VEHICLES[driver.model]
  const assist = driver.assist
  const loose = c.index === 2 || c.index === 3
  const surfaceGrip = c.def.grip
  const grip = spec.grip * surfaceGrip
  const airborne = v.air > 0.015
  const arm = c.forkAt(v.s)
  const margin = wheelMargin(c)
  const limit = (arm?.outer ?? c.gate) - margin
  const dirtBonus = loose && (driver.model === 2 || driver.model === 3)
  const top = spec.top * (dirtBonus ? 1.067 : 1)
  const speed = Math.abs(v.speed)
  const gear = Math.sign(v.speed)
  const k = c.curvature(v.s)
  v.hit = Math.max(0, v.hit - dt)
  v.recovery = Math.max(0, v.recovery - dt)
  v.boost = Math.max(0, v.boost - dt)
  if (input.reset && !v.recovery) {
    v.yaw = v.slip = v.air = v.vy = v.charge = v.steering = v.boost = 0
    v.speed = 2
    v.x = arm ? (Math.sign(v.x) || 1) * arm.center : v.x * 0.12
    v.recovery = 1.65
    v.slide = false
  }

  if (!airborne && c.onBoost(v.s, v.x) && v.speed > 0) v.boost = 1.26
  const sliding = input.drift && v.speed > 10 && !airborne && Math.abs(input.steer) > 0.22
  if (sliding) {
    v.charge = clamp(v.charge + dt * (0.52 + 0.031 * speed) * Math.abs(input.steer), 0, 1.62)
  } else if (v.slide) {
    if (v.charge >= 0.62 && !airborne) v.boost = Math.max(v.boost, 0.33 + v.charge * 0.53)
    v.charge = 0
  }
  v.slide = sliding
  let acceleration = 0
  if (input.gas > 0.001) {
    acceleration += input.gas * (v.speed < 0 ? 27 : spec.accel * (1 - 0.64 * smooth(0, top, v.speed)))
  }
  if (input.brake > 0.001) acceleration -= input.brake * (v.speed > 0 ? 32 : 10)
  if (!input.gas && !input.brake) acceleration -= clamp(v.speed * 7, -5.75, 5.75)
  if (!airborne) {
    if (sliding) acceleration -= 5
    else if (input.drift) acceleration -= clamp(v.speed * 4, -15, 15)
    acceleration -= v.speed * (0.046 + 0.08 * Math.abs(v.steering))
    const dirt = loose ? 1.13 : 0.85
    let clearance = limit - Math.abs(v.x)
    if (arm) clearance = Math.min(clearance, Math.abs(v.x) - insideLimit(arm, margin))
    acceleration -= smooth(dirt, 0, clearance) * v.speed * (dirtBonus ? 0.23 : 0.73)
  } else acceleration *= 0.23
  if (v.boost > 0 && !input.brake) acceleration += 18.5
  v.speed = clamp(
    v.speed + acceleration * dt,
    -8.2,
    Math.max(top * (v.boost > 0 ? 1.35 : 1), v.speed - 10.6 * dt),
  )

  const steerResponse = sliding ? 8.15 : 11.7
  v.steering = mix(v.steering, input.steer, 1 - Math.exp(-dt * steerResponse))
  const inputRate = spec.turn * smooth(0, 8, speed) * (sliding ? 1.227 : 1) * (1 - 0.22 * smooth(12, 33, speed))
  const yawRate = v.steering * gear * inputRate * (airborne ? 0.34 : 1)
  const lateralDamping = sliding ? 4.72 : 10.84
  const slipTarget = (-yawRate * v.speed * (sliding ? 0.218 : 0.064)) / grip
  v.slip = mix(v.slip, slipTarget, 1 - Math.exp(-dt * lateralDamping * grip))
  const dx = v.speed * Math.sin(v.yaw) + v.slip * Math.cos(v.yaw)
  const groundSpeed = v.speed * Math.cos(v.yaw) - v.slip * Math.sin(v.yaw)
  const a = v.x / RADIUS
  const metric = clamp(Math.cos(a) - RADIUS * k * Math.sin(a), 0.58, 1.55)
  const ds = groundSpeed / metric
  const transport = (k * Math.cos(a) + Math.sin(a) / RADIUS) * ds
  const stabilizer = assist ? 2.46 : 0.78
  const guide = assist ? 0.39 : 0.05
  const straighten = stabilizer * smooth(0, 8, speed) * (sliding ? 0.404 : 1)
  const old = v.s
  v.s = Math.max(-40, v.s + ds * dt)
  const next = c.forkAt(v.s)
  const x = v.x + dx * dt
  // A last-moment steering tap can initially produce a few centimetres of
  // counter-slip. At the tip of the island, follow the driver's input.
  const choosing = next && !arm && Math.abs(x) < 0.28 && Math.abs(input.steer) > 0.25
  const branch = choosing ? Math.sign(input.steer) : Math.sign(arm ? v.x : x) || Math.sign(input.steer) || 1
  const heading = armHeading(arm, branch, metric)
  const nextHeading = armHeading(next, branch, metric)
  // Stabilize against the tangent of this branch while it opens and rejoins.
  const yawRateLocal = yawRate - transport * (1 - guide) - (v.yaw - heading) * straighten
  const follow = (nextHeading - heading) * (assist ? 0.82 : 0.18)
  v.yaw = clamp(v.yaw + yawRateLocal * dt + follow, -1.49, 1.49)
  v.x = roadClamp(c, next, x, branch)
  if (v.x !== x) {
    const side = Math.sign(x - v.x)
    const impact = Math.max(0, side * (dx - branch * (next?.slope ?? 0) * ds))
    if (impact > 0.6) {
      if (impact > 3.8 && v.hit === 0) {
        v.speed *= clamp(1 - impact * 0.034, 0.46, 0.866)
        v.charge = 0
        v.boost = 0
        v.hit = 0.38
      }
      v.slip = -side * Math.min(5, impact * 0.61)
      if ((v.yaw - nextHeading) * side * gear > 0)
        v.yaw = nextHeading - side * gear * Math.min(0.147, impact * 0.019)
    }
  }

  if (airborne || v.vy > 0) {
    const altitude = c.height(old, v.x - dx * dt) + v.air
    v.vy -= dt * (c.index === 4 ? 13 : 27)
    v.air = Math.max(0, altitude + dt * v.vy - c.height(v.s, v.x))
    if (!v.air) v.vy = 0
  } else if (v.speed > 11 && c.jumps.length) {
    for (const ramp of c.jumps) {
      const d = circleDiff(v.s - ramp, c.length)
      if (d >= 0 && d < v.s - old) {
        v.vy = Math.min(11.3, v.speed * (c.index === 1 ? 0.326 : 0.244))
        v.air = 0.06
        break
      }
    }
  }
}

/** A pair of overlapping tire-width discs gives each vehicle a rounded nose and tail. */
function contacts(c: Circuit, cars: VehicleState[]) {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i]
    if (a.finished || a.recovery > 0.39) continue
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j]
      if (b.finished || b.recovery > 0.39 || Math.abs(a.air - b.air) > 1.77) continue
      let ds = circleDiff(a.s - b.s, c.length)
      if (Math.abs(ds) > 8 || Math.abs(a.x - b.x) > 5.2) continue
      if (a.x * b.x < 0 && c.forkAt(a.s) && c.forkAt(b.s)) continue
      const scale = clamp(1 - c.curvature(a.s) * (a.x + b.x) * 0.5, 0.57, 1.51)
      ds *= scale
      let x = 0,
        z = 0,
        dist = 2.75
      for (let m = -1; m <= 1; m += 2)
        for (let n = -1; n <= 1; n += 2) {
          const dx = a.x - b.x + 1.192 * (m * Math.sin(a.yaw) - n * Math.sin(b.yaw))
          const dz = ds + 1.192 * (m * Math.cos(a.yaw) - n * Math.cos(b.yaw))
          const l = Math.hypot(dx, dz)
          if (l < dist) {
            x = dx
            z = dz
            dist = l
          }
        }
      if (dist >= 2.75) continue
      if (dist < 0.001) {
        x = 1
        z = 0
      } else {
        x /= dist
        z /= dist
      }
      const push = (2.75 - dist) * 0.5 + 0.003
      a.s += (z * push) / scale
      b.s -= (z * push) / scale
      a.x = roadClamp(c, c.forkAt(a.s), a.x + x * push, Math.sign(a.x) || 1)
      b.x = roadClamp(c, c.forkAt(b.s), b.x - x * push, Math.sign(b.x) || -1)
      const impact = -(
        (a.speed * Math.sin(a.yaw) + a.slip - b.speed * Math.sin(b.yaw) - b.slip) * x +
        (a.speed * Math.cos(a.yaw) - b.speed * Math.cos(b.yaw)) * z
      )
      if (impact > 0) {
        const impulse = Math.min(13, impact * 0.546)
        a.speed += impulse * z
        b.speed -= impulse * z
        a.slip += impulse * x
        b.slip -= impulse * x
        if (impact > 5.2) {
          a.hit = Math.max(a.hit, 0.183)
          b.hit = Math.max(b.hit, 0.183)
        }
      }
    }
  }
}

export const DIFFICULTIES = ['Rookie', 'Sport', 'Pro', 'Legend'] as const

// All tiers drive the same cars as the player. Experienced drivers spend less
// time braking, pick a tighter line and look for more chances to charge a boost.
const tactics = [
  { pace: 19, spread: 10.9, caution: 0.355, precision: 0 },
  { pace: 25, spread: 6.2, caution: 0.244, precision: 0.46 },
  { pace: 29, spread: 6.6, caution: 0.113, precision: 0.82 },
  { pace: Infinity, spread: 0, caution: 0, precision: 1 },
] as const

interface JumpPlan {
  ramp: number
  severity: number
  lane: number
  speed: number
}
const flightPlans = new WeakMap<Circuit, JumpPlan[]>()

// The front wheels have little authority in the air. Aim for the inside of
// the landing bend before the lip and trim the launch speed on tight exits.
function plansFor(c: Circuit) {
  const planned = flightPlans.get(c)
  if (planned) return planned
  const lowGravity = c.index === 4
  const jumps = c.jumps.map((ramp) => {
    const exit =
      (c.curvature(ramp + 10) + c.curvature(ramp + 19) + c.curvature(ramp + 26) + c.curvature(ramp + 34)) / 4
    const sameDirection = Math.max(0, Math.sign(exit) * c.curvature(ramp))
    const severity = smooth(0.013, 0.06, Math.abs(exit) + (lowGravity ? 0.16 : -0.11) * sameDirection)
    return {
      ramp,
      severity,
      lane: Math.sign(exit) * (lowGravity ? 3.25 : 4.25),
      speed: lowGravity ? 48 - severity * 19 : 54 - severity * 22,
    }
  })
  flightPlans.set(c, jumps)
  return jumps
}

export function cpuPilot(
  c: Circuit,
  cars: VehicleState[],
  i: number,
  skill: number,
  difficulty = 2,
  model = 0,
): Controls {
  const v = cars[i]
  const spec = VEHICLES[model]
  const plan = tactics[difficulty] ?? tactics[2]
  const lead = Math.max(3.7, v.speed * 0.31)
  const curve = c.curvature(v.s + lead)
  const near = c.curvature(v.s + lead * 0.45)
  const arc = near * 0.55 + curve * 0.45
  const lane = (i % 2 ? 1 : -1) * (1.71 + 0.81 * Math.sin(i + v.s * 0.061))
  const apex = lane * (1 - plan.precision * 0.84) + arc * (17 + plan.precision * 20)
  let target = clamp(apex, -3.42, 3.42)
  let speed = plan.pace + skill * plan.spread
  if (plan.caution > 0) {
    let sharp = Math.abs(curve)
    for (let j = 0; j < 5; j++) sharp = Math.max(sharp, Math.abs(c.curvature(v.s + j * lead * 0.73)))
    speed *= 1 - smooth(0.018, 0.106, sharp) * plan.caution
    if (v.boost > 0) speed += 9.5
  }
  if (c.onBoost(v.s + lead, 0)) target *= 0.75
  let jumping = false
  if (difficulty > 0 && c.jumps.length) {
    for (const jump of plansFor(c)) {
      const d = circleDiff(jump.ramp - v.s, c.length)
      if (d < -48 || d > 32) continue
      jumping = d > 0 && d < lead + 5
      target = mix(target, jump.lane, jump.severity * smooth(26, 5, d) * smooth(-18, -6, d))
      if (d > 0 || v.air > 0.015) {
        const approach = jump.speed + (spec.turn - 2.35) * 4 + Math.max(d, 0) * 0.5
        speed = Math.min(speed, approach)
      }
      break
    }
  }

  // Choose before the divider and follow the arm actually taken if traffic
  // squeezed us across the approach. Alternate lines between laps.
  const arm = c.forkAt(v.s)
  const branch = Math.sign(v.x) || 1
  const approach = arm ?? c.forkAt(v.s + 25)
  if (arm) {
    const line = branch * arm.center + target * 0.28
    target = mix(line, target, smooth(-14, 0, circleDiff(v.s - arm.fork.end, c.length)))
  } else if (approach) {
    const d = circleDiff(approach.fork.start - v.s, c.length)
    const chosen = (i + v.laps.length) % 2 ? 1 : -1
    target = mix(target, chosen * c.gate * 0.5, smooth(25, 9, d))
  }

  // Reserve a passing lane. Look farther ahead when closing quickly and keep
  // the existing side until both cars clear each other to prevent weaving.
  const edge = (arm?.outer ?? c.gate) - wheelMargin(c)
  const divider = arm ? insideLimit(arm, wheelMargin(c)) : 0
  const lo = arm && branch > 0 ? divider : -edge
  const hi = arm && branch < 0 ? -divider : edge
  let left = lo + 0.55,
    right = hi - 0.55
  for (let j = 0; j < cars.length; j++) {
    const other = cars[j]
    if (i === j || other.finished || other.recovery > 0.39 || Math.abs(v.air - other.air) > 1.77) continue
    if (arm && other.x * branch < 0 && c.forkAt(other.s)) continue
    const gap = circleDiff(other.s - v.s, c.length)
    const closing = v.speed - other.speed
    if (gap < -4.7 || gap > Math.max(7, 6 + closing * 0.64)) continue
    if (gap < 0 && Math.abs(v.x - other.x) < 1.7) continue
    const margin = 3.13
    const passLeft = other.x + margin > hi || (other.x - margin >= lo && v.x < other.x)
    if (passLeft) {
      right = Math.min(right, other.x - margin)
      left = Math.min(left, right)
    } else {
      left = Math.max(left, other.x + margin)
      right = Math.max(right, left)
    }
    if (gap > 0 && gap < 6 && Math.abs(other.x - v.x) < 2.25 && other.speed > 8)
      speed = Math.min(speed, other.speed + 1.1)
  }
  target = clamp(clamp(target, left, right), lo, hi)
  const metric = clamp(1 - c.curvature(v.s) * v.x, 0.58, 1.55)
  const desired =
    armHeading(arm, branch, metric) + clamp((target - v.x) * 0.123 - v.slip * 0.023, -0.487, 0.487)
  const headingError = desired - v.yaw
  const rate = spec.turn * (1 - 0.22 * smooth(12, 33, v.speed))
  const feed = (near * 0.79 + curve * 0.21) * v.speed * 0.65
  let steer = clamp((headingError * 6.7 + feed) / rate, -1, 1)

  // Commit only to a sustained bend. Release once the charge clears the
  // boost threshold, or earlier if the turn reverses.
  let drift = false
  if (difficulty >= 2 && !approach && !jumping && v.speed > 20 && v.boost < 0.01 && v.air < 0.015 && !v.hit) {
    const threshold = difficulty === 3 ? (c.index === 4 ? 0.031 : 0.042) - 0.004 * skill : 0.089 - 0.026 * skill
    drift = v.slide
      ? v.charge < 0.635 && Math.sign(v.steering) * near > 0.002
      : Math.abs(arc) > threshold &&
        near * curve > 0 &&
        near * c.curvature(v.s + lead + 5) > 0 &&
        v.steering * near > 0 &&
        Math.sign(near) * v.x < 2.85
    if (drift) steer = Math.sign(near)
  }
  return {
    gas: v.speed < speed + 0.35 ? 1 : 0,
    brake: v.speed > speed + 2.12 ? 0.53 : 0,
    steer,
    drift,
    reset: false,
  }
}

export class Heat {
  tick = 0
  cars: VehicleState[]
  inputs: Controls[]
  skills: number[]
  done = false
  firstFinish = 0
  finishBy = CLOCK_LIMIT
  constructor(
    public c: Circuit,
    public drivers: Driver[],
    seed = 0,
    public difficulty: number = 2,
  ) {
    if (!Number.isInteger(difficulty) || !DIFFICULTIES[difficulty]) this.difficulty = 2
    this.cars = drivers.map((_, i) => gridCar(i))
    this.inputs = drivers.map(() => IDLE)
    // Distribute pace across the actual bots, even when humans occupy the front row.
    // Give every human a replacement driver in case a socket drops mid-race.
    const random = randomStream(seed)
    this.skills = drivers.map(() => 0.37 + random() * 0.3)
    const bots = drivers.flatMap((d, i) => (d.bot ? [i] : []))
    for (let i = bots.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const tmp = bots[i]
      bots[i] = bots[j]
      bots[j] = tmp
    }
    bots.forEach((slot, i) => {
      const pace = bots.length === 1 ? 0.54 : 0.11 + (0.782 * i) / (bots.length - 1)
      this.skills[slot] = pace + (random() - 0.5) * 0.094
    })
  }
  get clock() {
    return this.tick * FIXED - START_TIME
  }
  step() {
    if (this.done) return
    this.tick++
    if (this.clock <= 0) return
    const last = this.cars.map((x) => x.s)
    for (let i = 0; i < this.cars.length; i++) {
      const driver = this.drivers[i],
        v = this.cars[i]
      if (v.finished) continue
      const controls = driver.bot
        ? cpuPilot(this.c, this.cars, i, this.skills[i], this.difficulty, driver.model)
        : this.inputs[i]
      advance(v, driver, controls, this.c, FIXED)
    }
    contacts(this.c, this.cars)
    for (let i = 0; i < this.cars.length; i++) {
      const v = this.cars[i]
      if (v.finished) continue
      const lapEnd = (v.laps.length + 1) * this.c.length
      if (v.s >= lapEnd) {
        const cross = this.clock - FIXED * clamp((v.s - lapEnd) / Math.max(0.001, v.s - last[i]), 0, 1)
        v.laps.push(cross - v.time)
        v.time = cross
        if (v.laps.length === LAPS) {
          v.finished = cross
          v.speed = v.boost = v.charge = 0
          if (!this.firstFinish) {
            this.firstFinish = cross
            this.finishBy = Math.min(CLOCK_LIMIT, cross + 60)
          }
        }
      }
    }
    this.done = this.cars.every((x) => x.finished) || this.clock >= this.finishBy
  }
}
