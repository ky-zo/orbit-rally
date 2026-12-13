import { Vector3 } from 'three'
import { circleDiff, lateral, type Circuit } from './circuit.ts'
import { RADIUS, clamp } from './data.ts'
import type { VehicleState } from './race.ts'

// Plain tuples survive both network snapshots and offline structuredClone.
type XYZ = [number, number, number]
export interface SurfacePose {
  normal: XYZ
  forward: XYZ
}

export function leaveRoad(c: Circuit, v: VehicleState) {
  const f = c.frame(v.s)
  const normal = lateral(f, v.x)
  const forward = f.ahead.applyAxisAngle(normal, -v.yaw)
  v.roam = { normal: normal.toArray(), forward: forward.toArray() }
}

// Move in the car's own tangent plane, then transport its heading to the
// new normal. No dependence on a particular latitude or strip of asphalt.
export function driveSurface(c: Circuit, v: VehicleState, yawRate: number, dt: number) {
  const n = new Vector3().fromArray(v.roam!.normal)
  const forward = new Vector3().fromArray(v.roam!.forward).applyAxisAngle(n, -yawRate * dt)
  const right = forward.clone().cross(n)
  v.shove *= Math.exp(-2.05 * dt)
  n.addScaledVector(forward, ((v.speed + v.shove * Math.sin(v.yaw)) * dt) / RADIUS)
    .addScaledVector(right, ((v.slip + v.shove * Math.cos(v.yaw)) * dt) / RADIUS)
    .normalize()
  forward.projectOnPlane(n).normalize()
  v.roam = { normal: n.toArray(), forward: forward.toArray() }
  v.vy -= 27 * dt
  v.air = Math.max(0, v.air + v.vy * dt)
  if (!v.air) v.vy = 0

  // Only attach to a nearby road. Refine the sample along its tangent to
  // avoid snapping to mesh vertices, and pass beneath elevated decks.
  const nearest = c.closest(n)
  if (nearest.distance > c.outer(nearest.s) + 1.5) return
  const s = nearest.s + RADIUS * n.dot(nearest.f.ahead)
  const f = c.frame(s)
  const x = RADIUS * Math.asin(clamp(n.dot(f.right), -1, 1))
  const arm = c.forkAt(s)
  if (Math.abs(x) > (arm?.outer ?? c.gate) + 0.45 || (arm && Math.abs(x) < arm.inner)) return
  if (f.elevation + x * f.bank > 3 + v.air && c.index < 5) return
  const target = v.laps.length * c.length + c.checkpoints[v.checkpoint]
  v.s = target + circleDiff(s - target, c.length)
  v.x = x
  v.yaw = Math.atan2(forward.dot(f.ahead.clone().cross(n)), forward.dot(f.ahead))
  v.roam = undefined
}

// Off-road s is stale. Intersect the actual motion on the sphere with the
// expected gate's plane, including the tick that leaves or rejoins the road.
export function surfaceCrossing(
  c: Circuit,
  target: number,
  before: Pick<VehicleState, 's' | 'x' | 'roam'>,
  car: VehicleState,
) {
  const normal = (v: typeof before) =>
    v.roam ? new Vector3().fromArray(v.roam.normal) : lateral(c.frame(v.s), v.x)
  const a = normal(before),
    b = normal(car)
  const frame = c.frame(target)
  const from = a.dot(frame.ahead),
    to = b.dot(frame.ahead)
  if (from >= 0 || to < 0 || a.distanceToSquared(b) > (3 / RADIUS) ** 2) return
  const fraction = -from / (to - from)
  const point = a.lerp(b, fraction)
  // atan2 distinguishes this gate from its antipode on the far side.
  const x = RADIUS * Math.atan2(point.dot(frame.right), point.dot(frame.n))
  return { fraction, x }
}
