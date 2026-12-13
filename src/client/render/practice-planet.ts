import { CanvasTexture, Group, Mesh, MeshPhongMaterial, SphereGeometry, SRGBColorSpace } from 'three'
import { halfGate, practiceRadius as R } from '../lesson.ts'
import { Batch, TAU, V } from './kit.ts'

const yellow = '#ffce12',
  white = '#fff8db',
  navy = '#10244b'
const length = TAU * R
const bay = length / 34
// The paint, stripes and parking bays follow the same meridians as the props.
function pavement() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  const scale = canvas.width / length
  c.setTransform(0, scale, -scale, 0, canvas.width / 2, canvas.height / 2)
  function rect(color: string, x: number, z: number, w: number, d: number) {
    c.fillStyle = color
    c.fillRect(x - w / 2, z - d / 2, w, d)
  }
  const bands: [string, number][] = [
    ['#14a6ee', 49],
    ['#68e5f9', 36],
    ['#ffe49d', 33],
    ['#75c93a', 31],
    ['#b5ec50', 25],
    ['#eefbff', 22],
    ['#169eac', 21.5],
    ['#485a75', 18.3],
    ['#63738c', 11],
  ]
  for (const [color, x] of bands) rect(color, 0, 0, x * 2, length + 2)
  for (const side of [-1, 1]) {
    rect(white, side * 19.2, 0, 0.24, length)
    rect('#ffe348', side * 9.4, 0, 0.18, length)
    for (let i = -17; i < 17; i++) {
      const z = i * bay
      rect(white, side * 15.2, z, 8.2, 0.19)
      rect('#faf8dd', side * 20.45, z + bay / 2, 0.8, 2.8)
      rect('#ffdb18', side * 8.8, z, 0.25, 3.7)
      rect('#a5b5c8', side * 4, z, 0.14, 1.8)
      if (i !== 1 && (i % 3 === 1 || i % 3 === -2)) {
        c.save()
        c.translate(side * 1.12, z)
        c.rotate(side * 0.63)
        rect(white, 0, 0, 2.99, 0.73)
        c.restore()
      }
    }
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 2; j++)
        rect((i + j) % 2 ? navy : white, side * (i + 0.5) * 0.94, 4.2 + j * 0.94, 0.97, 0.97)
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const geometry = new SphereGeometry(R, 160, 96)
  geometry.rotateZ(Math.PI / 2)
  const mesh = new Mesh(geometry, new MeshPhongMaterial({ map, shininess: 7, specular: 0x101725 }))
  mesh.receiveShadow = true
  return mesh
}

function anchor(b: Batch, x: number, s: number) {
  const lon = s / R,
    lat = x / R
  const n = V(Math.sin(lat), Math.cos(lat) * Math.cos(lon), -Math.cos(lat) * Math.sin(lon))
  b.at(n.clone().multiplyScalar(R), n, V(0, -Math.sin(lon), -Math.cos(lon)))
}
function garage(b: Batch, paint: string) {
  b.box(white, [0, 1.25, 0], [4, 3.1, 5.9])
  b.box(paint, [0, 2.98, 0], [4.6, 0.54, 6.35])
  for (const side of [-1, 1]) {
    b.box(navy, [side * 2.02, 1, 0], [0.12, 2.3, 5.15])
    for (let j = 0; j < 3; j++) b.box('#66869e', [side * 2.09, 0.47 + j * 0.59, 0], [0.09, 0.43, 4.78])
  }
  for (let j = -1; j <= 1; j++) b.box(white, [0, 3.28, j * 1.9], [4.6, 0.12, 0.65])
}
function tree(b: Batch, tall: boolean) {
  b.cylinder('#8a4935', [0, 1.1, 0], 0.24, 0.36, 2.3)
  if (tall) {
    b.cylinder('#157858', [0, 2.35, 0], 0.4, 1.8, 2.6)
    b.cylinder('#21b65c', [0, 3.8, 0], 0, 1.52, 3.4)
  } else {
    b.rock('#38ac38', [0, 2.26, 0], [1.86, 1.64, 1.9], undefined, 1)
    b.rock('#91db35', [0, 3.25, 0], [1.42, 1.42, 1.48], undefined, 1)
  }
}
function parked(b: Batch, color: string) {
  b.box(color, [0, 0.67, 0], [5, 0.98, 2.55], undefined, 0.24)
  b.box('#112950', [0, 1.42, 0], [2.95, 0.88, 2.22], undefined, 0.32)
  b.box(color, [0, 1.84, 0], [2.07, 0.2, 2.05])
  for (const sign of [-1, 1])
    for (const side of [-1, 1]) {
      b.cylinder(navy, [sign * 1.52, 0.51, side * 1.13], 0.52, 0.52, 0.42, [Math.PI / 2, 0, 0])
      b.box(white, [sign * 2.49, 0.74, side * 0.81], [0.11, 0.29, 0.57])
    }
}

