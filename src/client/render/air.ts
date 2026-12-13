import { spacecraft, gasGiant, blimp, butterfly, shootingStar } from './sky-vehicles.ts'
import { Color, Group, MeshBasicMaterial, type PerspectiveCamera } from 'three'
import { Batch, TAU, V, type Ink } from './kit.ts'
import { ivory, navy, gold, wood, silver, iron } from './set.ts'

export function aeroplane(withBanner = true) {
  const body = new Batch()
  const plane = new Group()
  const scarlet = '#ff3225'
  // Stubby wooden biplane with a yellow cowl and striped tail.
  body.ball(scarlet, [-0.468, 0, 0], [4.54, 1.358, 1.235], undefined, 20)
  body.cylinder(scarlet, [3.527, 0.205, 0], 0.382, 1.077, 5.84, [0, 0, -Math.PI * 0.5], 14)
  body.ball(scarlet, [6.361, 0.963, 0], [0.824, 1.427, 0.252], [0, 0, 0.266])
  body.ball(ivory, [6.522, 1.326, 0], [0.794, 0.372, 0.259], [0, 0, 0.266])
  body.ball(scarlet, [6.143, 0.326, 0], [1.14, 0.138, 2.479])
  body.cylinder(gold, [-4.046, 0, 0], 1.14, 1.183, 1.159, [0, 0, Math.PI * 0.5], 16)
  body.cylinder(iron, [-4.792, 0, 0], 0.658, 1.084, 0.394, [0, 0, Math.PI * 0.5], 14)
  body.ball(navy, [0.654, 1.202, 0], [1.285, 0.237, 0.817])
  body.ball('#ffb670', [0.636, 1.806, 0.034], [0.647, 0.717, 0.66])
  body.ball(navy, [0.768, 2.091, 0], [0.743, 0.519, 0.742])
  body.ball('#b8f6ff', [-0.696, 1.481, 0], [0.426, 0.696, 0.852])
  for (const z of [-1, 1]) {
    body.rod(iron, [-2.143, -0.634, z * 0.744], [-2.58, -1.8, z * 1.406], 0.127)
    body.cylinder(navy, [-2.59, -1.936, z * 1.398], 0.621, 0.621, 0.456, [Math.PI * 0.5, 0, 0], 14)
    body.cylinder(silver, [-2.589, -1.936, z * 1.4], 0.273, 0.273, 0.477, [Math.PI * 0.5, 0, 0], 12)
    for (const x of [-2.74, -1.63]) body.rod(navy, [x, -0.37, z * 5.48], [x - 0.145, 2.31, z * 5.57], 0.109)
    body.cylinder(ivory, [0.12, 0.051, z * 1.206], 0.588, 0.59, 0.22, [Math.PI * 0.5, 0, 0], 16)
    body.cylinder(gold, [0.12, 0.051, z * 1.32], 0.254, 0.254, 0.025, [Math.PI * 0.5, 0, 0], 10)
  }
  for (const y of [-0.477, 2.22]) {
    body.box(scarlet, [-2.098, y, 0], [2.683, 0.337, 14.42], [0, 0, -0.05], 0.161)
    for (const z of [-1, 1]) {
      body.box(ivory, [-2.098, y, z * 5.763], [2.691, 0.361, 1.105], [0, 0, -0.05], 0.163)
      body.ball(scarlet, [-2.101, y, z * 7.11], [1.302, 0.168, 0.806])
    }
  }
  body.rod(wood, [6.79, 0.42, 0], [9.39, 1.934, 0], 0.053)
  body.rod(wood, [6.79, 0.42, 0], [9.39, -1.69, 0], 0.053)
  if (withBanner)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 12; i++) {
        const x = 9.735 + i * 0.911
        body.box(
          (j + i) % 2 ? navy : ivory,
          [x, (j - 1.5) * 0.914 - 0.39 * Math.sin(i * 0.545), 0.081 * i],
          [0.942, 0.991, 0.112],
          [0, -0.084, -0.223 * Math.cos(i * 0.545)],
        )
      }
  const props = new Batch()
  props.ball(navy, [0, 0, 0], [0.19, 3.19, 0.313])
  props.ball(gold, [-0.345, 0, 0], [0.713, 0.546, 0.546])
  const rotor = props.mesh(undefined, false)
  rotor.position.x = -5.083
  plane.add(body.mesh(undefined, false), rotor)
  return { plane, rotor }
}
function balloon(paint: Ink, stripe: Ink) {
  const b = new Batch()
  const sections = 12
  const rings = [
    [-2.41, 0.705],
    [-1.638, 1.287],
    [-0.441, 2.274],
    [0.668, 2.851],
    [1.695, 3.014],
    [2.622, 2.813],
    [3.385, 2.279],
    [4.051, 1.408],
    [4.311, 0],
  ]
  for (let j = 0; j < sections; j++) {
    const angle = (j * TAU) / sections
    const ink = new Color(j % 2 ? stripe : paint)
    for (let i = 1; i < rings.length; i++) {
      for (let k = 0; k < 4; k++) {
        const first = b.vertices.length / 3
        for (const [row, col] of [
          [i - 1, k],
          [i, k],
          [i, k + 1],
          [i - 1, k + 1],
        ]) {
          const [y, r] = rings[row],
            th = angle + (col * TAU) / 4 / sections
          const length = r * (1 + Math.sin((Math.PI * col) / 4) * 0.046)
          const n = V(Math.sin(th), 0, Math.cos(th))
          b.vertices.push(n.x * length, y, n.z * length)
          const next = rings[Math.min(row + 1, rings.length - 1)],
            prev = rings[Math.max(0, row - 1)]
          const normal = V(n.x, -(next[1] - prev[1]) / (next[0] - prev[0]), n.z).normalize()
          b.normals.push(normal.x, normal.y, normal.z)
          const a = 0.709 + row * 0.032 + 0.13 * Math.sin((Math.PI * col) / 4)
          b.colors.push(ink.r * a, ink.g * a, ink.b * a)
        }
        b.indices.push(first, first + 3, first + 1, first + 1, first + 3, first + 2)
      }
    }
  }
  b.cylinder(paint, [0, -2.38, 0], 0.78, 0.636, 0.426)
  b.cylinder(wood, [0, -4.481, 0], 0.698, 0.524, 1.078, undefined, 8)
  b.cylinder('#f4aa55', [0, -4.026, 0], 0.747, 0.737, 0.229, undefined, 8)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) b.rod(navy, [x * 0.432, -4.14, z * 0.426], [x * 0.592, -2.325, z * 0.54], 0.027)
  return b.mesh(undefined, false)
}

