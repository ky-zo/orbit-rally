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
import { driveSurface, leaveRoad, surfaceCrossing, type SurfacePose } from './roam.ts'
import { circleDiff, type Circuit } from './circuit.ts'

export interface Controls {
  gas: number
  brake: number
  stop?: boolean // Swipe braking stops at zero. The pedal can also reverse.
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
    ...(message.stop === true && typeof message.brake === 'number' && message.brake > 0 ? { stop: true } : {}),
  }
}
export interface VehicleState {
  s: number
  x: number
  yaw: number
  speed: number
  steering: number
  roam?: SurfacePose
  checkpoint: number
  offRoad: number
  shove: number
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
    checkpoint: 0,
    offRoad: 0,
    shove: 0,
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
  a.finished && b.finished
    ? a.finished - b.finished
    : a.finished
      ? -1
      : b.finished
        ? 1
        : b.laps.length - a.laps.length || b.checkpoint - a.checkpoint || b.s - a.s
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

// Only the fork median separates lanes. The outer shoulder is open even
// during contact resolution and client-side prediction.
export function respectDivider(c: Circuit, arm: Arm, x: number, side: number) {
  return arm ? side * Math.max(side * x, insideLimit(arm, wheelMargin(c))) : x
}

export const RECOVERY_DISTANCE = 8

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
  const loose = c.index === 2 || c.index === 3
  const surfaceGrip = c.def.grip
  const grip = spec.grip * surfaceGrip
  const arm = c.forkAt(v.s)
  const margin = wheelMargin(c)
  const limit = (arm?.outer ?? c.gate) - margin
  const dirtBonus = loose && (driver.model === 2 || driver.model === 3)
  const top = spec.top * (dirtBonus ? 1.067 : 1)
  const gear = Math.sign(v.speed)
  const k = c.curvature(v.s)
  v.hit = Math.max(0, v.hit - dt)
  v.recovery = Math.max(0, v.recovery - dt)
  v.boost = Math.max(0, v.boost - dt)
  const outside = Math.abs(v.x) - (arm?.outer ?? c.gate)
  v.offRoad = v.roam || outside > 0 ? v.offRoad + dt : 0
  // Bots return if stranded. Human drivers can explore indefinitely.
  if (
    (input.reset && !v.recovery) ||
    (driver.bot && (v.roam || outside > RECOVERY_DISTANCE || v.offRoad > 2.4))
  ) {
    const target = v.laps.length * c.length + c.checkpoints[v.checkpoint]
    if (v.roam || v.s >= target || v.s < target - c.length * 0.25) {
      v.s = v.laps.length * c.length + (v.checkpoint <= 1 ? -6 : c.checkpoints[v.checkpoint - 1])
      v.x = (Math.sign(v.x) || 1) * (c.forkAt(v.s)?.center ?? 0)
    } else v.x = arm ? (Math.sign(v.x) || 1) * arm.center : v.x * 0.12
    v.roam = undefined
    v.offRoad = 0
    v.yaw = v.shove = v.slip = v.air = v.vy = v.charge = v.steering = v.boost = 0
    v.speed = 2
    v.recovery = 1.65
    v.slide = false
    return
  }
  const airborne = v.air > 0.015
  const rough = !airborne && v.offRoad > 0
  if (rough) v.boost = v.charge = 0

