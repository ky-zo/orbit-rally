import { DoubleSide, PlaneGeometry, type Vector3 } from 'three'
import { RADIUS, smooth } from '../../shared/data.ts'
import { lateral, polar } from '../../shared/circuit.ts'
import { Batch, V, Y, type Ink } from './kit.ts'
import { type Stage, bark, gold, iron, ivory, navy, red, silver, wood } from './set.ts'

const italy = ['#0ca463', '#fffef0', '#ef252a']
const belgium = ['#191e30', '#ffcf08', '#fd263c']
const windowBlue = '#245783'
const terracotta = '#d73f20'

// Bake all the cloth into one draw call. Animate in each pole's local frame so
// that the wind ripples across the tricolour even on the far side of the globe.
class Flags {
  private cloth = new Batch()
  private strip = new PlaneGeometry(1, 1, 5, 2)
  private waves: { start: number; direction: Vector3; phase: number }[] = []
  colors: string[]
  constructor(private s: Stage) {
    this.colors = s.c.index === 6 ? italy : belgium
  }
  put(x: number, y: number, z: number, height: number, yaw = 0) {
    const { b, random } = this.s
    b.cylinder(navy, [x, y + height * 0.48, z], 0.09, 0.14, height * 1.06, undefined, 7)
    b.ball(gold, [x, y + height, z], [0.23, 0.23, 0.23], undefined, 6)
    const w = height * 0.78,
      h = w * 0.6
    b.local([x, y + height - 0.25, z], [0, yaw, 0], 1, () => {
      this.cloth.root.copy(b.root)
      this.waves.push({
        start: this.cloth.vertices.length / 3,
        phase: random() * 6,
        direction: V(0, 0, 1)
          .transformDirection(b.root)
          .multiplyScalar(w * 0.095 * b.root.getMaxScaleOnAxis()),
      })
      this.colors.forEach((c, i) => {
        const { position, uv } = this.strip.attributes
        for (let j = 0; j < uv.count; j++) {
          const u = (i + uv.getX(j)) / 3,
            v = 1 - uv.getY(j)
          position.setXYZ(j, u, -v * (1 - 0.17 * u) - u * 0.12, (v - 0.37) * 0.83 * Math.min(1, u * 2.4))
        }
        this.strip.computeVertexNormals()
        this.cloth.add(this.strip, c, [0, 0, 0], [w, h, h])
      })
    })
  }
  finish() {
    const mesh = this.cloth.mesh(undefined, false)
    mesh.material.side = DoubleSide
    const p = mesh.geometry.attributes.position,
      rest = p.array.slice()
    const uv = this.strip.attributes.uv
    const phase = Array.from(
      { length: uv.count * 3 },
      (_, i) => (Math.floor(i / uv.count) + uv.getX(i % uv.count)) / 3,
    )
    this.s.animated.push((t) => {
      for (const { start, direction, phase: shift } of this.waves) {
        for (let j = 0; j < phase.length; j++) {
          const u = phase[j],
            v = start + j
          const dz = Math.sin(shift + t * 4.6 - u * 8.6) * Math.min(1, u * 2.8)
          p.setXYZ(
            v,
            rest[v * 3] + direction.x * dz,
            rest[v * 3 + 1] + direction.y * dz,
            rest[v * 3 + 2] + direction.z * dz,
          )
        }
      }
      p.needsUpdate = true
    })
    this.strip.dispose()
    this.s.root.add(mesh)
  }
}