export function practicePlanet() {
  const root = new Group()
  root.add(pavement())
  const b = new Batch()
  // Keep the route clear wherever a beginner steers, including through the bays.
  const props = new Group()
  function place() {
    const m = b.mesh()
    m.position.setFromMatrixPosition(b.root)
    m.geometry.translate(-m.position.x, -m.position.y, -m.position.z)
    props.add(m)
  }
  const paints = ['#ff4428', '#fff352', '#32d7ff', '#f23291']
  for (const side of [-1, 1]) {
    for (let i = 0; i < 34; i++) {
      const s = i * bay
      if (i % 2 === 0) {
        anchor(b, side * 10.4, s)
        b.box('#fe4c19', [0, 0.07, 0], [1, 0.17, 1])
        b.cylinder('#ff5616', [0, 0.72, 0], 0.08, 0.43, 1.25)
        b.cylinder(white, [0, 0.76, 0], 0.22, 0.32, 0.3)
      }
      if (b.vertices.length) place()
      anchor(b, side * 21.6, s)
      b.box(i % 2 ? '#fff8ef' : '#fa4636', [0, 0.12, 0], [0.85, 0.42, bay * 0.76])
      place()
      if (i % 7 === 1 || i % 7 === 4) {
        anchor(b, side * 15.6, s + bay / 2)
        parked(b, paints[(i + side + 1) % 4])
      }
      if (b.vertices.length) place()
      anchor(b, side * 25.4, s)
      if (i % 8 === 2) garage(b, side > 0 ? '#ff4629' : '#2581ff')
      else if (i % 3 !== 0) tree(b, i % 2 === 0)
      if (b.vertices.length) place()
      if (i % 5 === 0) {
        anchor(b, side * 29, s)
        tree(b, true)
        place()
      }
    }
  }
  root.add(props)
  return { root, props }
}

export function checkpoint() {
  const b = new Batch()
  for (let x = -halfGate + 0.5; x < halfGate; x++) {
    anchor(b, x, 0)
    b.box(yellow, [0, 0.09, 0], [1.04, 0.075, 0.6])
  }
  for (const side of [-1, 1]) {
    anchor(b, side * halfGate, 0)
    b.box(navy, [0, 0.34, 0], [1.1, 0.68, 1.1])
    b.box(yellow, [0, 2.5, 0], [0.4, 5, 0.4])
    b.box(yellow, [side * 1.3, 4, 0], [2.6, 2.7, 0.22])
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        b.box((i + j) % 2 ? white : navy, [side * (0.4 + i * 0.6), 4 + j * 0.6, 0.12], [0.6, 0.6, 0.1])
    for (let z = 1; z < 5; z += 2) {
      anchor(b, side * 0.8, -z)
      b.box(yellow, [0, 0.095, 0], [0.55, 0.05, 2], [0, side * 0.97, 0])
    }
  }
  return b.mesh()
}
