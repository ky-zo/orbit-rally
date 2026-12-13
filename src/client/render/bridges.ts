import { Group, MeshBasicMaterial, TorusGeometry } from 'three'
import { circleDiff, type Circuit } from '../../shared/circuit.ts'
import { RADIUS } from '../../shared/data.ts'
import { Batch, TAU, type Ink, type Triple } from './kit.ts'
import { bark, gold, iron, ivory, navy, pennant, red, silver, wood } from './set.ts'

const sides = [-1, 1]
const copper = '#f15b22',
  lemon = '#fff287',
  aqua = '#76ffff',
  plum = '#453279'

// Bridge drawings use [metres from the crossing, signed lane offset, height above the deck].
// Map each joint separately so a curving viaduct follows the planet all the way down its ramps.
class Span {
  edge: number
  constructor(
    readonly c: Circuit,
    readonly over: number,
    readonly body: Batch,
    readonly light: Batch,
  ) {
    this.edge = c.gate + 1.04
  }
  point([s, x, y]: Triple) {
    return this.c.position(this.over + s, x, y).toArray() as Triple
  }
  beam(color: Ink, a: Triple, b: Triple, r: number, lit = false) {
    const batch = lit ? this.light : this.body
    batch.rod(color, this.point(a), this.point(b), r)
  }
  tie(s: number, x: number, color: Ink) {
    this.beam(color, [s, Math.sign(x) * (this.c.gate - 0.3), -0.57], [s, x, -0.57], 0.39)
  }
  at(s: number, x: number, paint: (b: Batch, lights: Batch) => void) {
    const origin = this.c.position(this.over + s, x)
    const n = origin.clone().normalize()
    const f = this.c.frame(this.over + s)
    this.body.at(origin, n, f.ahead)
    this.light.at(origin, n, f.ahead)
    paint(this.body, this.light)
    this.body.root.identity()
    this.light.root.identity()
  }
  // Only drop a pier to the terrain when its whole footprint clears every lower lane.
  // Around a skew crossing one side may need to cantilever from the bridge instead.
  pier(s: number, x: number, r: number, ink: Ink, cap: Ink) {
    const p = this.c.position(this.over + s, x)
    const h = p.length() - RADIUS
    if (h < 3) return
    const n = p.normalize(),
      limit = ((this.c.gate + 1.5 + r + 0.23) / RADIUS) ** 2
    const blocked = this.c.samples.some(
      (f, i) =>
        n.distanceToSquared(f.n) < limit &&
        Math.abs(circleDiff(i * this.c.step - this.over - s, this.c.length)) > 18,
    )
    if (blocked) return
    this.at(s, x, (b) => {
      b.cylinder(ink, [0, -(h + 1) * 0.5, 0], r * 0.63, r * 0.83, h + 1, undefined, 8)
      b.cylinder(cap, [0, 0.31 - h, 0], r, r, 0.97, undefined, 8)
      b.cylinder(cap, [0, -1.49, 0], r * 0.84, r * 0.84, 0.58, undefined, 8)
    })
  }
}

function suspension(span: Span) {
  for (const side of sides) {
    const x = side * span.edge
    for (const end of sides) {
      const s = end * 12
      span.pier(s, x, 1.21, red, navy)
      span.at(s, x, (b, light) => {
        b.box('#ae2931', [0, 5.81, 0], [1.48, 14.79, 1.48])
        b.box(red, [0, 6.01, 0], [1.73, 14.37, 1.03])
        b.box(red, [0, 6.01, 0], [1.04, 14.37, 1.78])
        b.box(navy, [0, -0.22, 0], [1.99, 1.86, 2.09])
        for (const y of [1.6, 10.46, 12.81]) {
          b.box(ivory, [0, y, 0], [1.88, 0.44, 1.89])
          b.box(red, [0, y + 0.33, 0], [2.07, 0.27, 2.07])
        }
        b.cylinder(navy, [0, 13.51, 0], 0.67, 0.86, 0.42)
        light.ball(lemon, [0, 13.86, 0], [0.47, 0.48, 0.47], undefined, 8)
      })
      span.at(end * 24, x, (b) => {
        b.box(navy, [0, 0.53, 0], [1.53, 2.69, 1.92])
        b.box(red, [0, 1.54, 0], [1.64, 0.83, 2.11])
      })
    }
    const cable = (s: number): Triple => {
      const a = Math.abs(s) / 12
      return [s, x, a <= 1 ? 2.63 + 10.17 * a * a : 1.67 + 11.13 * (2 - a) ** 1.42]
    }
    for (let s = -24; s < 24; s += 1.5) {
      span.beam(red, cable(s), cable(s + 1.5), 0.245)
      if (s % 12 !== 0) span.beam(ivory, [s, x, -0.46], cable(s), 0.088)
      if (s % 3 === 0) span.tie(s, x, red)
      span.beam('#b4222c', [s, x, -0.57], [s + 1.5, x, -0.57], 0.48)
    }
  }
  for (const s of [-12, 12]) {
    const x = span.edge
    for (let k = 0; k < 8; k++) {
      const a = (2 * k) / 8 - 1
      for (const y of [10.27, 12.46]) span.beam(red, [s, x * a, y], [s, x * (a + 0.25), y], 0.39)
      span.beam(
        k % 2 ? red : '#c9272c',
        [s, x * a, k % 2 ? 12.46 : 10.27],
        [s, x * (a + 0.25), k % 2 ? 10.27 : 12.46],
        0.195,
      )
    }
  }
}