// Place a building facing the racing line. Its foundation reaches into the
// hillside and the three reservations keep the corners clear of tree crowns.
function atRail(s: Stage, distance: number, side: number, depth: number, width: number, size = 1) {
  const f = s.c.frame(distance)
  const n = lateral(f, side * (s.c.gate + 3.94 + depth * 0.5 * size))
  const r = depth * 0.5 * size
  const front = f.right.clone().multiplyScalar(side)
  s.ground(n, r + 1, size, front, 0.32)
  for (const end of [-1, 1]) {
    const p = n
      .clone()
      .addScaledVector(f.ahead, (end * width * size * 0.39) / RADIUS)
      .normalize()
    s.protect(p, r + 0.7)
    s.land.shade(p, r * 1.63)
  }
}
function tribune(s: Stage, flags: Flags, distance: number, side: number, size = 1) {
  atRail(s, distance, side, 8, 21, size)
  const { b, random } = s
  const colors = flags.colors,
    italian = s.c.index === 6
  const crowd = italian
    ? [red, red, red, red, ivory, gold, navy, '#ed592f']
    : [gold, red, '#ff7700', gold, red, navy, ivory, '#3888e8']
  b.box(iron, [0, -1.46, 0], [20.4, 6.18, 7.64])
  b.box(navy, [0, 1.17, 3.9], [20.75, 1.76, 0.48])
  for (let i = 0; i < 3; i++) b.box(colors[i], [(i - 1) * 6.86, 1.27, 4.16], [6.87, 0.91, 0.12])
  for (let row = 0; row < 5; row++) {
    const z = 3.07 - row * 1.42,
      y = 1.59 + row * 0.84
    b.box(silver, [0, y * 0.5, z], [20.4, y + 1, 1.48])
    for (let j = -9; j <= 9; j++) {
      if (Math.abs(j) === 4 || random() < 0.05) continue
      const x = j * 1.046 + random() * 0.1,
        shirt = s.pick(crowd)
      const face = s.pick(['#ffc894', '#ad5d3e', '#f6955b', '#ffb274'])
      b.cylinder(shirt, [x, y + 0.81, z], 0.424, 0.285, 0.76, undefined, 6)
      b.rock(face, [x, y + 1.31, z], [0.34, 0.374, 0.33], undefined, 1)
      b.cylinder(s.pick([shirt, shirt, red, bark]), [x, y + 1.52, z], 0.26, 0.415, 0.32, undefined, 7)
      if (random() < 0.25)
        for (const a of [-1, 1])
          b.box(face, [x + a * 0.421, y + 1.11, z], [0.16, 0.69, 0.22], [0, 0, -a * 0.46])
    }
  }
  for (const x of [-9.9, -5, 0, 5, 9.9]) {
    b.box(navy, [x, 4, -3.7], [0.29, 8.48, 0.3])
    b.rod(silver, [x, 6.1, -3.69], [x, 8.15, -0.74], 0.148)
  }
  b.box(navy, [0, 8.04, -2], [21.18, 0.418, 4.36], [-0.112, 0, 0])
  for (let i = 0; i < 15; i++)
    b.box(colors[Math.floor(i / 5)], [(i - 7) * 1.4, 8.385, -2], [1.377, 0.448, 4.52], [-0.112, 0, 0])
  for (const side of [-1, 1]) flags.put(side * 9.66, 8.1, -3, 5.57, -0.35)
}

// Old concrete banking. A separate, faded remnant of the oval has lighter
// expansion joints, exposed piers and trees reclaiming its two broken ends.
function banking(s: Stage) {
  const { b } = s
  const center = polar(44, 12),
    east = polar(134, 0),
    north = polar(44, 102)
  const point = (angle: number) =>
    center
      .clone()
      .multiplyScalar(RADIUS)
      .addScaledVector(east, 28 * Math.cos(angle))
      .addScaledVector(north, 17 * Math.sin(angle))
      .normalize()
  const count = 54
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count,
      angle = -0.74 + 4 * t
    const n = point(angle),
      p = point(angle - 2 / count),
      q = point(angle + 2 / count)
    const rise = smooth(0, 0.24, Math.min(t, 1 - t))
    const base = 1.4 + rise * 2.15
    const len = p.distanceTo(q) * (RADIUS + base)
    b.at(n.clone().multiplyScalar(RADIUS + base), n, q.sub(p))
    b.local([0, 0, 0], [0, 0, 0.28 + rise * 0.35], 1, () => {
      b.box(i % 5 ? '#b4ada1' : '#a09c93', [0, 0, 0], [7.46, 0.61, len * 1.42])
      if (i % 3) b.box('#f2dbb4', [0.2, 0.325, 0], [0.157, 0.07, len])
      b.box('#817e76', [3.53, 0.37, 0], [0.41, 0.69, len * 1.49])
      if (i > 4 && i < count - 6) {
        b.box('#e4e0cc', [3.57, 1.24, 0], [0.2, 0.25, len * 1.59])
        if (i % 2 === 1) b.box(iron, [3.57, 0.72, 0], [0.19, 1.23, 0.21])
      }
      if (i % 3 === 0) b.box(silver, [0, 0.291, 0], [7.31, 0.063, 0.122])
    })
    if (i % 2 === 0) {
      b.box('#bab2a1', [2.6, -2.27, 0], [0.77, 7.95, 0.95])
      b.rod('#918877', [-1.95, -1.67, 0], [2.62, -4.4, 0], 0.39)
      s.protect(n, 3.25)
      s.land.shade(n, 4.66)
    }
    if (rise < 0.34) {
      const width = i % 2 ? -2.82 : 2.85
      b.rock('#397e35', [width, width * 0.29 + 0.28, 0], [1.87, 1.41, 1.96], undefined, 0)
      if (i === 0 || i === count - 1) b.rock('#709831', [0, 0.24, 0], [3.47, 0.91, 1.56], [0, 0.07, 0.31], 0)
    }
  }
}