function sparkle() {
  const b = new Batch()
  for (const theta of [0, Math.PI / 2, Math.PI, Math.PI * 1.5])
    b.cylinder(
      '#ffffff',
      [-0.429 * Math.sin(theta), 0.429 * Math.cos(theta), 0],
      0,
      0.219,
      0.882,
      [0, 0, theta],
      4,
    )
  const m = b.mesh(new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }), false)
  return m
}

export class AirShow {
  group = new Group()
  private plane = aeroplane()
  private balloonA = balloon('#ff4c27', '#fff1bc')
  private balloonB = balloon('#ffbd16', '#fff8d7')
  private lights = Array.from({ length: 14 }, sparkle)
  private flock = new Group()
  private satellite = spacecraft()
  private planet = gasGiant()
  private meteor = shootingStar()
  private ship = blimp()
  private monarch = butterfly('#ff732c', '#ffbc1d')
  private moth = butterfly('#ad57ff', '#ff67be')
  constructor() {
    for (const [x, y, z] of [
      [0, 0, 0.85],
      [3, 1.39, 0.603],
      [1.54, -1.773, 0.694],
      [5.698, 0.253, 0.435],
      [4.381, -2.016, 0.491],
    ]) {
      const b = new Batch()
      for (const side of [-1, 1]) {
        b.ball('#39799b', [side * 0.653, 0.396, 0], [0.829, 0.117, 0.16], [0, 0, side * 0.545], 8)
        b.ball('#39799b', [side * 1.595, 0.697, 0], [0.577, 0.101, 0.135], [0, 0, -side * 0.178], 7)
      }
      const bird = b.mesh(new MeshBasicMaterial({ color: '#387496' }), false)
      bird.position.set(x, y, 0)
      bird.scale.setScalar(z)
      this.flock.add(bird)
    }
    this.group.add(this.satellite, this.planet, this.meteor, this.ship, this.monarch.group, this.moth.group)
    this.group.add(this.plane.plane, this.balloonA, this.balloonB, ...this.lights, this.flock)
  }
  update(camera: PerspectiveCamera, t: number, track: number, menu: boolean) {
    const h = 2 * Math.tan((camera.fov * Math.PI) / 360) * (camera.position.z + 116)
    const aspect = camera.aspect,
      w = aspect * h,
      unit = Math.min(h, w) / 140
    this.group.position.z = -116
    const { plane, rotor } = this.plane
    plane.visible = menu && (track === 0 || track === 3 || track === 6 || track === 7) && aspect > 0.35
    this.balloonA.visible = track !== 4 && track !== 2 && track !== 5 && track !== 8
    this.balloonB.visible = track !== 4 && track !== 2 && track !== 5 && track !== 8
    this.flock.visible = menu && track !== 4 && track !== 5
    const portrait = aspect < 0.65
    const tablet = aspect < 1.37 && !portrait
    this.satellite.visible = track === 4 && menu
    this.planet.visible = track === 4
    this.meteor.visible = track === 4
    this.ship.visible = track === 1 && menu
    this.monarch.group.visible = this.moth.group.visible = track === 2 && menu
    const size = unit * (portrait ? 0.574 : tablet ? 0.722 : 1)
    const right = w * (portrait ? 0.287 : tablet ? 0.364 : 0.327)
    const high = h * (portrait ? 0.304 : tablet ? 0.255 : 0.221)
    if (track === 4) {
      this.satellite.position.set(
        right + Math.sin(t * 0.244) * w * 0.024,
        high + Math.sin(t * 0.628) * h * 0.021,
        0,
      )
      this.satellite.scale.setScalar(size)
      this.satellite.rotation.set(0.168 * Math.sin(t * 0.365), 0.229, 0.432 + 0.111 * Math.sin(t * 0.391))
      this.planet.scale.setScalar(size * 1.062)
      this.planet.position.set(-0.377 * w, 0.053 * h + 0.017 * h * Math.cos(0.187 * t), 0)
      this.planet.rotation.set(0.431, 0.089 * t, -0.329)
      const travel = (t % 9.151) / 1.327
      this.meteor.visible = travel < 1
      this.meteor.position.set(w * (0.53 - 1.21 * travel), h * (0.545 - 0.795 * travel), -19)
      this.meteor.scale.setScalar(size * 0.838)
      this.meteor.rotation.z = Math.atan(0.657 / aspect)
    }
    if (track === 1) {
      this.ship.scale.setScalar(size * 1.455)
      this.ship.position.set(right + Math.sin(0.095 * t) * w * 0.027, high + h * 0.012 * Math.sin(t * 0.492), 0)
      this.ship.rotation.set(0.134, -0.256, -0.126 + Math.sin(0.328 * t) * 0.072)
    }
    if (track === 2) {
      this.monarch.group.scale.setScalar(size * 1.868)
      this.monarch.group.position.set(
        -0.378 * w + w * 0.017 * Math.sin(1.068 * t),
        high * 0.461 - Math.sin(t * 1.132) * h * 0.039,
        0,
      )
      this.monarch.group.rotation.z = -0.436 + 0.24 * Math.sin(0.867 * t)
      this.moth.group.scale.setScalar(size * 1.427)
      this.moth.group.position.set(
        right + Math.sin(0.581 * t) * w * 0.022,
        high * 0.68 + h * 0.047 * Math.sin(t * 0.974),
        0,
      )
      this.moth.group.rotation.z = 0.251 + 0.664 * Math.cos(0.621 * t)
      this.monarch.flap(t)
      this.moth.flap(t + 0.298)
    }
    if (plane.visible) {
      plane.scale.setScalar(unit * (portrait ? 0.684 : tablet ? 0.739 : 0.966))
      plane.position.set(
        w * (portrait ? 0.283 : tablet ? 0.342 : 0.308) - 0.019 * w * Math.sin(t * 0.173),
        h * (portrait ? 0.293 : tablet ? 0.259 : 0.238) + h * 0.024 * Math.cos(0.387 * t),
        0,
      )
      plane.rotation.set(-0.4 + Math.cos(t * 0.636) * 0.12, 0.467, -0.14 + Math.sin(t * 0.622) * 0.096)
      rotor.rotation.x = t * 27
    }
    this.balloonA.position.set(
      -w * (portrait ? 0.388 : tablet ? 0.414 : 0.364) + w * 0.018 * Math.cos(t * 0.146),
      h * (portrait ? 0.237 : tablet ? 0.155 : 0.145) + 0.019 * h * Math.sin(t * 0.551),
      0,
    )
    this.balloonA.rotation.set(-0.135, t * 0.081, 0.058 * Math.cos(0.34 * t))
    this.balloonA.scale.setScalar(unit * (portrait ? 1.206 : tablet ? 1.194 : 1.597))
    this.balloonB.position.set(
      w * (portrait ? 0.426 : tablet ? 0.439 : 0.398) - w * 0.012 * Math.sin(t * 0.193),
      -h * (portrait ? 0.076 : tablet ? 0.098 : 0.069) + h * 0.016 * Math.cos(t * 0.41),
      0,
    )
    this.balloonB.rotation.set(0.115, -t * 0.087, 0.126 * Math.sin(0.36 * t))
    this.balloonB.scale.setScalar(unit * (portrait ? 0.866 : 1.116))
    this.flock.scale.setScalar(unit * 0.821)
    this.flock.position.set(
      -0.417 * w + w * 0.015 * Math.sin(t * 0.28),
      h * 0.043 + 0.016 * h * Math.cos(t * 0.5),
      0,
    )
    this.flock.rotation.z = 0.089 * Math.cos(t * 0.657)
    this.lights.forEach((star, i) => {
      const a = 0.5 + 0.5 * Math.sin(i * 7.327 + t * 1.8)
      star.position.set(
        ((i % 2 ? 1 : -1) * (0.11 + ((i * 7.4) % 5) * 0.072) + Math.sin(t * 0.117 + i) * 0.011) * w,
        (Math.sin(i * 55.66 + 1.86) * 0.309 + 0.091 + 0.019 * Math.cos(t * 0.317 + i)) * h,
        0,
      )
      star.scale.setScalar((0.25 + a * 0.78) * unit * (track === 4 ? 1.3 : 1.07))
      ;(star.material as MeshBasicMaterial).opacity = 0.265 + 0.716 * a
    })
  }
}
