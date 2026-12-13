import { CatmullRomCurve3, Vector3 } from 'three'
import { RADIUS, TRACKS, ROAD_HEIGHT, mod, mix, clamp, smooth } from './data.ts'
import type { Fork, TrackDef } from './data.ts'

export const D = Math.PI / 180
export function polar(lon: number, lat: number) {
  lon *= D
  lat *= D
  return new Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat))
}

export interface Frame {
  n: Vector3
  ahead: Vector3
  right: Vector3
  slope: number
  bank: number
  bankRate: number
  elevation: number
  k: number
}

export function lateral(frame: Frame, offset: number) {
  return frame.n
    .clone()
    .multiplyScalar(Math.cos(offset / RADIUS))
    .addScaledVector(frame.right, Math.sin(offset / RADIUS))
}

// A bank is the change in road height per metre across its width.
export function roadUp(frame: Frame, n: Vector3, x: number) {
  const side = frame.ahead.clone().cross(n)
  const gradient = (frame.slope + x * frame.bankRate) / Math.max(0.56, 1 - frame.k * x)
  return n.clone().addScaledVector(side, -frame.bank).addScaledVector(frame.ahead, -gradient).normalize()
}

export function circleDiff(d: number, length: number) {
  return d - Math.round(d / length) * length
}

export class Circuit {
  def: TrackDef
  length: number
  step: number
  size: number
  samples: Frame[] = []
  boosts: number[]
  jumps: number[]
  readonly forks: readonly Fork[]
  readonly crossings: { over: number; under: number }[] = []
  readonly checkpoints: number[]
  gate: number
  constructor(public index: number) {
    this.def = TRACKS[index]
    this.forks = this.def.forks
    const curve = new CatmullRomCurve3(
      this.def.knots.map(([lon, lat]) => polar(lon, lat)),
      true,
      'centripetal',
    )
    // Reparameterize after projection. Distances stay in world units across the seam.
    const points = curve.getPoints(5000).map((v) => v.normalize())
    const dist = [0]
    for (let i = 1; i < points.length; i++)
      dist.push(dist[i - 1] + points[i].distanceTo(points[i - 1]) * RADIUS)
    this.length = dist[dist.length - 1]
    this.size = Math.ceil(this.length * 2.8)
    this.step = this.length / this.size
    this.gate = this.def.width / 2
    let p = 0
    const normals: Vector3[] = []
    for (let i = 0; i < this.size; i++) {
      const d = this.step * i
      while (dist[p + 1] < d) p++
      normals.push(
        points[p]
          .clone()
          .lerp(points[p + 1], (d - dist[p]) / (dist[p + 1] - dist[p]))
          .normalize(),
      )
    }
    // Round corners with a periodic Gaussian kernel before computing banking frames.
    const sigma = 5.8 / this.step
    const fair = normals.map((_, i) => {
      const v = new Vector3()
      for (let j = -Math.ceil(sigma * 3); j <= sigma * 3; j++) {
        v.addScaledVector(normals[mod(i + j, this.size)], Math.exp(-0.5 * (j / sigma) ** 2))
      }
      return v.normalize()
    })
    const arc = [0]
    fair.push(fair[0])
    for (let i = 1; i <= this.size; i++) arc.push(arc[i - 1] + RADIUS * fair[i].distanceTo(fair[i - 1]))
    this.length = arc[this.size]
    this.step = this.length / this.size
    this.boosts = this.def.boosts.map((t) => t * this.length)
    this.jumps = this.def.jumps.map((t) => t * this.length)
    p = 0
    for (let i = 0; i < this.size; i++) {
      const d = i * this.step
      while (arc[p + 1] < d) p++
      normals[i]
        .copy(fair[p])
        .lerp(fair[p + 1], (d - arc[p]) / (arc[p + 1] - arc[p]))
        .normalize()
    }
    const at = (i: number) => normals[mod(i, this.size)]
    for (let i = 0; i < this.size; i++) {
      const n = at(i)
      const ahead = at(i + 2)
        .clone()
        .sub(at(i - 2))
        .projectOnPlane(n)
        .normalize()
      const right = ahead.clone().cross(n).normalize()
      this.samples.push({ n, ahead, right, k: 0, slope: 0, bank: 0, bankRate: 0, elevation: 0 })
    }
    // Find the precise intersection of each pair of centre lines after smoothing.
    // Project their separation onto the two tangents and solve for both arc distances.
    for (const [a, b] of this.def.bridges) {
      let over = a * this.length,
        under = b * this.length
      for (let j = 0; j < 5; j++) {
        const upper = this.frame(over),
          lower = this.frame(under)
        const delta = lower.n.clone().sub(upper.n).multiplyScalar(RADIUS)
        const dot = upper.ahead.dot(lower.ahead)
        const p = delta.dot(upper.ahead),
          q = delta.dot(lower.ahead)
        over += (p - dot * q) / (1 - dot * dot)
        under += (dot * p - q) / (1 - dot * dot)
      }
      this.crossings.push({ over, under })
    }
    for (let i = 0; i < this.size; i++) {
      const f = this.samples[i]
      const s = i * this.step
      f.elevation = this.height(s)
      f.slope = (this.height(s + 0.35) - this.height(s - 0.35)) / 0.7
      const j = 3
      f.k =
        this.samples[mod(i + j, this.size)].ahead
          .clone()
          .sub(this.samples[mod(i - j, this.size)].ahead)
          .dot(f.right) /
        (2 * j * this.step)
    }
    if (this.index === 1 || this.index === 4) {
      for (let i = 0; i < this.size; i++) {
        const f = this.samples[i]
        let curve = 0
        for (let j = -19; j <= 19; j++) curve += this.samples[mod(i + j, this.size)].k / 39
        const rise = smooth(1.8, 8, this.hillHeight(i * this.step))
        f.bank = clamp(-curve * 14, -0.693, 0.693) * rise * (this.index === 1 ? 1 : 0.697)
      }
      for (let i = 0; i < this.size; i++) {
        this.samples[i].bankRate =
          (this.samples[mod(i + 1, this.size)].bank - this.samples[mod(i - 1, this.size)].bank) /
          (2 * this.step)
      }
    }
    // Prefer straight approaches. A gate at a split spans both routes.
    this.checkpoints = [0]
    const sections = 10
    for (let i = 1; i < sections; i++) {
      const center = (this.length * i) / sections
      let best = center,
        score = Infinity
      for (let offset = -15; offset <= 15; offset++) {
        const at = center + offset
        const cost =
          Math.abs(this.curvature(at)) * 90 +
          Math.abs(offset) * 0.11 +
          (this.forkAt(at) ? 10 : 0) +
          (this.crossings.some(({ over, under }) => Math.min(Math.abs(at - over), Math.abs(at - under)) < 12)
            ? 10
            : 0)
        if (cost < score) {
          best = at
          score = cost
        }
      }
      this.checkpoints.push(best)
    }
    this.checkpoints.push(this.length)
  }
  // Keep the deck flat over both lanes and ease back down to the planet.
  bridgeLift(s: number) {
    for (let i = 0; i < this.crossings.length; i++) {
      const d = Math.abs(circleDiff(s - this.crossings[i].over, this.length))
      if (d < 58) return this.def.bridges[i][2] * smooth(58, 12, d)
    }
    return 0
  }
  // Bank only for hills so a jump lip cannot twist the outer edge of a turn.
  private hillHeight(s: number) {
    let h = ROAD_HEIGHT
    for (const [c, r, high] of this.def.banks) {
      const t = Math.min(1, Math.abs(circleDiff(s / this.length - c, 1)) / r)
      h += (0.5 + 0.5 * Math.cos(t * Math.PI)) * high
    }
    return h
  }
  height(s: number, offset = 0) {
    let h = this.hillHeight(s) + this.bridgeLift(s)
    for (const jump of this.jumps) {
      const d = circleDiff(s - jump, this.length)
      if (d > -10 && d < 10) {
        const t = Math.max(0, 1 - Math.abs(d / 10))
        h += t * t * (this.index === 1 ? 2.3 : 1.55)
      }
    }
    if (offset !== 0 && (this.index === 1 || this.index === 4)) {
      const x = mod(s / this.step, this.size),
        i = Math.floor(x)
      h += offset * mix(this.samples[i].bank, this.samples[(i + 1) % this.size].bank, x - i)
    }
    return h
  }
  curvature(s: number) {
    const x = mod(s / this.step, this.size)
    const i = Math.floor(x)
    return mix(this.samples[i].k, this.samples[(i + 1) % this.size].k, x - i)
  }
  frame(s: number): Frame {
    const x = mod(s / this.step, this.size)
    const i = Math.floor(x)
    const a = this.samples[i],
      b = this.samples[(i + 1) % this.size],
      t = x - i
    const n = a.n.clone().lerp(b.n, t).normalize()
    const ahead = a.ahead.clone().lerp(b.ahead, t).projectOnPlane(n).normalize()
    return {
      n,
      ahead,
      right: ahead.clone().cross(n),
      elevation: mix(a.elevation, b.elevation, t),
      k: mix(a.k, b.k, t),
      slope: mix(a.slope, b.slope, t),
      bank: mix(a.bank, b.bank, t),
      bankRate: mix(a.bankRate, b.bankRate, t),
    }
  }
  position(s: number, offset = 0, up = 0) {
    const f = this.frame(s)
    return lateral(f, offset).multiplyScalar(RADIUS + f.elevation + f.bank * offset + up)
  }
  // A two-stage lookup keeps terrain and prop placement cheap during world creation.
  closest(v: Vector3) {
    let best = 0,
      max = -2
    const samples = this.samples
    for (let i = 0; i < samples.length; i += 14) {
      const dot = samples[i].n.dot(v)
      if (dot > max) {
        max = dot
        best = i
      }
    }
    let nearest = best
    for (let i = best - 8; i <= best + 8; i++) {
      const j = (i + samples.length) % samples.length
      const dot = samples[j].n.dot(v)
      if (dot > max) {
        max = dot
        nearest = j
      }
    }
    const f = samples[nearest]
    const distance = RADIUS * Math.sqrt(Math.max(0, 2 - 2 * max))
    return { s: nearest * this.step, distance, f, side: Math.sign(v.dot(f.right)) }
  }
  // The two arms start as halves of one road. The median opens between them
  // and their outer edges flare to leave passing space on each arm.
  forkAt(s: number) {
    if (!this.forks.length) return
    const at = mod(s, this.length)
    for (const fork of this.forks) {
      const entry = at - fork.start,
        exit = fork.end - at
      const distance = Math.min(entry, exit)
      if (distance < 0) continue
      const taper = (fork.end - fork.start) * 0.38
      const t = Math.min(distance / taper, 1)
      const spread = t * t * (3 - 2 * t)
      const inner = fork.gap * 0.5 * spread
      const width = mix(this.gate, fork.width, spread)
      const outer = inner + width
      const center = inner + width * 0.5
      const slope = ((entry < exit ? 1 : -1) * 3 * t * (1 - t) * (fork.gap + fork.width - this.gate)) / taper
      return { fork, inner, outer, center, width, slope, distance }
    }
  }
  outer(s: number) {
    return this.forkAt(s)?.outer ?? this.gate
  }
  // Extend timing across the shoulders without changing the road or its grip.
  checkpointEdge(s: number) {
    return this.outer(s) + 4.5
  }
  onBoost(s: number, offset: number) {
    const arm = this.forkAt(s)
    if (arm)
      return (
        Math.abs(circleDiff(s - arm.fork.boost, this.length)) < 3.4 &&
        Math.abs(offset - arm.fork.side * arm.center) < arm.width * 0.5 - 1
      )
    return (
      Math.abs(offset) < this.gate - 1 &&
      this.boosts.some((b) => Math.abs(circleDiff(s - b, this.length)) < 3.4)
    )
  }
}
const circuits = new Map<number, Circuit>()
export function getCircuit(id: number) {
  if (!circuits.has(id)) circuits.set(id, new Circuit(id))
  return circuits.get(id)!
}