function cypress(s: Stage, ink: Ink) {
  const { b } = s
  b.cylinder(bark, [0, 1.3, 0], 0.18, 0.35, 3.9, undefined, 5)
  b.rock(ink, [0, 4.42, 0], [1.29, 4.28, 1.22], [0, 0.28, 0], 0, 0.54)
  b.rock(ink, [0, 7.35, 0], [0.86, 2.53, 0.82], undefined, 1, 0.36)
}

// A villa with an ochre facade, shutters, pilasters, a terracotta roof and
// a formal garden. Place the garden on the sphere separately from the villa.
function villa(s: Stage, flags: Flags, lon: number, lat: number, scale: number) {
  const { b } = s
  const stone = '#f5c485',
    tile = '#ea592d'
  s.site(lon, lat, 10.6 * scale, scale)
  b.box('#b27352', [0, -1.04, 0], [20.8, 4.03, 7.81])
  b.box(stone, [0, 3.45, 0], [20.13, 5.1, 7.32])
  for (const h of [1.11, 3.54, 5.95]) b.box(ivory, [0, h, 0], [20.72, 0.4, 7.82])
  b.shell(
    tile,
    [
      [6.12, 21, 8.4, 0, 0],
      [8, 16, 0.25, 0, 0],
    ],
    0.06,
  )
  for (let i = -4; i <= 4; i++) {
    const x = i * 2.12
    for (const y of [2.42, 4.71]) {
      for (const z of [-3.7, 3.7]) {
        b.box('#326887', [x, y, z], [0.94, 1.54, 0.19])
        for (const dx of [-0.62, 0.62]) b.box('#277563', [x + dx, y, z], [0.27, 1.59, 0.26])
      }
    }
  }
  for (const x of [-8.48, 8.48]) {
    b.box(stone, [x, 3.52, 0], [4.44, 7.68, 8.35])
    for (const z of [-4.18, 4.18]) {
      for (const h of [2.43, 5.44]) b.box(windowBlue, [x, h, z], [1.79, 1.84, 0.3])
      for (const dx of [-1.86, 1.86]) b.box(ivory, [x + dx, 3.72, z], [0.48, 7.32, 0.47])
    }
    b.box(ivory, [x, 7.36, 0], [4.99, 0.46, 8.89])
    b.shell(
      terracotta,
      [
        [7.5, 5.09, 8.94, x, 0],
        [9.73, 0.31, 4, x, 0],
      ],
      0.09,
    )
    b.box('#e99059', [x, 9, -2.31], [0.96, 3.69, 1.04])
    b.box(terracotta, [x, 10.84, -2.31], [1.37, 0.35, 1.33])
  }
  b.box(stone, [0, 4.82, 1.65], [6.81, 4.1, 5.44])
  b.box(wood, [0, 1.78, 4.27], [2.46, 4.36, 0.36])
  for (const x of [-3, -1.71, 1.71, 3]) b.cylinder(ivory, [x, 3.26, 4.68], 0.24, 0.31, 6.42)
  b.box(ivory, [0, 6.72, 4.62], [7.47, 0.5, 1.83])
  b.shell(
    terracotta,
    [
      [6.9, 7.7, 9.38, 0, 0.94],
      [9.38, 0.54, 6.47, 0, 0.94],
    ],
    0.02,
  )
  for (const side of [-1, 1]) {
    for (const z of [-2.27, 2.27]) {
      b.box('#9e361e', [side * 4.93, 7.23, z], [1.91, 0.28, 1.57], [z > 0 ? 0.41 : -0.41, 0, 0])
      b.box(windowBlue, [side * 4.93, 7.41, z], [1.56, 0.21, 1.21], [z > 0 ? 0.41 : -0.41, 0, 0])
    }
    b.box('#9f361e', [side * 8.48, 11.04, -2.31], [0.66, 0.18, 0.73])
  }
  flags.put(0, 9.15, 1.74, 7.64, 0.2)
  for (const x of [-1, 1])
    for (let j = 0; j < 3; j++) {
      s.site(lon + x * scale * 6.95, lat - scale * (6 + j * 3.1), 1.29 * scale, 0.76 * scale)
      cypress(s, '#189153')
    }
  s.site(lon, lat - scale * 10, 3.6 * scale, scale)
  b.cylinder(ivory, [0, 0.03, 0], 3.38, 3.49, 1.62, undefined, 22)
  b.cylinder('#29dce8', [0, 0.87, 0], 2.98, 3, 0.19, undefined, 22)
  b.cylinder(stone, [0, 1.63, 0], 0.42, 0.76, 1.74)
  b.cylinder(ivory, [0, 2.47, 0], 1.69, 0.53, 0.76)
  b.ball('#8dffff', [0, 2.88, 0], [1.47, 0.33, 1.47])
  for (let i = 0; i < 8; i++)
    b.local([0, 0, 0], [0, (i * Math.PI) / 4, 0], 1, () => {
      b.rod('#9beff9', [1.21, 2.89, 0], [2.18, 2.64, 0], 0.109)
      b.rod('#9beff9', [2.18, 2.64, 0], [2.63, 0.98, 0], 0.087)
      b.ball(ivory, [2.64, 0.99, 0], [0.31, 0.16, 0.33], undefined, 6)
    })
  b.ball('#e2ffff', [0, 3.37, 0], [0.29, 0.83, 0.29])
}

