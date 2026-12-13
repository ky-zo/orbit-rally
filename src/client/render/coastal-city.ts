import { Group, MeshBasicMaterial } from 'three'
import { Batch, TAU, type Ink } from './kit.ts'
import { gold, ivory, red, silver, type Stage } from './set.ts'

const glass = '#19689e',
  pearl = '#cbe8fa',
  cyan = '#54fbff',
  warm = '#ffde79',
  pink = '#ff5db8'

// Three splayed glass towers and a cantilevered rooftop park. The pool
// and sun loungers are deliberately visible from the high racing camera.
export function skyPark(b: Batch, neon: Batch) {
  b.shell(
    '#5493bf',
    [
      [-2.44, 22.84, 7.46, 0, 0],
      [0.72, 22.84, 7.46, 0, 0],
    ],
    0.46,
  )
  for (const x of [-7.12, 0, 7.12]) {
    b.shell(glass, [
      [0, 5.52, 6, x, 0],
      [9, 4.89, 3.63, x, -0.76],
      [17.5, 5.17, 3.83, x, -0.22],
    ])
    for (const side of [-1, 1]) {
      const u = x + side * 2.47
      for (const z of [-1, 1]) {
        b.rod(pearl, [u, 0, z * 2.97], [u, 9, z * 1.79 - 0.76], 0.284)
        b.rod(pearl, [u, 9, z * 1.79 - 0.76], [u, 17.67, z * 1.89 - 0.22], 0.281)
      }
      neon.box(cyan, [u, 11, -1.25], [0.217, 13.3, 0.218])
    }
    for (let j = 0; j < 12; j++) {
      const y = 1.39 + j * 1.366,
        t = Math.min(1, y / 9)
      const d = 6.06 - 2.35 * t + (0.2 * Math.max(0, y - 9)) / 9,
        z = -0.76 * t + (0.54 * Math.max(0, y - 9)) / 9
      neon.box(j % 4 ? '#63cefc' : warm, [x, y, z], [4.871, 0.128, d])
      b.box(pearl, [x, y - 0.22, z], [4.91, 0.152, d + 0.03])
      for (const sign of [-1, 1]) {
        neon.box(j % 3 ? warm : cyan, [x + 1.25 * sign, y + 0.398, z + d / 2], [1.06, 0.203, 0.079])
      }
    }
  }
  b.shell(
    pearl,
    [
      [16.94, 21.4, 4.86, 0, -0.22],
      [17.71, 26.59, 6.26, 0.81, -0.22],
      [18.61, 27.82, 6.42, 1.06, -0.22],
    ],
    0.78,
  )
  neon.shell(
    warm,
    [
      [18.25, 27.83, 6.49, 1.06, -0.22],
      [18.56, 27.94, 6.57, 1.06, -0.22],
    ],
    0.78,
  )
  b.shell(
    '#36bf70',
    [
      [18.52, 27.3, 6.09, 1.06, -0.22],
      [18.82, 27.3, 6.09, 1.06, -0.22],
    ],
    0.8,
  )
  neon.box(cyan, [0.39, 18.86, -1.17], [19.6, 0.18, 2.241], undefined, 0.08)
  for (let j = -4; j <= 4; j++) {
    b.box(ivory, [j * 1.937, 18.994, 0.773], [1.19, 0.25, 0.481])
    if (j % 2 === 0) {
      b.cylinder(pearl, [j * 1.937, 19.45, 1.764], 0.122, 0.19, 1.35, undefined, 6)
      b.rock('#53eb7a', [j * 1.937, 20.23, 1.764], [0.842, 0.772, 0.829], undefined, 1)
    }
  }
  b.cylinder(ivory, [12.45, 19.07, -0.25], 1.6, 1.8, 0.51, undefined, 12)
  neon.cylinder(pink, [12.45, 19.356, -0.25], 1.25, 1.25, 0.112, undefined, 12)
}

