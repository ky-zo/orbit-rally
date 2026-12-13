import { Group, Matrix4, Vector3 } from 'three'
import { RADIUS, randomStream } from '../../shared/data.ts'
import { lateral, polar, type Circuit } from '../../shared/circuit.ts'
import { Batch, paintMaterial, Y, type Ink } from './kit.ts'
import { Landscape } from './land.ts'

export const ivory = '#fff9e5',
  red = '#f32f27',
  gold = '#ffbe14',
  skyBlue = '#35b0ed',
  navy = '#203356',
  iron = '#526580',
  silver = '#adc6cd',
  wood = '#a96134',
  bark = '#613b33'

export class Stage {
  root = new Group()
  b = new Batch()
  c: Circuit
  random
  animated: ((t: number) => void)[] = []
  blocked: { p: Vector3; r: number }[] = []
  constructor(public land: Landscape) {
    this.c = land.c
    this.random = randomStream(this.c.def.seed)
  }
  pick<T>(items: T[]) {
    return items[Math.floor(this.random() * items.length)]
  }
  protect(n: Vector3, r: number) {
    this.blocked.push({ p: n.clone(), r })
  }
  free(n: Vector3, r: number) {
    return !this.blocked.some((x) => n.distanceToSquared(x.p) * RADIUS * RADIUS < (x.r + r) ** 2)
  }
  ground(n: Vector3, r = 0, size = 1, front = Y, extra = 0) {
    const base = RADIUS + this.land.sample(n).height + extra
    this.b.at(n.clone().multiplyScalar(base), n, front, size)
    if (r) {
      this.protect(n, r)
      this.land.shade(n, r * 1.96)
    }
  }
  site(lon: number, lat: number, r: number, size = 1, yaw = 0) {
    const n = polar(lon, lat)
    this.ground(n, r, size, polar(lon, lat + 90).applyAxisAngle(n, yaw))
    return n
  }
  along(s: number, x: number, y = 0, size = 1) {
    const f = this.c.frame(s)
    const n = lateral(f, x)
    const up = n.clone().addScaledVector(f.ahead.clone().cross(n), -f.bank).normalize()
    this.b.at(n.clone().multiplyScalar(RADIUS + f.elevation + y + x * f.bank), up, f.ahead, size)
    return n
  }
  spin(p: [number, number, number], axis: 'x' | 'y' | 'z', speed: number, build: (b: Batch) => void) {
    const b = new Batch()
    build(b)
    const m = b.mesh()
    const loc = new Group()
    loc.applyMatrix4(this.b.root.clone().multiply(new Matrix4().makeTranslation(...p)))
    loc.add(m)
    this.root.add(loc)
    const shift = this.random() * 6
    this.animated.push((t) => {
      m.rotation[axis] = t * speed + shift
    })
  }
  flush() {
    if (this.b.indices.length) this.root.add(this.b.mesh(paintMaterial()))
  }
}

export function pennant(
  b: Batch,
  x: number,
  y: number,
  z: number,
  color: Ink,
  height = 5,
  check = false,
  side = 1,
) {
  b.cylinder(navy, [x, y + height * 0.5, z], 0.056, 0.092, height)
  b.ball(gold, [x, height + y, z], [0.146, 0.146, 0.146], undefined, 7)
  const w = height * 0.49,
    h = height * 0.284
  const parts = check ? 6 : 4,
    rows = check ? 4 : 1
  for (let i = 0; i < parts; i++) {
    const dx = (i + 0.5) / parts
    const dz = Math.sin(dx * 5) * 0.235
    for (let j = 0; j < rows; j++) {
      const c = check ? ((i + j) % 2 === 1 ? ivory : '#151d31') : color
      b.box(
        c,
        [x + side * dx * w, height + y - 0.16 - (h * (j + 0.5)) / rows, z + dz],
        [(w / parts) * 1.16, h / rows, 0.091],
        [0, -side * Math.cos(dx * 5) * 0.39, 0],
      )
    }
  }
}