function timingTower(s: Stage, flags: Flags) {
  const { b } = s
  atRail(s, -1, 1, 9, 17)
  b.box(ivory, [0, 0.15, 0], [17.8, 3.7, 7.41])
  for (let i = -2; i <= 2; i++) {
    const x = i * 3.45
    b.box(navy, [x, 1.2, 3.73], [2.93, 2.82, 0.26])
    b.box([red, gold, windowBlue, italy[0], red][i + 2], [x, 2.58, 3.84], [3.04, 0.67, 0.44])
  }
  b.box(silver, [0, 2.53, 0], [18.35, 0.66, 8.27])
  b.box(windowBlue, [0, 4.18, 0], [17.94, 2.79, 7.69])
  for (let j = -4; j <= 4; j++) b.box(ivory, [j * 1.96, 4.22, 0], [0.22, 2.87, 7.82])
  b.box(red, [0, 5.78, 0], [18.64, 0.58, 8.29])
  b.cylinder(ivory, [0, 6.79, 0], 3.76, 2.67, 1.83)
  for (const y of [8.13, 10.21]) {
    b.cylinder(windowBlue, [0, y, 0], 3.91, 3.59, 1.94, undefined, 12)
    b.cylinder(ivory, [0, y + 0.95, 0], 4.17, 4.1, 0.46, undefined, 12)
    for (let i = 0; i < 12; i++)
      b.box(
        navy,
        [Math.cos((i * Math.PI) / 6) * 3.75, y, Math.sin((i * Math.PI) / 6) * 3.75],
        [0.31, 1.91, 0.31],
      )
  }
  b.cylinder(red, [0, 11.55, 0], 3.8, 4.18, 0.39, undefined, 12)
  b.ring(ivory, [0, 11.78, 0], 3.08, 0.143, [Math.PI * 0.5, 0, 0])
  for (const x of [-6.46, 6.46]) {
    b.box(iron, [x, 6.19, 0], [3.63, 0.45, 3.49])
    b.cylinder(navy, [x, 6.48, 0], 1.35, 1.43, 0.22)
    for (let i = 0; i < 3; i++) b.box(silver, [x, 6.64, 0], [2.26, 0.16, 0.25], [0, (i * Math.PI) / 3, 0])
  }
  flags.put(0, 11.56, 0, 7.89, -1.21)
}