export function flyer(s: Stage, neon: Batch) {
  const b = s.b
  b.cylinder('#233971', [0, -0.09, 0], 5.2, 5.9, 2.28, undefined, 12)
  neon.cylinder(cyan, [0, 1.08, 0], 5.31, 5.34, 0.19, undefined, 12)
  for (const sign of [-1, 1]) {
    for (const x of [-4.58, 4.58]) b.rod(pearl, [x, 1, sign * 2.49], [0, 11.47, sign * 1.53], 0.388)
    b.cylinder('#5870b0', [0, 11.47, sign * 1.312], 1.06, 1.06, 2.41, [Math.PI / 2, 0, 0])
  }
  const wheel = new Group()
  b.local([0, 11.47, 0], [0, 0, 0], 1, () => wheel.applyMatrix4(b.root))
  const rim = new Batch(),
    lights = new Batch()
  for (const z of [-0.93, 0.93]) {
    rim.ring(pearl, [0, 0, z], 8.88, 0.281, undefined, 48)
    lights.ring(z < 0 ? pink : cyan, [0, 0, z], 9.14, 0.151, undefined, 48)
  }
  for (let j = 0; j < 20; j++) {
    const a = (TAU * j) / 20
    const x = Math.cos(a) * 9.141,
      y = Math.sin(a) * 9.141
    rim.rod(pearl, [0, 0, j % 2 ? 1 : -1], [x, y, 0], 0.084)
    rim.cylinder('#348ac3', [x, y, 0], 0.637, 0.637, 2.537, [Math.PI / 2, 0, 0], 8)
    for (const z of [-1.31, 1.31])
      lights.cylinder(j % 2 ? pink : cyan, [x, y, z], 0.534, 0.534, 0.199, [Math.PI / 2, 0, 0], 8)
  }
  wheel.add(rim.mesh(), lights.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
  s.root.add(wheel)
  s.animated.push((t) => {
    wheel.children.forEach((child) => (child.rotation.z = t * 0.136))
  })
}

export function supertree(b: Batch, neon: Batch) {
  b.cylinder('#9e4169', [0, 4.92, 0], 1.21, 1.22, 11.71, undefined, 8)
  b.cylinder('#348467', [0, 5.17, 0], 1.234, 1.296, 9.84, undefined, 8)
  b.cylinder('#379b75', [0, 11.619, 0], 3.366, 1.13, 2.314, undefined, 12)
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12,
      x = Math.cos(a),
      z = Math.sin(a)
    b.rod('#d56699', [1.754 * x, -0.317, 1.754 * z], [1.225 * x, 8.62, 1.225 * z], 0.141)
    b.rod('#db60ac', [1.225 * x, 8.62, 1.225 * z], [2.341 * x, 11.56, 2.341 * z], 0.176)
    neon.rod(i % 2 ? pink : warm, [2.34 * x, 11.56, 2.34 * z], [5.541 * x, 13.122, 5.541 * z], 0.137)
  }
  for (const r of [3.871, 5.45]) neon.ring(pink, [0, 10.56 + r * 0.473, 0], r, 0.164, [Math.PI / 2, 0, 0], 24)
  neon.ring(warm, [0, 12.801, 0], 2.95, 0.185, [Math.PI / 2, 0, 0], 16)
}

