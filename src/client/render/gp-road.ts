import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { lateral } from '../../shared/circuit.ts'
import { TAU, type Batch } from './kit.ts'
import { coverDistance } from './sections.ts'
import { gold, iron, ivory, navy, red, silver, type Stage } from './set.ts'

// Heavy braking points in lap order. Put the signs outside the approaching turn.
const venues = [
  { bends: [0.047, 0.359, 0.607, 0.842], stripe: [red, ivory] },
  { bends: [0.093, 0.298, 0.617, 0.835], stripe: ['#00a668', ivory, red] },
  { bends: [0.05, 0.184, 0.615, 0.805], stripe: ['#008253', gold, '#008253'] },
  { bends: [0.07, 0.333, 0.644, 0.898], stripe: [red, ivory] },
  { bends: [0.054, 0.333, 0.654, 0.931], stripe: ['#171c31', gold, red] },
]

// A neighbouring section of road can be closer than the one we're marking.
function available(s: Stage, at: number, x: number, radius: number) {
  const n = lateral(s.c.frame(at), x)
  return s.free(n, radius) && s.c.closest(n).distance >= s.c.gate + radius
}
function mount(s: Stage, at: number, x: number, radius: number) {
  const n = s.along(at, x)
  s.protect(n, radius)
  const depth = s.c.height(at) - s.land.sample(n).height
  s.land.shade(n, radius * 1.24)
  return Math.max(0, depth) + 0.18
}

// Raised black strokes keep the numerals legible at grazing angles and avoid
// allocating a separate font texture or material for each marker.
function digit(b: Batch, x: number, value: number) {
  const dark = '#0e192e'
  if (value === 1) {
    b.box(dark, [x + 0.09, 0, 0.15], [0.22, 1.31, 0.055])
    b.box(dark, [x - 0.07, 0.48, 0.15], [0.38, 0.2, 0.055], [0, 0, 0.47])
    b.box(dark, [x, -0.57, 0.15], [0.61, 0.18, 0.055])
    return
  }
  for (const y of [-0.56, 0.56]) b.box(dark, [x, y, 0.15], [0.77, 0.2, 0.055])
  if (value === 0) {
    for (const d of [-0.31, 0.31]) b.box(dark, [x + d, 0, 0.15], [0.2, 1.22, 0.055])
  } else {
    b.box(dark, [x, 0, 0.15], [0.77, 0.2, 0.055])
    for (const d of [-1, 1]) b.box(dark, [x + d * 0.31, d * 0.28, 0.15], [0.2, 0.68, 0.055])
  }
}

function brakeBoard(s: Stage, depth: number, metres: number, stripe: string[]) {
  const b = s.b
  b.cylinder(iron, [0, 1.12 - depth / 2, 0], 0.14, 0.18, 2.24 + depth, undefined, 6)
  b.box(navy, [0, 1.63, 0], [0.52, 0.34, 0.51])
  b.local([0, 2.47, 0], [-0.96, 0, 0], 1, () => {
    b.box(navy, [0, 0, 0], [2.65, 2.22, 0.2])
    b.box(ivory, [0, -0.09, 0.103], [2.43, 1.78, 0.065])
    const w = 2.43 / stripe.length
    stripe.forEach((paint, i) => b.box(paint, [(i + 0.5) * w - 1.215, 0.89, 0.103], [w, 0.19, 0.065]))
    digit(b, -0.51, metres / 10)
    digit(b, 0.51, 0)
  })
}

const led = new Color('#ddfaff').multiplyScalar(5.4)
function lamp(s: Stage, depth: number, side: number) {
  const b = s.b,
    reach = -side * 2.04
  b.cylinder(iron, [0, 2.95 - depth / 2, 0], 0.105, 0.163, 5.9 + depth, undefined, 7)
  b.cylinder(navy, [0, 0.42 - depth / 2, 0], 0.25, 0.33, 0.84 + depth, undefined, 7)
  b.cylinder(silver, [0, 1.02, 0], 0.18, 0.19, 0.29, undefined, 7)
  b.rod(silver, [0, 5.84, 0], [reach, 6.18, 0], 0.132)
  b.rod(iron, [0, 4.49, 0], [reach * 0.8, 6.06, 0], 0.082)
  b.local([reach, 6.18, 0], [0, 0, -side * 0.39], 1, () => {
    b.box(navy, [0, 0, 0], [1.09, 0.62, 2.87])
    for (const z of [-0.9, 0, 0.9]) {
      b.box(led, [0, 0.33, z], [0.84, 0.095, 0.78])
      b.box(led, [-side * 0.55, -0.02, z], [0.087, 0.4, 0.78])
    }
  })
  return new Vector3(reach, 6.54, 0).applyMatrix4(b.root)
}

// One billboard mesh for all the lenses. The depth test keeps glints behind
// buildings and the far side of the planet hidden without individual lights.
function glow(centers: Vector3[]) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  for (const p of centers) {
    const k = positions.length / 3
    for (let j = 0; j < 4; j++) positions.push(p.x, p.y, p.z)
    uvs.push(-1, -1, 1, -1, 1, 1, -1, 1)
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      varying vec2 vLens;
      void main() {
        vLens = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        p.xy += uv * 3.1;
        p.z += .36;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vLens;
      void main() {
        float r = dot(vLens,vLens);
        float halo = .26*exp(-4.7*r) + .57*exp(-29.*r);
        float flare = .36*exp(-63.*abs(vLens.y)-3.8*r);
        gl_FragColor = vec4(.49,.84,1.,halo + flare);
      }`,
  })
  return new Mesh(geometry, material)
}

export function gpRoad(s: Stage) {
  const venue = venues[s.c.index - 5]
  if (!venue) return
  for (const bend of venue.bends) {
    const apex = bend * s.c.length
    const outside = -Math.sign(s.c.curvature(apex))
    // Preserve a consistent side for the countdown, even when space beside
    // a grandstand or tunnel portal only permits a single board.
    const distances = [20, 10].filter((d) => coverDistance(s.c, apex - d) >= 5)
    let count = 0,
      offset = 0
    for (const width of [2.68, 2.3]) {
      for (const side of [outside, -outside]) {
        const x = side * (s.c.gate + width)
        const room = distances.filter((d) => available(s, apex - d, x, 1.61)).length
        if (room > count) {
          count = room
          offset = x
        }
      }
    }
    if (!count) continue
    for (const metres of distances) {
      const at = apex - metres
      if (available(s, at, offset, 1.61)) brakeBoard(s, mount(s, at, offset, 1.61), metres, venue.stripe)
    }
  }
  if (s.c.index !== 5) return
  const lights: Vector3[] = []
  // Match the period and phase of the floodlit asphalt in buildRoad.
  const spacing = TAU / 0.52
  for (let i = 1; i * spacing < s.c.length - 5; i++) {
    const at = i * spacing
    const preferred = i % 2 ? 1 : -1
    for (const side of [preferred, -preferred]) {
      const x = side * (s.c.gate + 1.63)
      if (!available(s, at, x, 0.72)) continue
      lights.push(lamp(s, mount(s, at, x, 0.72), side))
      break
    }
  }
  if (lights.length) s.root.add(glow(lights))
}