// Steep slate roofs, timber gables, a flower balcony and a clock belfry.
function chalet(s: Stage, flags: Flags, roof: Ink, tower = false) {
  const { b } = s
  b.box('#858992', [0, -1.89, 0], [9.44, 6.75, 7.77])
  b.box('#ffecbd', [0, 3.46, 0], [9, 5.88, 7.52])
  b.box(ivory, [0, 5.63, 0], [6.08, 6.08, 7.39], [0, 0, Math.PI / 4])
  for (const h of [1.19, 4.22, 6.22]) b.box(bark, [0, h, 0], [9.27, 0.28, 7.83])
  for (const sign of [-1, 1]) {
    const x = sign * 2.57
    b.local([x, 7.87, 0], [0, 0, -sign * 0.789], 1, () => {
      b.box(roof, [0, 0, 0], [7.69, 0.57, 9.06])
      for (let k = -3; k <= 3; k++) b.box(roof, [0, 0.31, k * 1.39], [7.61, 0.16, 0.13])
      if (sign === -1) {
        b.box(ivory, [0, 0.32, 1.25], [2.56, 0.18, 2.12])
        b.box(windowBlue, [0, 0.44, 1.25], [2.13, 0.18, 1.75])
        b.box(wood, [0, 0.56, 1.25], [0.15, 0.1, 1.88])
      }
    })
    b.box(wood, [x, 7.6, 0.05], [7.42, 0.28, 9.14], [0, 0, -sign * 0.789])
    b.box(bark, [sign * 4.42, 3.42, 0], [0.28, 5.86, 7.85])
    b.box(bark, [sign * 1.31, 7.43, 0], [0.26, 2.88, 7.63], [0, 0, -sign * 0.75])
    if (sign > 0) b.box(bark, [0, 7.98, 0], [0.37, 4.26, 7.62])
    for (const h of [2.69, 5.18]) {
      b.box(windowBlue, [x, h, 0], [1.49, 1.51, 7.82])
      b.box(wood, [x, h, 0], [0.16, 1.65, 7.96])
      for (const dz of [-1.76, 1.76]) b.box(windowBlue, [sign * 4.5, h, dz], [0.28, 1.47, 1.73])
    }
    for (const dx of [-1.05, 1.05]) b.box('#219674', [x + dx, 2.66, 0], [0.48, 1.62, 7.86])
  }
  b.box(roof, [0, 10.53, 0], [0.69, 0.57, 9.33])
  b.box('#ba6d4e', [-2.21, 9.08, -2.23], [1.18, 4.65, 1.2])
  b.box(bark, [-2.21, 11.3, -2.23], [1.52, 0.48, 1.48])
  b.box(wood, [0, 2.21, 3.79], [1.59, 3.1, 0.27])
  b.box(wood, [0, 4.14, 4.28], [9.29, 0.36, 1.77])
  b.box(bark, [0, 5.14, 5.08], [9.46, 0.19, 0.29])
  for (let i = -7; i <= 7; i++) b.box(bark, [i * 0.61, 4.59, 5.03], [0.22, 1.16, 0.21])
  for (const k of [-1, 0, 1]) {
    b.box(wood, [k * 2.97, 4.63, 5.37], [2.47, 0.59, 0.62])
    for (let j = -2; j <= 2; j++)
      b.rock(j % 2 ? red : '#ffba16', [k * 2.97 + j * 0.47, 5.04, 5.42], [0.33, 0.29, 0.35], undefined, 1)
  }
  if (!tower) return
  b.local([4.27, 0, 1.97], [0, 0, 0], 1, () => {
    b.box('#878792', [0, -1.53, 0], [4.87, 6.34, 4.93])
    b.box(ivory, [0, 5.15, 0], [4.29, 10.35, 4.36])
    for (const h of [1.71, 7.72, 10.31]) b.box(wood, [0, h, 0], [4.68, 0.51, 4.71])
    for (let j = 0; j < 4; j++)
      b.local([0, 0, 0], [0, (j * Math.PI) / 2, 0], 1, () => {
        b.cylinder(navy, [0, 5.31, 2.23], 1.44, 1.44, 0.18, [Math.PI / 2, 0, 0], 16)
        b.cylinder(ivory, [0, 5.31, 2.35], 1.17, 1.17, 0.18, [Math.PI / 2, 0, 0], 16)
        b.rod(navy, [0, 5.31, 2.47], [0.13, 6.2, 2.47], 0.106)
        b.rod(navy, [0, 5.31, 2.47], [-0.71, 5.1, 2.47], 0.106)
        b.box(navy, [0, 9.08, 2.17], [1.67, 1.95, 0.23])
        b.box(wood, [0, 9.08, 2.34], [0.24, 1.95, 0.19])
      })
    b.cylinder(roof, [0, 13.16, 0], 0.22, 3.85, 5.44, [0, Math.PI / 4, 0], 4)
    b.ball(gold, [0, 15.97, 0], [0.61, 0.68, 0.61])
    flags.put(0, 16, 0, 5.38, -1.69)
  })
}