// Two steel bowstrings. The diagonal members terminate at alternate upper and lower joints.
function stunt(span: Span) {
  const amber = '#ff8b0d'
  for (const side of sides) {
    const x = side * (span.edge + 0.32)
    const chord = (i: number): Triple => {
      const s = 3 * i
      return [s, x, 1.64 + 7.95 * (1 - (i / 6) ** 2)]
    }
    for (let i = -6; i <= 6; i++) {
      const s = 3 * i
      const pivot: Triple = [s, x, 0]
      const cap = chord(i)
      span.tie(s, x, iron)
      span.beam(iron, pivot, cap, 0.28)
      if (i < 6) {
        const right = chord(i + 1)
        span.beam(amber, cap, right, 0.499)
        span.beam(navy, [s, x, -0.4], [s + 3, x, -0.4], 0.69)
        span.beam(aqua, [s, x + side * 0.43, 0.34], [s + 3, x + side * 0.43, 0.34], 0.117, true)
        if (i % 2) span.beam(copper, pivot, right, 0.29)
        else span.beam(copper, cap, [s + 3, x, 0], 0.29)
      }
      span.at(s, x, (b, l) => {
        b.box(navy, [0, cap[2], 0], [1.34, 1.23, 1.169])
        l.box(i % 2 ? lemon : aqua, [0, cap[2] + 0.632, 0], [0.822, 0.15, 0.771])
        b.cylinder(silver, [side * 0.722, cap[2], 0], 0.34, 0.34, 0.181, [0, 0, Math.PI / 2], 8)
        if (i % 2 === 0) {
          b.box(amber, [0, 0.15, 0], [1.38, 2.85, 1.53])
          b.box(navy, [0, 0.41, 0], [1.42, 0.52, 1.58])
        }
      })
    }
    for (const s of [-18, 18]) span.pier(s, x, 1.15, iron, copper)
  }
  // Open crown with a luminous centre stripe.
  const x = span.edge + 0.32
  for (const side of sides) {
    span.beam(amber, [0, side * x, 9.59], [0, side * x * 0.58, 11.64], 0.523)
    span.beam(navy, [0, side * x * 0.58, 11.64], [0, 0, 11.64], 0.54)
    span.beam(aqua, [0, side * x * 0.58, 12.14], [0, 0, 12.14], 0.15, true)
  }
}

function blossom(b: Batch, side: number, tint: Ink) {
  // Tilt out toward the sky so the petals read from the overhead camera.
  b.local([side * 0.43, 5.56, 0], [0.23, 0, -side * 0.38], 1, () => {
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7
      b.ball(tint, [Math.sin(a) * 0.889, 0.062, Math.cos(a) * 0.889], [0.46, 0.29, 0.878], [0.138, a, 0], 7)
    }
    b.ball(gold, [0, 0.303, 0], [0.69, 0.52, 0.69], undefined, 8)
    b.ball(lemon, [0.12, 0.738, 0.1], [0.26, 0.12, 0.29], undefined, 6)
  })
}

function canopy(span: Span) {
  for (const side of sides) {
    const x = span.edge * side
    for (const s of [-16, -8, 0, 8, 16]) {
      if (s) span.pier(s, x, 0.85, bark, wood)
      span.at(s, x, (b) => {
        b.cylinder(wood, [0, 1.882, 0], 0.438, 0.812, 6.013, undefined, 7)
        b.rod('#319329', [0, 3.13, 0], [side * 0.39, 5.59, 0], 0.302)
        for (const h of [1.56, 1.99, 3.66]) b.cylinder('#ffbf50', [0, h, 0], 0.697, 0.714, 0.311, undefined, 8)
        for (const sign of sides)
          b.rock(
            sign > 0 ? '#9be01c' : '#73c817',
            [0.45 * side, 4.335, sign * 0.686],
            [0.748, 0.354, 1.159],
            [-sign * 0.41, 0.13, 0.05],
          )
        blossom(b, side, s === 0 ? '#ff5b62' : s % 16 === 0 ? ivory : '#ff79b6')
      })
    }
    const vine = (d: number): Triple => [
      d,
      x + side * 0.292 * Math.sin((d * Math.PI) / 4),
      2.23 + 1.34 * Math.cos((d * Math.PI) / 4),
    ]
    for (let d = -16; d < 16; d++) {
      span.beam('#26813d', vine(d), vine(d + 1), 0.232)
      span.beam(bark, [d, x, -0.42], [d + 1, x, -0.42], 0.49)
      if (d % 4 === 0) span.tie(d, x, wood)
      if (d % 2 === 0) continue
      const [, edge, h] = vine(d)
      span.at(d, edge, (b) => {
        const depth = d % 3 === 0 ? 1.41 : 0.63
        b.rock(
          d % 3 ? '#61bc25' : '#b7ec3d',
          [side * 0.522, h + 0.025, 0],
          [0.845, 0.249, 0.554],
          [0, 0.483 * Math.sin(d), side * 0.31],
          1,
        )
        b.rod('#37883d', [0, -0.5, 0], [0.18 * side, -0.5 - depth, 0], 0.123)
        b.ball('#ffa21e', [0.18 * side, -0.5 - depth, 0], [0.31, 0.435, 0.311], undefined, 7)
      })
    }
  }
}