export function office(s: Stage, neon: Batch, h: number, central = false) {
  const b = s.b,
    night = s.c.index === 5
  const wall = night
    ? s.pick(['#194779', '#403f91', '#2c6b91', '#393975'])
    : s.pick(['#3583a3', '#2472ae', '#6497a7', '#386584'])
  const trim = central
    ? gold
    : night
      ? s.pick([warm, pink, cyan, '#bea5ff'])
      : s.pick([ivory, pearl, '#91cbe5'])
  const lines = night ? neon : b
  b.box(wall, [0, h * 0.5 - 0.84, 0], [5.44, h + 1.84, 5.1])
  b.box(night ? '#7080b0' : silver, [0, 0.31, 0], [6.28, 2.53, 5.87])
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1
    b.box(central ? gold : '#7fa4c0', [2.65 * k, h * 0.49, 0], [0.32, h, 5.22])
  }
  for (let i = 0; i < Math.floor((h - 2) / 1.724); i++) {
    const y = 2.17 + i * 1.724
    if (!night || s.random() > 0.41) lines.box(trim, [0, y, 0], [5.676, 0.202, 5.19])
    if (night) {
      for (const z of [-2.581, 2.581]) {
        const x = s.random() > 0.5 ? -1.241 : 1.241
        lines.box(s.random() < 0.64 ? trim : warm, [x, y + 0.561, z], [s.random() * 1.66 + 0.465, 0.386, 0.082])
      }
    }
  }
  lines.box(trim, [0, h + 0.15, 0], [5.7, 0.392, 5.42])
  b.box(wall, [0.31, h + 0.686, 0], [4.09, 0.95, 3.65])
  if (central || s.random() > 0.742) {
    b.box(central ? gold : wall, [0.37, h + 1.97, 0], [3.227, 2.25, 3.12])
    b.cylinder(silver, [0.34, h + 4.1, 0], 0.054, 0.135, 4.919, undefined, 6)
    lines.ball(red, [0.34, h + 6.552, 0], [0.186, 0.23, 0.186], undefined, 6)
  }
}

export function terrace(s: Stage, high: number, roof: Ink) {
  const b = s.b
  const facade = s.pick(['#ffae80', '#ffd073', '#ffddba', '#fff1d3', '#ff998b', '#ffa447'])
  const h = 2.14 * high + 1.33
  b.box(facade, [0, h * 0.5 - 1, 0], [5.67, h + 2, 4.69])
  for (let i = 0; i < high; i++) {
    const y = 1.825 + i * 2.137
    for (const z of [-1, 1]) {
      b.box('#245475', [0, y, z * 2.35], [4.61, 1.15, 0.172])
      for (const x of [-0.86, 0.86]) b.box(facade, [x, y, z * 2.43], [0.342, 1.241, 0.174])
      b.box(ivory, [0, y - 0.58, z * 2.61], [5.82, 0.247, 0.988])
    }
    for (const x of [-1, 1]) b.box('#467a91', [x * 2.852, y, 0.032], [0.135, 1.102, 2.952])
  }
  b.box(ivory, [0, h + 0.152, 0], [6.143, 0.41, 5.15])
  b.shell(
    roof,
    [
      [h + 0.281, 6.165, 5.193, 0, 0],
      [h + 1.31, 4.6, 3.57, 0, 0],
    ],
    0.052,
  )
  b.box('#efbea2', [-1.411, h + 1.327, 0.736], [0.681, 1.614, 0.589])
  if (s.random() > 0.36) {
    for (let i = 0; i < 7; i++)
      b.box(i % 2 ? ivory : red, [0.671 * (i - 3), 2.821, 2.939], [0.693, 0.184, 1.361], [0.229, 0, 0])
  }
}

export function lotus(b: Batch, lights: Batch) {
  b.cylinder('#493f89', [0, 0.24, 0], 4.414, 4.899, 2.356, undefined, 16)
  lights.cylinder(cyan, [0, 1.412, 0], 4.567, 4.572, 0.133, undefined, 16)
  b.cylinder('#51466c', [0, 2.385, 0], 2.734, 1.409, 1.896, undefined, 12)
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10
    const h = (i % 2 ? 3.272 : 4.721) + 0.86 * Math.cos(a)
    b.local([0, 0, 0], [0, a, 0], 1, () => {
      b.rock('#dfe9fe', [0, 2.948 + 0.336 * h, 2.537], [1.474, 0.848, 3.464], [-0.16 * h, 0, 0], 2)
    })
  }
  lights.cylinder(pink, [0, 3.598, 0], 1.248, 1.371, 0.51, undefined, 10)
}