function campsite(s: Stage, lon: number, lat: number) {
  const { b } = s
  for (const [i, ink] of [gold, '#f85a22', '#14d2c3'].entries()) {
    s.site(lon + 6.43 * (i - 1), lat - Math.abs(i - 1) * 3.67, 3.39, 1, (i - 1) * 0.44)
    b.box('#80513e', [0, -1.12, 0], [5.8, 3.18, 5.57])
    b.shell(
      ink,
      [
        [0.45, 5.44, 5.19, 0, 0],
        [3.97, 0.092, 5.19, 0, 0],
      ],
      0.05,
    )
    b.shell(
      navy,
      [
        [0.48, 3.92, 0.17, 0, 2.62],
        [3.13, 0.09, 0.17, 0, 2.62],
      ],
      0.02,
    )
    b.box(ivory, [0, 3.97, 0], [0.24, 0.21, 5.75])
    for (const sign of [-1, 1])
      for (const z of [-1.89, 1.89])
        b.box(ivory, [sign * 1.39, 2.27, z], [0.18, 4.58, 0.26], [0, 0, sign * 0.646])
  }
  s.site(lon, lat - 5.84, 2.52)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    b.rock(iron, [Math.cos(a) * 1.38, 0.48, Math.sin(a) * 1.38], [0.65, 0.61, 0.68], undefined, 1)
  }
  for (const side of [-1, 1]) b.rod(wood, [-1, 0.63, -side], [1, 0.63, side], 0.31)
  s.spin([0, 0.82, 0], 'y', 1.74, (fire) => {
    fire.rock('#ff5817', [0, 0.67, 0], [0.95, 1.27, 0.95], undefined, 1)
    fire.rock('#ffdf35', [0.22, 1.2, 0.13], [0.61, 1.24, 0.61], [0, 0, 0.27], 1)
    for (const side of [-1, 1])
      fire.rock('#fff377', [0.41 * side, side * 0.26 + 2.59, 0.56], [0.14, 0.28, 0.14], undefined, 1)
  })
}