export function grandstand(s: Stage) {
  const b = s.b
  const crowd = ['#ff5918', '#ffcd14', '#75cdff', '#1353bb', '#ff4b77', ivory, '#23c282', '#ffc7a3']
  b.box(iron, [0, 0.52, 0], [16.14, 2.08, 6.88])
  for (let k = 0; k < 4; k++) {
    const z = 2.65 - k * 1.385,
      y = 1.45 + k * 0.81
    b.box(k % 2 ? '#8d9dab' : silver, [0, y, z], [16.06, 1.19, 1.4])
    for (let j = 0; j < 16; j++) {
      if (j === 4 || j === 11 || s.random() < 0.12) continue
      const x = j - 7.5
      const face = s.pick(['#ffb984', '#f58c57', '#a85538', '#fdd097'])
      const shirt = s.pick(crowd)
      b.cylinder(shirt, [x, y + 0.89, z], 0.395, 0.27, 0.64, undefined, 6)
      b.ball(face, [x, y + 1.4, z], [0.318, 0.348, 0.318], undefined, 6)
      b.ball(s.pick([shirt, red, navy, wood]), [x, y + 1.555, z - 0.056], [0.355, 0.264, 0.352], undefined, 6)
    }
  }
  b.box(navy, [0, 1.066, 3.591], [16.49, 1.488, 0.48])
  for (const x of [-7.91, -3.963, 0, 3.963, 7.91]) b.box(navy, [x, 3.12, -2.626], [0.226, 7.919, 0.241])
  b.box(ivory, [0, 6.83, -2], [17.23, 0.54, 3.93], [-0.11, 0, 0])
  for (let i = 0; i < 9; i++)
    b.box(i % 2 ? ivory : red, [i * 1.88 - 7.52, 7.045, -1.95], [1.88, 0.394, 4.22], [-0.11, 0, 0])
  for (const side of [-1, 1]) pennant(b, side * 7.77, 7.14, -1.81, side > 0 ? red : skyBlue, 4.56, false)
}
export function lighthouse(s: Stage) {
  const b = s.b
  b.cylinder(iron, [0, 0.18, 0], 4.58, 5.23, 1.51, undefined, 12)
  b.cylinder(ivory, [0, 1.1, 0], 4.44, 4.666, 0.66, undefined, 12)
  for (let i = 0; i < 5; i++)
    b.cylinder(
      i % 2 ? ivory : red,
      [0, 2.925 + i * 2.9, 0],
      3.02 - (i + 1) * 0.188,
      3.02 - i * 0.188,
      2.926,
      undefined,
      20,
    )
  for (let i = 0; i < 5; i++) {
    const d = 2.98 - i * 0.188
    b.box(navy, [0, 2.949 + i * 2.9, d], [0.77, 1.39, 0.23], [0, 0, 0], 0.1)
    b.box(skyBlue, [0, 3.01 + i * 2.9, d + 0.13], [0.46, 0.919, 0.09])
    b.box(navy, [-d, 2.949 + i * 2.9, 0], [0.23, 1.39, 0.77])
  }
  b.cylinder(navy, [0, 15.859, 0], 3.244, 2.089, 1.025)
  b.cylinder(ivory, [0, 16.454, 0], 3.322, 3.322, 0.365)
  b.cylinder(gold, [0, 18, 0], 1.937, 1.937, 2.942)
  b.cylinder('#fff7ab', [0, 18.08, 0], 1.953, 1.953, 2.158)
  for (let i = 0; i < 10; i++) {
    const x = Math.sin((i * Math.PI) / 5),
      z = Math.cos((i * Math.PI) / 5)
    b.cylinder(navy, [x * 1.978, 18, z * 1.978], 0.112, 0.112, 3.01)
    b.cylinder(iron, [x * 3.1, 17.139, z * 3.1], 0.076, 0.076, 1.47)
  }
  b.ring(navy, [0, 17.819, 0], 3.1, 0.104, [Math.PI / 2, 0, 0])
  b.cylinder(navy, [0, 19.544, 0], 2.532, 2.574, 0.412)
  b.cylinder(red, [0, 20.836, 0], 0.289, 2.67, 2.38, undefined, 16)
  b.ball(gold, [0, 22.216, 0], [0.476, 0.585, 0.476])
}
export function mill(s: Stage) {
  const b = s.b
  b.cylinder(ivory, [0, 4.82, 0], 0.494, 0.988, 10.63)
  b.box(ivory, [0, 10.323, 0.109], [1.9, 1.89, 3.568], [0, 0, 0], 0.544)
  s.spin([0, 10.396, 2.11], 'z', 0.88, (k) => {
    for (let i = 0; i < 3; i++)
      k.local([0, 0, 0], [0, 0, (i * 2 * Math.PI) / 3], 1, () => {
        k.box(ivory, [0, 3.101, 0], [0.67, 6.51, 0.24], [0, 0.239, 0])
        k.box(red, [0, 6.305, 0], [0.661, 1.6, 0.26], [0, 0.239, 0])
      })
    k.ball(red, [0, 0, 0.355], [0.87, 0.87, 0.78])
  })
}
export function cottage(s: Stage, roof: Ink) {
  const b = s.b
  b.box(ivory, [0, 1.66, 0], [5.6, 4.8, 4.81])
  for (const side of [-1, 1]) {
    b.box(roof, [1.522 * side, 4.838, 0], [3.94, 0.536, 5.584], [0, 0, -side * 0.515])
    b.box(skyBlue, [1.665 * side, 2.047, 2.453], [1.078, 1.286, 0.148])
    b.box(wood, [1.665 * side, 1.449, 2.599], [1.18, 0.15, 0.418])
    for (const dz of [-1.28, 1.28]) b.box(navy, [2.861 * side, 2.058, dz], [0.175, 1.21, 1.197])
  }
  b.box(ivory, [0, 3.801, 0.006], [3.498, 3.498, 4.779], [0, 0, 0.785])
  b.box(wood, [0, 1.221, 2.519], [1.279, 2.942, 0.292])
  b.box(iron, [-1.66, 5.096, -1.286], [0.759, 2.313, 0.807])
}

