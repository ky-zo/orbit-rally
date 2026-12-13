import { Color, Group, MeshBasicMaterial, type Mesh } from 'three'
import { Batch, type Ink } from './kit.ts'
import { gold, ivory, iron, navy, silver } from './set.ts'

export function spacecraft() {
  const b = new Batch()
  b.cylinder(iron, [0, 0, 0], 1.77, 1.77, 4.171, [Math.PI * 0.5, 0, 0], 12)
  b.cylinder(ivory, [0, 0, 0], 1.819, 1.819, 2.706, [Math.PI * 0.5, 0, 0], 12)
  b.ball('#2bcced', [0, 0, 1.779], [1.297, 1.316, 0.975], undefined, 16)
  b.ring(gold, [0, 0, 2.083], 1.524, 0.184)
  b.rod(ivory, [0, 1.711, 0], [0, 3.72, 0], 0.134)
  b.cylinder('#a1b0ca', [0, 4.018, 0], 2.098, 0.381, 1.369, undefined, 16)
  b.ring(ivory, [0, 4.728, 0], 2.071, 0.134, [Math.PI / 2, 0, 0])
  b.rod(silver, [0, 4.643, 0], [0, 5.681, 0], 0.129)
  b.ball(gold, [0, 5.812, 0], [0.289, 0.411, 0.312])
  for (const side of [-1, 1]) {
    b.rod(ivory, [0, 0, 0], [side * 3.852, 0, 0], 0.263)
    b.box(gold, [side * 6.677, 0, 0], [7.331, 4.732, 0.348])
    for (let k = 0; k < 4; k++)
      for (let j = 0; j < 3; j++) {
        b.box(
          (j + k) % 2 ? '#4263d5' : '#3654a7',
          [side * (4.071 + 1.73 * k), -1.445 + j * 1.449, 0.136],
          [1.62, 1.336, 0.314],
        )
      }
  }
  return b.mesh(undefined, false)
}

export function gasGiant() {
  const b = new Batch()
  const colors = ['#ec6d6d', '#ff974d', '#ffc979', '#fc9448', '#ffb247', '#ff9252', '#ffba75', '#ffda88']
  for (let j = 0; j < 8; j++) {
    const lat = (j / 8 - 0.5) * Math.PI,
      top = lat + Math.PI / 8
    b.cylinder(
      colors[j],
      [0, 3.51 * (Math.sin(lat) + Math.sin(top)), 0],
      Math.cos(top) * 7,
      Math.cos(lat) * 7,
      7 * (Math.sin(top) - Math.sin(lat)),
      undefined,
      32,
    )
  }
  b.local([0, 0, 0], [-0.136, 0, 0.052], 1, () => {
    for (const [j, r] of [9.39, 9.92, 10.571, 11.985, 12.438].entries())
      b.ring(j % 2 ? '#fff4ba' : '#ffa66e', [0, 0, 0], r, j === 2 ? 0.468 : 0.244, [Math.PI / 2, 0, 0], 56)
  })
  return b.mesh(undefined, false)
}

export function blimp() {
  const b = new Batch()
  b.ball(ivory, [0, 0, 0], [8.326, 3.327, 3.287], undefined, 24)
  for (const x of [-4.285, 4.285])
    b.cylinder('#ff8525', [x, 0, 0], x > 0 ? 3.085 : 2.64, x > 0 ? 2.64 : 3.085, 1.467, [0, 0, Math.PI / 2], 24)
  b.ball('#16468f', [7.155, 0, 0], [1.545, 1.804, 1.806])
  b.box('#2772be', [1.184, -3.151, 0], [4.519, 1.707, 1.937], [0, 0, 0.071], 0.37)
  for (let i = 0; i < 4; i++)
    b.box('#99eeff', [i - 0.29, -3.195 + 0.062 * i, 0.919], [0.59, 0.594, 0.271], [0, 0, 0.071], 0.06)
  for (const side of [-1, 1]) {
    b.box('#ff8920', [6.923, side * 2.231, 0], [2.192, 3.656, 0.403], [0, 0, -0.34 * side], 0.195)
    b.box(gold, [7.062, 0, side * 2.631], [2.473, 0.32, 4.548], [0, 0.345 * side, 0], 0.153)
  }
  for (let i = -2; i <= 2; i++)
    for (let y = -1; y <= 1; y++) {
      b.box(
        (i + y) % 2 ? navy : '#dfefff',
        [i * 0.815, y * 0.788, 3.331 - 0.169 * y * y - i * i * 0.025],
        [0.814, 0.779, 0.121],
        [-y * 0.31, i * 0.042, 0],
      )
    }
  return b.mesh(undefined, false)
}

export function butterfly(ink: Ink, light: Ink) {
  const b = new Batch(),
    group = new Group()
  b.ball('#25396d', [0, 0, 0], [0.29, 1.49, 0.291])
  const wings: Mesh[] = []
  for (const side of [-1, 1]) {
    b.rod(navy, [0, 0.91, 0], [side * 0.578, 1.874, 0], 0.074)
    b.ball(gold, [side * 0.57, 1.847, 0], [0.188, 0.188, 0.188])
    const w = new Batch()
    w.ball(ink, [side * 1.318, 1.074, 0], [1.11, 2.185, 0.248], [0, 0, -0.759 * side], 13)
    w.ball(light, [side * 1.129, -0.86, 0], [1.038, 1.42, 0.256], [0, 0, 0.712 * side], 12)
    w.ball(ivory, [side * 1.974, 1.578, 0.207], [0.312, 0.553, 0.087], [0, 0, -0.61 * side], 8)
    w.ball(ink, [side * 1.18, -1.139, 0.224], [0.417, 0.465, 0.088])
    wings.push(w.mesh(undefined, false))
  }
  group.add(b.mesh(undefined, false), ...wings)
  return {
    group,
    flap: (t: number) =>
      wings.forEach((wing, i) => (wing.rotation.y = (i ? 1 : -1) * (0.574 + 0.591 * Math.sin(t * 8.078)))),
  }
}

export function shootingStar() {
  const b = new Batch()
  b.ball(ivory, [0, 0, 0], [0.428, 0.443, 0.438])
  for (let i = 0; i < 14; i++) {
    const shade = new Color('#a2f7ff').multiplyScalar(Math.exp(-i * 0.366))
    b.cylinder(
      shade,
      [i * 0.835, 0, 0],
      0.21 * (1 - i / 14),
      0.182 * (1 - i / 14),
      0.876,
      [0, 0, Math.PI / 2],
      6,
    )
  }
  return b.mesh(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.752 }), false)
}