function woodland(s: Stage) {
  const { b, random } = s,
    spa = s.c.index === 9
  const bright = spa
    ? ['#489751', '#309758', '#176c57', '#269058']
    : ['#91cd2e', '#3bb643', '#6ab51c', '#c1d038']
  const dark = spa
    ? ['#0f675a', '#076451', '#388661', '#258871', '#24595a']
    : ['#217542', '#269448', '#37a438', '#529928']
  const site = () => polar(random() * 360, (Math.asin(random() * 2 - 1) * 180) / Math.PI)
  for (let i = 0; i < (spa ? 4550 : 2900); i++) {
    const n = site()
    const { distance, s: station } = s.c.closest(n)
    const gap = distance - s.c.gate
    if (gap < 2.31) continue
    const { shore, biome, rough } = s.land.sample(n, distance, station)
    if (shore < 1.73 || (rough > 0.79 && random() < 0.67)) continue
    const slim = spa || random() < 0.37
    const size = Math.min(0.57 + random() * 0.76, (gap - 1.62) / (slim ? 2.55 : 3.85))
    const r = (slim ? 1.44 : 2.46) * size
    if (size < 0.44 || !s.free(n, r)) continue
    s.ground(n, r, size, Y, -0.29)
    const ink = s.pick(biome > 0.52 ? bright : dark)
    if (spa) {
      b.cylinder(bark, [0, 1.16, 0], 0.19, 0.34, 3.84, undefined, 5)
      for (let tier = 0; tier < 3; tier++)
        b.cylinder(
          tier === 0 ? s.pick(dark) : ink,
          [0, 2.41 + tier * 2.14, 0],
          0.05,
          2.36 - tier * 0.49,
          4.35,
          [0, tier * 0.34, 0],
          7,
          0.45,
        )
    } else if (slim) cypress(s, s.pick(dark))
    else {
      b.cylinder(bark, [0, 1.74, 0], 0.24, 0.47, 5.28, undefined, 6)
      const pine = random() < 0.65
      b.rock(ink, [0, 4.51, 0], [2.91, pine ? 1.8 : 3.05, 2.82], [0.13, random() * 6, 0.07], 0, 0.4)
      b.rock(ink, [-1.74, 4.26, 0.27], [1.56, 1.42, 1.83], undefined, 1, 0.46)
      b.rock(ink, [1.23, pine ? 5.12 : 3.69, 1.62], [1.67, 1.44, 1.41], undefined, 1, 0.46)
    }
  }
  s.flush()
  for (let i = 0; i < 2440; i++) {
    const n = site()
    const { distance, s: station } = s.c.closest(n)
    const gap = distance - s.c.gate
    if (gap < 2.07 || !s.free(n, 0.37)) continue
    const { shore, height, rough } = s.land.sample(n, distance, station)
    if (shore < -0.67) continue
    const rock = shore < 2.34 || (spa && rough > 0.52) || i % 9 === 0
    const scale = Math.min(0.58 + random() * 0.83, (gap - 1.62) / (rock ? 3.15 : 1.32))
    if (scale < 0.41) continue
    b.at(n.clone().multiplyScalar(RADIUS + height - 0.17), n, Y, scale)
    if (rock) {
      const ink = s.pick(['#77828c', '#a69b91', '#8a95a4', '#626f79'])
      const size = spa ? 1.78 : 1.2
      s.land.shade(n, size * scale * 1.86)
      b.rock(ink, [0, 0, 0], [size, size * 0.77, size * 1.24], [random(), 0.61, 0.28], 0)
      b.rock(ink, [1.21, 0, 1.25], [0.92, 0.72, 1.21], [0.12, 0.34, 0.28], 1)
    } else {
      b.rock(s.pick(dark), [0, 0.44, 0], [1.18, 0.81, 0.84], [0.04, 0.12, 0], 1)
      const ink = s.pick(spa ? ['#ca81ff', '#f5aaff', gold, ivory] : [red, red, ivory, gold])
      for (let j = -1; j <= 1; j++)
        b.rock(ink, [j * 0.55, 0.99 + 0.25 * random(), random() * 0.49], [0.32, 0.3, 0.29], undefined, 1)
    }
  }
}

export function forestGP(s: Stage) {
  const flags = new Flags(s)
  if (s.c.index === 6) {
    timingTower(s, flags)
    tribune(s, flags, 19, -1)
    tribune(s, flags, -6, -1)
    tribune(s, flags, 359, -1, 0.94)
    tribune(s, flags, 256, -1, 0.86)
    tribune(s, flags, 488, -1, 0.86)
    villa(s, flags, -14, 8, 0.9)
    villa(s, flags, 112, 31, 0.93)
    banking(s)
  } else {
    tribune(s, flags, -4, -1)
    tribune(s, flags, 116, -1)
    tribune(s, flags, 614, -1, 0.93)
    tribune(s, flags, 435, -1, 0.85)
    atRail(s, 143, 1, 12, 12)
    chalet(s, flags, terracotta, true)
    s.site(-9, 16, 8.1, 0.93, -0.24)
    chalet(s, flags, '#d53234', true)
    for (const [lon, lat, yaw] of [
      [-27, 9, 0.21],
      [8, 21, -0.67],
      [66, 11, 0.46],
      [-82, 45, -0.29],
      [128, -11, 0.44],
      [37, -55, 0.14],
      [-34, -41, -0.83],
    ]) {
      s.site(lon, lat, 6.04, 0.85, yaw)
      chalet(s, flags, s.pick([navy, '#187d88', '#d2472a']))
    }
    campsite(s, 6, -34)
    campsite(s, 68, -21)
    campsite(s, -39, 54)
  }
  flags.finish()
  s.flush()
  woodland(s)
}