function trestle(span: Span) {
  const honey = '#e19342',
    terra = '#a74223'
  for (const side of sides) {
    const x = span.edge * side
    for (let s = -15; s <= 15; s += 5) {
      if (Math.abs(s) >= 10) span.pier(s, x, 0.896, bark, iron)
      span.at(s, x, (b, l) => {
        b.box(wood, [0, 1.152, 0], [0.846, 5.01, 0.884])
        b.box(honey, [0, 3.692, 0], [1.267, 0.368, 1.271])
        b.box(iron, [0, 0.44, 0], [1.007, 0.531, 1.013])
        if (Math.abs(s) === 15) {
          pennant(b, 0, 3.763, 0, red, 3.444, true, side)
        } else {
          b.cylinder(navy, [0, 4.054, 0], 0.413, 0.572, 0.367, undefined, 8)
          l.cylinder('#ffc934', [0, 4.517, 0], 0.394, 0.394, 0.641, undefined, 8)
          b.cylinder(terra, [0, 4.982, 0], 0.137, 0.612, 0.407, undefined, 8)
        }
      })
      if (s === 15) continue
      span.beam(terra, [s, x, 3.34], [s + 5, x, 3.34], 0.422)
      span.beam(bark, [s, x, -0.765], [s + 5, x, -0.765], 0.542)
      for (const sign of sides) {
        const outer = x + side * sign * 0.214
        span.beam(honey, [s, outer, 1.331 + 1.827 * sign], [s + 5, outer, 1.331 - 1.827 * sign], 0.267)
      }
    }
  }
  for (let s = -15; s <= 15; s += 2.5) {
    const w = span.edge + 0.741
    span.beam(wood, [s, -w, -0.748], [s, w, -0.748], 0.338)
  }
}

function lunar(span: Span) {
  const violet = '#af50ff',
    pearl = '#e7eaff'
  // Floating half-rings keep the lower lane open. Their visible backs carry a second neon band.
  for (const s of [-12, 0, 12]) {
    span.at(s, 0, (b, l) => {
      const r = span.edge + 1.981
      const ink = s === 0 ? '#ff55ee' : aqua
      const arc = new TorusGeometry(r, 0.567, 8, 32, Math.PI)
      const strip = new TorusGeometry(r, 0.158, 6, 32, Math.PI)
      b.add(arc, plum, [0, 2.46, 0], [1, 1, 1])
      for (const z of [-0.573, 0.573]) l.add(strip, ink, [0, 2.46, z], [1, 1, 1])
      for (let i = 0; i <= 12; i++) {
        const a = (Math.PI * i) / 12
        const x = Math.cos(a),
          y = Math.sin(a)
        b.box(i % 3 ? violet : pearl, [x * r, 2.46 + y * r, 0], [1.39, 0.633, 1.486], [0, 0, a])
        l.box(ink, [x * (r + 0.696), 2.46 + y * (r + 0.696), 0], [0.098, 0.424, 1.129], [0, 0, a])
      }
      for (const side of sides) {
        b.box(plum, [side * (r - 0.51), 0.52, 0], [2.181, 4.325, 2.417])
        b.box(pearl, [side * (r - 0.51), 1.968, 0], [2.223, 0.599, 2.512])
        l.box(ink, [side * (r - 0.51), 0.74, 0], [2.348, 0.427, 2.593])
      }
      arc.dispose()
      strip.dispose()
    })
  }
  for (const side of sides) {
    const x = (span.edge + 0.24) * side
    for (let s = -15; s < 15; s += 1.5) {
      span.beam(plum, [s, x, -0.152], [s + 1.5, x, -0.152], 0.73)
      for (const n of sides) {
        const wave = (t: number): Triple => [
          t,
          x + side * 0.682,
          1.871 + n * 1.221 * Math.cos((t * Math.PI) / 6),
        ]
        span.beam(n === 1 ? aqua : '#ff50ed', wave(s), wave(s + 1.5), 0.128, true)
      }
      if (s % 3 === 0) {
        span.tie(s, x, violet)
        span.beam(iron, [s, x + side * 0.682, -0.293], [s, x + side * 0.682, 3.127], 0.146)
      }
    }
  }
}

export function buildBridges(c: Circuit): Group {
  const group = new Group()
  const body = new Batch(),
    light = new Batch()
  const draw = [suspension, stunt, canopy, trestle, lunar][c.index]
  for (const { over } of c.crossings) draw(new Span(c, over, body, light))
  if (body.indices.length) group.add(body.mesh())
  if (light.indices.length) group.add(light.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
  return group
}
