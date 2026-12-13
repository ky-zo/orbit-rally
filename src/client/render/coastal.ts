import { MeshBasicMaterial, type Vector3 } from 'three'
import { polar, type Circuit } from '../../shared/circuit.ts'
import { sailboat, gold, red, ivory, navy, skyBlue, type Stage } from './set.ts'

import { Batch } from './kit.ts'
import { office, terrace, skyPark, flyer, lotus, supertree } from './coastal-city.ts'
import { casino, oval, swimClub, gumTree, roo, swan, tram, yacht } from './coastal-park.ts'

// Shorelines in the same east/north degree grid as the racing line.
// The game applies terrain noise and preserves an apron around the road.
export function coastalShore(c: Circuit, n: Vector3): number {
  const x = (Math.atan2(n.x, n.z) * 180) / Math.PI,
    y = (Math.asin(n.y) * 180) / Math.PI
  const basin = (cx: number, cy: number, rx: number, ry: number, tilt = 0) => {
    const dx = x - cx,
      dy = y - cy
    return (Math.hypot(dx / rx, (dy - dx * tilt) / ry) - 1) * Math.min(rx, ry)
  }
  const east = Math.abs(x)
  if (c.index === 5)
    return Math.min(
      68 - Math.abs(y),
      135 - east,
      54 - y + 0.1 * east,
      basin(-14, -42, 34, 19, -0.094),
      basin(-42, -37, 15, 22, 0.48),
      basin(75, -52, 42, 14, 0.08),
      basin(136, 7, 26, 28),
    )
  if (c.index === 7)
    return Math.min(
      65 - Math.abs(y),
      158 - east,
      basin(-89, 1, 32, 34, 0.15),
      basin(-60, -9, 35, 20, -0.41),
      basin(4, -26, 62, 13, -0.062),
      basin(78, -16, 44, 16, 0.139),
      basin(123, 44, 44, 18),
    )
  if (c.index === 8)
    return Math.min(
      66 - y,
      139 - east,
      y + 40 + Math.max(0, x * 0.362),
      basin(-55, -17, 35, 37, -0.31),
      basin(-36, -41, 58, 23),
      basin(32, -58, 43, 15, -0.43),
      basin(138, 11, 19, 29),
    )
  return 35
}
// The landmark anchors are geographic hints. Search outward by a few metres
// when an adjoining turn or a previously placed object needs more space.
class Waterfront {
  neon = new Batch()
  constructor(readonly stage: Stage) {}
  place(x: number, y: number, r: number, scale = 1, yaw = 0, waves = false, tries = 1) {
    const s = this.stage
    for (let i = 0; i < tries; i++) {
      const dy = 1.53 * Math.sqrt(i) * Math.sin(i * 2.4),
        dx = 1.53 * Math.sqrt(i) * Math.cos(i * 2.4)
      const lon = x + dx / Math.max(0.53, Math.cos((y * Math.PI) / 180)),
        lat = y + dy
      const n = polar(lon, lat)
      if (!s.free(n, r)) continue
      const nearest = s.c.closest(n)
      if (nearest.distance < s.c.gate + r + 0.88) continue
      const { shore } = s.land.sample(n, nearest.distance, nearest.s)
      if (waves ? shore > -0.68 * r : shore < 0.43 * r) continue
      s.ground(n, r, scale, polar(lon, lat + 90).applyAxisAngle(n, yaw), waves ? 0.046 : 0)
      this.neon.root.copy(s.b.root)
      return true
    }
    return false
  }
}
function bay(w: Waterfront) {
  const s = w.stage,
    b = s.b
  if (w.place(32, -43, 11.96, 0.994, -2.438, false, 82)) skyPark(b, w.neon)
  if (w.place(65, -7, 9.24, 0.944, -1.597, false, 45)) flyer(s, w.neon)
  if (w.place(27, -3, 6.61, 1.068, 0, false, 14)) lotus(b, w.neon)
  for (const [x, y, k] of [
    [51, -42, 0.858],
    [59, -45, 0.633],
    [58, -36, 0.552],
    [49, -35, 0.462],
  ]) {
    if (w.place(x, y, k * 5.61, k, 0, false, 17)) supertree(b, w.neon)
  }
  for (const [x, y, k] of [
    [-8, -41, 1.08],
    [-33, -27, 0.758],
    [-27, -50, 0.849],
    [7, -38, 0.701],
    [-47, -39, 0.778],
    [83, -54, 0.894],
  ]) {
    if (w.place(x, y, k * 5.95, k, 1.18, true, 10)) yacht(b, s.pick([red, ivory, skyBlue]))
  }
  for (const [cx, cy, rows, cols, top] of [
    [10, 39, 3, 7, 22],
    [-82, 1, 3, 4, 19],
    [-13, 1, 2, 4, 7],
    [-63, 44, 2, 8, 16],
    [48, 27, 2, 4, 15],
    [-105, -16, 3, 3, 14],
    [123, 18, 4, 3, 13],
    [-67, -22, 3, 3, 12],
  ]) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = cx + (i - (cols - 1) * 0.5) * 10.04,
          y = cy + (j - (rows - 1) * 0.5) * 8.56
        const scale = 0.794 + s.random() * 0.193
        if (w.place(x, y, 4.18 * scale, scale, -0.13, false, 3))
          office(s, w.neon, top * (0.39 + 0.76 * s.random()))
      }
  }
}
function park(w: Waterfront) {
  const s = w.stage,
    b = s.b
  if (w.place(12, 12, 7.2, 0.953, 0.078, false, 34)) tram(b)
  if (w.place(-21, 24, 5.4, 1.29, 2.13, false, 37)) roo(b)
  if (w.place(-4, 16, 11.381, 0.968, -0.193, false, 42)) oval(b)
  if (w.place(4, 39, 5.77, 1.13, 0.04, false, 12)) office(s, w.neon, 21, true)
  for (let i = 0; i < 38; i++) {
    const x = s.random() * 87 - 38,
      y = 25 + s.random() * 26
    const scale = 0.756 + 0.243 * s.random()
    if (w.place(x, y, scale * 4.19, scale, 0.088, false, 2)) office(s, w.neon, 9 + 12 * s.random())
  }
  for (const [x, y] of [
    [-7, -27],
    [6, -20],
    [24, -31],
    [52, -18],
    [-61, -5],
    [-86, 14],
    [-84, -14],
    [97, -15],
  ]) {
    if (w.place(x, y, 4.14, 1.24, 0.901 + s.random(), true, 15))
      sailboat(s, s.pick([red, skyBlue, gold, '#0fab57']))
  }
  for (const [x, y] of [
    [-20, -22],
    [-14, -19],
    [-10, -17],
    [37, -24],
    [41, -25],
    [58, -11],
    [-80, 0],
    [-84, 5],
  ]) {
    if (w.place(x, y, 2.263, 1.067, 1.398, true, 8)) swan(b)
  }
  for (let i = 0; i < 232; i++) {
    const x = s.random() * 239 - 120,
      y = s.random() * 102 - 51
    const size = 0.585 + s.random() * 0.492
    if (w.place(x, y, 3.38 * size, size, s.random() * 4)) gumTree(s)
  }
}
function riviera(w: Waterfront) {
  const s = w.stage,
    b = s.b
  if (w.place(37, 9, 9.24, 0.978, -1.131, false, 65)) casino(b)
  if (w.place(-10, 1, 6.821, 0.921, -0.809, false, 19)) swimClub(b)
  // A curved finger pier follows the planet. Boats berth bow-out on
  // either side, leaving a wider lane for the motoryachts out at sea.
  for (let i = 0; i < 21; i++) {
    const lon = -77.5 + i * 2
    const n = polar(lon, -7.9)
    if (s.c.closest(n).distance < s.c.gate + 1.67) continue
    s.ground(n, 0.872, 1, polar(lon, 82.1), 0.046)
    b.box('#b07041', [0, 0.128, 0], [2.043, 0.546, 1.807])
    for (let j = -1; j < 2; j++) b.box('#efba81', [j * 0.655, 0.447, 0], [0.622, 0.16, 1.816])
    if (i % 3 === 0)
      for (const z of [-0.804, 0.804]) {
        b.cylinder(navy, [0, 0.274, z], 0.207, 0.242, 1.65, undefined, 7)
        b.cylinder(ivory, [0, 1.078, z], 0.228, 0.228, 0.271, undefined, 7)
      }
  }
  for (const x of [-66, -58, -50, -42])
    for (const sign of [-1, 1]) {
      const k = x === -50 ? 0.97 : 0.863
      if (w.place(x, -7.9 + sign * 6.79, k * 4.03, k, sign === 1 ? 0 : Math.PI, true))
        yacht(b, s.pick([ivory, skyBlue, red]))
    }
  for (const [x, y, scale, yaw] of [
    [-55, -25, 1.146, -0.9],
    [-73, -11, 0.906, 0.59],
    [-77, -23, 1.22, 0.53],
    [-22, -33, 0.897, -0.356],
    [-40, -38, 0.975, -0.485],
    [-65, -42, 0.894, 0.47],
    [-84, -55, 1.113, -0.24],
    [0, -48, 1.23, 1.12],
    [31, -56, 1.16, 1.253],
    [94, -61, 0.92, 1.24],
  ])
    if (w.place(x, y, 5.778 * scale, scale, yaw, true, 9)) yacht(b, s.pick([ivory, skyBlue, red]))
  for (const [cx, cy, cols, rows, yaw] of [
    [5, 35, 8, 4, -0.21],
    [-32, 53, 8, 3, 0.46],
    [45, 38, 7, 4, 0.18],
    [-105, 26, 4, 6, 0.97],
    [86, 39, 6, 3, 0.21],
    [-89, -11, 3, 5, 1.14],
    [58, -20, 5, 3, 0.741],
    [-8, 0, 4, 4, -0.796],
    [-57, 19, 3, 2, 0.631],
  ]) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = cx + (i - (cols - 1) * 0.5) * 10.096,
          y = cy + (j - (rows - 1) * 0.5) * 7.97
        const size = 0.717 + s.random() * 0.257
        if (w.place(x, y, 4.237 * size, size, yaw, false, 3))
          terrace(s, 2 + Math.floor(s.random() * 4), s.pick(['#da5640', '#ef6333', '#be4632', '#e49259']))
      }
  }
}
export function coastalScenery(stage: Stage) {
  const w = new Waterfront(stage)
  if (stage.c.index === 5) bay(w)
  if (stage.c.index === 7) park(w)
  if (stage.c.index === 8) riviera(w)
  if (w.neon.indices.length) stage.root.add(w.neon.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
}