  if (!v.roam && !airborne && c.onBoost(v.s, v.x) && v.speed > 0) v.boost = 1.26
  let resistance = 0
  if (v.roam) resistance += v.speed * (dirtBonus ? 0.53 : 0.72)
  else if (rough) resistance += smooth(0, 1.8, outside) * v.speed * (dirtBonus ? 0.92 : 1.24)
  const dirt = loose ? 1.13 : 0.85
  let clearance = limit - Math.abs(v.x)
  if (arm) clearance = Math.min(clearance, Math.abs(v.x) - insideLimit(arm, margin))
  if (!v.roam) resistance += smooth(dirt, 0, clearance) * v.speed * (dirtBonus ? 0.23 : 0.73)
  const yawRate = driveWheels(v, input, dt, spec, grip, top, resistance)
  if (v.roam) return driveSurface(c, v, yawRate, dt)
  // Collision momentum outlasts tire slip. Let a displaced car steer back in.
  v.shove *= Math.exp(-(2.05 - 1.25 * smooth(4, 10, Math.abs(v.shove))) * dt)
  const dx = v.shove + v.speed * Math.sin(v.yaw) + v.slip * Math.cos(v.yaw)
  const groundSpeed = v.speed * Math.cos(v.yaw) - v.slip * Math.sin(v.yaw)
  const a = v.x / RADIUS
  const metric = clamp(Math.cos(a) - RADIUS * k * Math.sin(a), 0.58, 1.55)
  const ds = groundSpeed / metric
  const transport = (k * Math.cos(a) + Math.sin(a) / RADIUS) * ds
  const old = v.s
  v.s += ds * dt
  const next = c.forkAt(v.s)
  const x = v.x + dx * dt
  // A last-moment steering tap can initially produce a few centimetres of
  // counter-slip. At the tip of the island, follow the driver's input.
  const choosing = next && !arm && Math.abs(x) < 0.28 && Math.abs(input.steer) > 0.25
  const branch = choosing ? Math.sign(input.steer) : Math.sign(arm ? v.x : x) || Math.sign(input.steer) || 1
  const nextHeading = armHeading(next, branch, metric)
  v.yaw += (yawRate - transport) * dt
  if (driver.bot) v.yaw = clamp(v.yaw, -1.49, 1.49)
  v.x = driver.bot ? respectDivider(c, next, x, branch) : x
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
      v.shove = 0
      v.slip = -side * Math.min(5, impact * 0.61)
      if ((v.yaw - nextHeading) * side * gear > 0)
        v.yaw = nextHeading - side * gear * Math.min(0.147, impact * 0.019)
    }
  }

  if (!driver.bot && (Math.abs(v.x) > (next?.outer ?? c.gate) + 1.6 || (next && Math.abs(v.x) < next.inner)))
    leaveRoad(c, v)
  if (airborne || v.vy > 0) {
    const altitude = c.height(old, v.x - dx * dt) + v.air
    v.vy -= dt * (c.index === 4 ? 13 : 27)
    v.air = Math.max(0, altitude + dt * v.vy - c.height(v.s, v.x))
    if (!v.air) v.vy = 0
  } else if (Math.abs(v.x) <= (next?.outer ?? c.gate) && v.speed > 11 && c.jumps.length) {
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

// Use identical steering, braking, tire slip and drift charge in the practice lot and on the track.
export function driveWheels(
  v: VehicleState,
  input: Controls,
  dt: number,
  spec: (typeof VEHICLES)[number],
  grip: number,
  top: number,
  resistance: number,
) {
  const speed = Math.abs(v.speed)
  const gear = Math.sign(v.speed)
  const airborne = v.air > 0.015
  const rough = !airborne && v.offRoad > 0
  const sliding = !rough && input.drift && v.speed > 10 && !airborne && Math.abs(input.steer) > 0.22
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
    acceleration -= resistance
  } else acceleration *= 0.23
  if (v.boost > 0 && !input.brake) acceleration += 18.5
  v.speed = clamp(
    v.speed + acceleration * dt,
    -8.2,
    Math.max(top * (v.boost > 0 ? 1.35 : 1), v.speed - 10.6 * dt),
  )

  if (input.stop && input.brake) v.speed = Math.max(0, v.speed)
  const steerResponse = sliding ? 8.15 : 11.7
  v.steering = mix(v.steering, input.steer, 1 - Math.exp(-dt * steerResponse))
  const inputRate = spec.turn * smooth(0, 8, speed) * (sliding ? 1.227 : 1) * (1 - 0.22 * smooth(12, 33, speed))
  const yawRate = v.steering * gear * inputRate * (airborne ? 0.34 : 1)
  const lateralDamping = sliding ? 4.72 : 10.84
  const slipTarget = (-yawRate * v.speed * (sliding ? 0.218 : 0.064)) / grip
  v.slip = mix(v.slip, slipTarget, 1 - Math.exp(-dt * lateralDamping * grip))
  return yawRate
}

// Only carry actual sideways travel into the next tick as a shove. Absorb
// opposing pressure at the tires so it can't spring back when contact ends.
function press(v: VehicleState, dx: number, dz: number) {
  const sin = Math.sin(v.yaw),
    cos = Math.cos(v.yaw)
  // Cancel an earlier push first, before changing tire slip.
  if (v.shove * dx < 0) {
    const cancelled = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(v.shove))
    v.shove += cancelled
    dx -= cancelled
  }
  const vx = v.speed * sin + v.slip * cos + v.shove
  const absorbed = dx * vx < 0 ? Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(vx)) : 0
  v.shove += dx - absorbed
  v.speed += dz * cos + absorbed * sin
  v.slip += absorbed * cos - dz * sin
}