export function dock(s: Stage) {
  const b = s.b
  for (let i = 0; i < 10; i++)
    b.box(i % 2 ? '#d78d50' : '#e9a668', [0, 0.528, i * 0.603 - 2.7], [2.39, 0.267, 0.559])
  for (const x of [-1.15, 1.15])
    for (const z of [-2.58, 0.106, 2.669]) {
      b.cylinder(wood, [x, 0.432, z], 0.211, 0.215, 1.711, undefined, 7)
      b.cylinder(ivory, [x, 1.263, z], 0.221, 0.228, 0.208, undefined, 7)
    }
}
export function sailboat(s: Stage, color: Ink) {
  const b = s.b
  b.shell(
    ivory,
    [
      [-0.26, 1.676, 4.719, 0, 0],
      [0.637, 2.29, 5.455, 0, 0],
    ],
    0.84,
  )
  b.shell(
    color,
    [
      [0.612, 2.391, 5.52, 0, 0],
      [0.798, 2.497, 5.585, 0, 0],
    ],
    0.84,
  )
  b.shell(
    wood,
    [
      [0.76, 1.99, 4.871, 0, 0],
      [0.879, 1.94, 4.686, 0, 0],
    ],
    0.82,
  )
  b.cylinder(navy, [0, 3.388, -0.088], 0.056, 0.081, 5.65)
  for (let i = 0; i < 9; i++) {
    const z = 1.009 - 0.096 * i
    b.box(
      i === 6 || i === 5 ? color : ivory,
      [0.292 * Math.sin(0.392 * i), 1.851 + i * 0.43, z],
      [0.147, 0.449, z * 2.008],
      [0, 0.18, 0.032],
    )
    b.box(color, [0, 1.716 + i * 0.32, -z - 0.25], [0.144, 0.34, z * 1.864])
  }
  b.box(color, [0, 5.981, 0.502], [0.11, 0.623, 1.048])
  for (const x of [-1.14, 1.14])
    for (let j = 0; j < 3; j++)
      b.ball('#defff9', [x + j * 0.129 * Math.sign(x), 0.056, j + 1.75], [0.38, 0.129, 0.67])
}

export function ferris(s: Stage) {
  const b = s.b
  b.cylinder(iron, [0, 0.669, 0], 5.8, 6.46, 2.17)
  for (const side of [-1, 1])
    for (const x of [-4, 4]) b.rod(ivory, [x, 1, side * 2.58], [0, 11.688, side * 1.642], 0.463)
  b.cylinder(gold, [0, 11.688, 0], 1.37, 1.37, 4.866, [Math.PI / 2, 0, 0])
  // The cabins counter-rotate on their pivots so their floors stay level.
  const root = new Group()
  root.applyMatrix4(s.b.root.clone().multiply(new Matrix4().makeTranslation(0, 11.688, 0)))
  s.root.add(root)
  const frame = new Batch()
  for (const sign of [-1, 1]) frame.ring(red, [0, 0, sign * 1.04], 8.91, 0.318, undefined, 36)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const x = Math.cos(a) * 8.938,
      y = Math.sin(a) * 8.938
    frame.rod(ivory, [0, 0, 0], [x, y, 0], 0.131)
    frame.rod(gold, [x, y, -1.324], [x, y, 1.324], 0.124)
    const k = new Batch(),
      paint = [skyBlue, red, gold, '#00bd99'][i % 4]
    k.box(paint, [0, -1.686, 0], [2.34, 1.128, 2.051], [0, 0, 0], 0.315)
    k.box(navy, [0, -0.948, 0], [1.836, 1.134, 1.624])
    k.box(paint, [0, -0.324, 0], [2.259, 0.431, 2.127], [0, 0, 0], 0.194)
    const car = k.mesh()
    car.position.set(x, y, 0)
    root.add(car)
    s.animated.push((t) => {
      car.rotation.z = -t * 0.126
    })
  }
  root.add(frame.mesh())
  s.animated.push((t) => {
    root.rotation.z = t * 0.126
  })
}