const halfLength = 1.192
const carWidth = 2.75

/** Rounded ends and continuous sides let doors slide past each other. */
function contacts(c: Circuit, cars: VehicleState[], drivers: Driver[]) {
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i]
    if (a.roam || a.finished || a.recovery > 0.39) continue
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j]
      if (b.roam || b.finished || b.recovery > 0.39 || Math.abs(a.air - b.air) > 1.77) continue
      let ds = circleDiff(a.s - b.s, c.length)
      const lateral = a.x - b.x
      if (Math.abs(ds) > 9.1 || Math.abs(lateral) > 5.2) continue
      if (a.x * b.x < 0 && c.forkAt(a.s) && c.forkAt(b.s)) continue
      const scale = clamp(1 - c.curvature(a.s) * (a.x + b.x) * 0.5, 0.57, 1.51)
      ds *= scale
      const ax = Math.sin(a.yaw),
        az = Math.cos(a.yaw)
      const bx = Math.sin(b.yaw),
        bz = Math.cos(b.yaw)
      // Closest points on two capsule spines. Project each end onto the
      // other spine so a faster car never snags on the middle of a door.
      let x = 0,
        z = 0,
        best = carWidth * carWidth
      for (let end = -halfLength; end <= halfLength; end += 2 * halfLength) {
        const apx = lateral + end * ax,
          apz = ds + end * az
        const alongB = clamp(apx * bx + apz * bz, -halfLength, halfLength)
        const bpx = lateral - end * bx,
          bpz = ds - end * bz
        const alongA = clamp(-bpx * ax - bpz * az, -halfLength, halfLength)
        const dx = apx - alongB * bx,
          dz = apz - alongB * bz
        const ex = bpx + alongA * ax,
          ez = bpz + alongA * az
        if (dx * dx + dz * dz < best) {
          x = dx
          z = dz
          best = x * x + z * z
        }
        if (ex * ex + ez * ez < best) {
          x = ex
          z = ez
          best = x * x + z * z
        }
      }
      if (best >= carWidth * carWidth) continue
      const dist = Math.sqrt(best)
      if (dist < 0.001) {
        x = Math.sign(lateral) || 1
        z = 0
      } else {
        x /= dist
        z /= dist
      }

      const vxA = a.speed * ax + a.slip * az + a.shove
      const vxB = b.speed * bx + b.slip * bz + b.shove
      const vzA = a.speed * az - a.slip * ax
      const vzB = b.speed * bz - b.slip * bx
      const closing = (vxB - vxA) * x + (vzB - vzA) * z
      // The car leaning in keeps most of its line. Rear impacts and equal
      // pressure are shared evenly. Never add a separation speed or gap.
      const intoA = Math.max(0, -vxA * x)
      const intoB = Math.max(0, vxB * x)
      const share = 0.5 - (0.46 * x * x * (intoA - intoB)) / (intoA + intoB + 1)
      const overlap = carWidth - dist
      const moveA = overlap * share,
        moveB = overlap - moveA
      a.s += (z * moveA) / scale
      b.s -= (z * moveB) / scale
      a.x = drivers[i].bot
        ? respectDivider(c, c.forkAt(a.s), a.x + x * moveA, Math.sign(a.x) || 1)
        : a.x + x * moveA
      b.x = drivers[j].bot
        ? respectDivider(c, c.forkAt(b.s), b.x - x * moveB, Math.sign(b.x) || -1)
        : b.x - x * moveB
      if (closing <= 0) continue
      // Inelastic contact: match normal speeds, preserve tangential motion.
      const slowA = closing * share,
        slowB = closing - slowA
      press(a, x * slowA, z * slowA)
      press(b, -x * slowB, -z * slowB)
      if (closing > 5.2) {
        a.hit = Math.max(a.hit, 0.183)
        b.hit = Math.max(b.hit, 0.183)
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
  { pace: 27.5, spread: 4.5, caution: 0.19, precision: 0.82 },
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
      speed: lowGravity ? 30 - severity * 12 : 34 - severity * 13,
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
  // Brake for turns that would require more steering lock than the car has.
  for (let step = 1; step <= 5; step++) {
    const d = step * lead * 0.7
    const bend = Math.abs(c.curvature(v.s + d))
    speed = Math.min(speed, (0.69 * spec.turn) / Math.max(0.01, bend) + d * 0.42)
  }
  if (c.onBoost(v.s + lead, 0)) target *= 0.75
  let jumping = false
  if (c.jumps.length) {
    for (const jump of plansFor(c)) {
      const d = circleDiff(jump.ramp - v.s, c.length)
      if (d < -48 || d > 32) continue
      jumping = d > 0 && d < lead + 5
      target = mix(target, jump.lane * 0.55, jump.severity * smooth(26, 5, d) * smooth(-18, -6, d))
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
    if (i === j || other.roam || other.finished || other.recovery > 0.39 || Math.abs(v.air - other.air) > 1.77)
      continue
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
  const feed = ((near * 0.79 + curve * 0.21) * v.speed) / metric
  let steer = clamp((headingError * 8.5 + feed) / rate, -1, 1)

  // Commit only to a sustained bend. Release once the charge clears the
  // boost threshold, or earlier if the turn reverses.
  let drift = false
  if (
    difficulty >= 2 &&
    Math.abs(v.x) < edge - 0.7 &&
    !approach &&
    !jumping &&
    v.speed > 20 &&
    v.boost < 0.01 &&
    v.air < 0.015 &&
    !v.hit
  ) {
    const threshold =
      difficulty === 3 ? (c.jumps.length ? 0.058 : 0.042) - 0.004 * skill : 0.089 - 0.026 * skill
    drift = v.slide
      ? v.charge < 0.635 && Math.sign(v.steering) * near > 0.002
      : Math.abs(arc) > threshold &&
        near * curve > 0 &&
        near * c.curvature(v.s + lead + 5) > 0 &&
        v.steering * near > 0 &&
        Math.sign(near) * v.x < 2.85
    if (drift) steer = clamp(steer * 1.1, -1, 1)
  }
  return {
    gas: v.speed < speed + 0.35 ? 1 : 0,
    brake: v.speed > speed + 1.6 ? 0.78 : 0,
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
    public freeDrive = false,
  ) {
    if (!Number.isInteger(difficulty) || !DIFFICULTIES[difficulty]) this.difficulty = 2
    if (freeDrive) this.finishBy = Infinity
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
    return this.tick * FIXED - (this.freeDrive ? 0 : START_TIME)
  }
  step() {
    if (this.done) return
    this.tick++
    if (this.clock <= 0) return
    const last = this.cars.map(({ s, x, roam, recovery }) => ({ s, x, roam, recovery }))
    for (let i = 0; i < this.cars.length; i++) {
      const driver = this.drivers[i],
        v = this.cars[i]
      if (v.finished) continue
      const controls = driver.bot
        ? cpuPilot(this.c, this.cars, i, this.skills[i], this.difficulty, driver.model)
        : this.inputs[i]
      advance(v, driver, controls, this.c, FIXED)
    }
    contacts(this.c, this.cars, this.drivers)
    for (let i = 0; i < this.cars.length; i++) {
      const v = this.cars[i]
      if (v.finished) continue
      // Only a continuous forward crossing through the expected gate earns
      // credit. A reattachment to a different road cannot trigger a gate.
      const gates = this.c.checkpoints
      const target = v.laps.length * this.c.length + gates[v.checkpoint]
      const before = last[i]
      if (v.recovery > before.recovery) continue
      let fraction: number, x: number
      if (v.roam || before.roam) {
        const crossing = surfaceCrossing(this.c, target, before, v)
        if (!crossing) continue
        fraction = crossing.fraction
        x = crossing.x
      } else {
        const distance = circleDiff(target - before.s, this.c.length)
        const step = v.s - before.s
        if (!(distance > 0 && distance <= step && step <= 3)) continue
        fraction = distance / step
        x = mix(before.x, v.x, fraction)
      }
      const arm = this.c.forkAt(target)
      if (Math.abs(x) > this.c.checkpointEdge(target) || (arm && Math.abs(x) < arm.inner)) {
        if (this.drivers[i].bot) {
          v.s = target - 2
          v.x = arm ? Math.sign(v.x) * arm.center : 0
          v.speed = 3
          v.shove = v.yaw = v.slip = 0
          v.recovery = 1.65
        }
        continue
      }
      const cross = this.clock - FIXED * (1 - fraction)
      // Rebase after a missed gate followed by another circuit.
      if (!v.roam) v.s = target + circleDiff(v.s - target, this.c.length)
      if (v.checkpoint === 0 && this.freeDrive) v.time = cross
      if (v.checkpoint < gates.length - 1) {
        v.checkpoint++
      } else {
        v.checkpoint = 1
        v.laps.push(cross - v.time)
        v.time = cross
        if (!this.freeDrive && v.laps.length === LAPS) {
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
