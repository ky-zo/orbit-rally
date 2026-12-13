import { Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, CanvasTexture, SRGBColorSpace } from 'three'
import { Batch, paintMaterial } from './kit.ts'
import type { Ink } from './kit.ts'
import { PAINTS } from '../../shared/data.ts'

const rubber = '#161c30',
  tire = '#202338',
  trim = '#27324a',
  rim = '#e8faff'
const glass = '#142d49',
  blue = '#315879',
  shine = '#9addee',
  headlamp = '#ffffd9'
const steel = '#8a9fb1',
  brake = '#ff2f29',
  yellow = '#ffb315',
  white = '#fffcf1'
const rightAngle = Math.PI / 2
const both = [-1, 1]

function wheels(b: Batch, model: number) {
  const big = model === 3,
    open = big || model === 1
  for (const side of both)
    for (const end of both) {
      const rad = big ? 0.685 : model === 1 && end === 1 ? 0.62 : 0.545
      const w = open ? 0.69 : 0.48
      const x = side * (open ? 1.28 : 1.285),
        z = end * (open ? 1.64 : 1.55)
      const a = x + side * w * 0.5
      const y = rad
      const color = big ? yellow : model === 1 ? '#ffda38' : rim
      b.cylinder(rubber, [x, y, z], rad * 0.975, rad * 0.975, w, [0, 0, rightAngle], 20)
      b.ring(tire, [x + side * w * 0.26, y, z], rad * 0.84, rad * 0.16, [0, rightAngle, 0], 20)
      b.ring(tire, [x - side * w * 0.26, y, z], rad * 0.84, rad * 0.16, [0, rightAngle, 0], 20)
      if (big)
        for (let i = 0; i < 14; i++) {
          const angle = (i * Math.PI) / 7
          b.box(
            tire,
            [x, y + Math.sin(angle) * rad, z + Math.cos(angle) * rad],
            [w * 0.9, 0.15, 0.085],
            [-angle, 0, 0],
          )
        }
      b.cylinder(trim, [a, y, z], rad * 0.64, rad * 0.64, 0.09, [0, 0, rightAngle], 16)
      b.ring(
        color,
        [a + 0.045 * side, y, z],
        rad * (model === 1 ? 0.72 : 0.585),
        rad * 0.058,
        [0, rightAngle, 0],
        18,
      )
      if (!open)
        b.cylinder(brake, [a + 0.045 * side, y + 0.03, z + 0.13], 0.09, 0.09, 0.04, [0, 0, rightAngle], 8)
      for (let i = 0; i < 5; i++) {
        const ang = i * Math.PI * 0.4
        b.box(
          model === 1 ? steel : rim,
          [a + side * 0.066, y + Math.cos(ang) * rad * 0.29, z + Math.sin(ang) * rad * 0.29],
          [0.055, rad * 0.52, 0.075],
          [ang, 0, 0],
        )
      }
      b.cylinder(tire, [a + side * 0.11, y, z], 0.115, 0.115, 0.065, [0, 0, rightAngle], 10)
      b.cylinder(steel, [a + side * 0.15, y, z], 0.058, 0.058, 0.025, [0, 0, rightAngle], 8)
    }
}

function wing(b: Batch, color: Ink, y: number, z: number, w: number, size = 1) {
  b.box(color, [0, y, z], [w, 0.14 * size, 0.56 * size], [0.08, 0, 0], 0.045)
  for (const side of both) {
    b.box(color, [side * w * 0.49, y + 0.035, z], [0.095, 0.31 * size, 0.63 * size], [0.08, 0, 0], 0.04)
    b.box(trim, [side * w * 0.31, y - 0.21, z - 0.08], [0.1, 0.43, 0.26], [0.26, 0, 0])
  }
}

function coupe(b: Batch, paint: Ink, stripe: Ink, model: number) {
  const muscle = model === 4,
    hatch = model === 2
  const belt = hatch ? 1.33 : muscle ? 1.22 : 1.2
  const roof = hatch ? 2.31 : muscle ? 2.04 : 1.99
  const roofZ = hatch ? 0.53 : muscle ? 0.34 : 0.31
  const back = hatch ? 2.22 : 1.94
  const front = hatch ? -1.22 : muscle ? -0.98 : -1.34
  b.box(rubber, [0, 0.41, 0], [2.68, 0.37, 5.01], [0, 0, 0], 0.155)
  b.shell(
    paint,
    [
      [0.44, 2.83, 5.03, 0, 0],
      [0.86, 2.92, 5.24, 0, 0],
      [belt - 0.08, 2.78, 5.07, 0, 0.025],
      [belt, 2.53, 4.87, 0, 0.08],
    ],
    muscle ? 0.12 : 0.23,
  )
  b.shell(glass, [
    [belt - 0.015, 2.53, back - front, 0, (front + back) * 0.5],
    [roof - 0.12, 2.02, hatch ? 2.5 : 1.58, 0, roofZ],
    [roof - 0.035, 1.91, hatch ? 2.49 : 1.54, 0, roofZ],
  ])
  const rf = roofZ - (hatch ? 1.25 : 0.79),
    rb = 2 * roofZ - rf
  const pitch = Math.atan2(roof - belt - 0.1, rf - front)
  const len = Math.hypot(roof - belt - 0.1, rf - front)
  b.box(
    blue,
    [0, (roof + belt - 0.09) * 0.5, (rf + front) * 0.5 - 0.016],
    [1.82, 0.045, len * 0.94],
    [-pitch, 0, 0],
    0.02,
  )
  b.box(shine, [0, roof - 0.187, rf - 0.125], [1.73, 0.042, 0.089], [-pitch, 0, 0])
  b.box(paint, [0, roof - 0.05, roofZ], [1.96, 0.16, hatch ? 2.58 : 1.66], [0, 0, 0], 0.077)
  for (const s of both) {
    b.rod(paint, [s * 1.09, belt, front + 0.06], [s * 0.915, roof - 0.056, rf + 0.016], 0.066)
    b.rod(paint, [s * 1.11, belt, back - 0.08], [s * 0.88, roof - 0.09, rb - 0.02], 0.12)
    b.rod(trim, [s * 1.258, belt, 0.42], [s * 1.004, roof - 0.085, 0.35], 0.061)
    b.box(trim, [s * 1.42, 0.393, 0.01], [0.13, 0.18, 2.15], [0, 0, 0], 0.04)
    b.box(paint, [s * 1.495, belt + 0.1, front + 0.41], [0.37, 0.2, 0.285], [0, -s * 0.22, 0], 0.087)
    b.box(stripe, [s * 1.456, 0.775, -0.04], [0.03, 0.187, 1.99])
    b.box(trim, [s * 1.435, belt - 0.18, 0.59], [0.04, 0.052, 0.26])
    for (const z of [-1.55, 1.55]) {
      b.box(paint, [s * 1.275, 1.04, z], [0.405, 0.36, 1.32], [0, 0, 0], 0.146)
    }
    const x = hatch ? s * 0.865 : s * 0.925
    b.box(trim, [x, 0.946, -2.525], [0.721, 0.33, 0.176], [-0.26, -s * 0.2, 0], 0.082)
    if (muscle) {
      for (const u of [-0.161, 0.161])
        b.cylinder(headlamp, [x + u, 0.965, -2.648], 0.117, 0.117, 0.062, [rightAngle, 0, 0], 14)
    } else {
      b.box(headlamp, [x, 0.971, -2.589], [0.545, 0.209, 0.107], [-0.291, -s * 0.2, 0], 0.051)
      b.box(white, [x, 0.998, -2.651], [0.397, 0.08, 0.037], [-0.26, -s * 0.2, 0])
    }
    b.box(yellow, [s * 1.259, 0.896, -2.497], [0.12, 0.098, 0.086], [0, -s * 0.33, 0], 0.04)
    b.box(rubber, [x, 0.584, -2.57], [0.48, 0.16, 0.112], [0, -s * 0.16, 0], 0.055)
    b.box(headlamp, [x, 0.588, -2.635], [0.335, 0.052, 0.033], [0, -s * 0.16, 0])
    b.box(rubber, [s * 0.919, 1.005, 2.531], [0.801, 0.359, 0.159], [0.12, s * 0.145, 0], 0.066)
    b.box(brake, [s * 0.928, 1.005, 2.617], [0.645, 0.219, 0.076], [0.12, s * 0.145, 0], 0.032)
    b.box('#ffafa0', [s * 0.933, 1.018, 2.654], [0.47, 0.066, 0.033], [0.12, s * 0.145, 0])
    b.cylinder(steel, [s * 0.959, 0.43, 2.542], 0.137, 0.137, 0.313, [rightAngle, 0, 0], 12)
    b.cylinder(rubber, [s * 0.959, 0.43, 2.705], 0.084, 0.084, 0.016, [rightAngle, 0, 0], 12)
    const dx = muscle ? -0.52 + s * 0.168 : s * 0.245
    const w = muscle ? 0.212 : 0.341
    b.box(stripe, [dx, belt + 0.012, (front - 2.36) * 0.5], [w, 0.031, 2.36 + front])
    b.box(stripe, [dx, belt - 0.05, -2.433], [w, 0.032, 0.19], [-0.56, 0, 0])
    b.box(stripe, [dx, roof + 0.037, roofZ], [w, 0.028, hatch ? 2.48 : 1.58])
    b.box(stripe, [dx, belt + 0.01, (2.49 + back) * 0.5], [w, 0.03, 2.49 - back])
  }
  b.box(rubber, [0, 0.695, -2.595], [1.144, 0.457, 0.135], [0, 0, 0], 0.067)
  for (let i = 0; i < 3; i++) b.box(trim, [0, 0.57 + 0.118 * i, -2.668], [1.009, 0.043, 0.049])
  b.box(rubber, [0, 0.354, -2.488], [2.705, 0.126, 0.38], [0, 0, 0], 0.053)
  b.box(steel, [0, 0.793, 2.621], [0.685, 0.234, 0.043])
  if (hatch) {
    for (const x of [-0.525, -0.17, 0.17, 0.525]) {
      b.cylinder(rubber, [x, 1.352, -2.501], 0.167, 0.167, 0.233, [rightAngle, 0, 0])
      b.cylinder(headlamp, [x, 1.352, -2.626], 0.121, 0.121, 0.031, [rightAngle, 0, 0])
    }
    wing(b, paint, roof + 0.07, 1.99, 2.3, 0.67)
    b.box(trim, [0, roof + 0.102, 0.19], [0.775, 0.155, 0.499], [0, 0, 0], 0.065)
  } else if (muscle) {
    b.box(trim, [0.09, 1.294, -1.408], [0.733, 0.248, 0.664], [0.1, 0, 0], 0.09)
    b.box(rubber, [0.092, 1.311, -1.747], [0.559, 0.119, 0.057])
    wing(b, rubber, 1.425, 2.375, 2.655, 0.58)
  } else {
    wing(b, paint, 1.653, 2.277, 2.828, 0.898)
  }
}

function formula(b: Batch, paint: Ink, stripe: Ink) {
  b.box(rubber, [0, 0.319, 0.08], [1.976, 0.18, 4.12], [0, 0, 0], 0.062)
  b.shell(paint, [
    [0.36, 1.866, 3.923, 0, 0.373],
    [0.911, 1.8, 3.46, 0, 0.4],
    [1.23, 1.006, 2.51, 0, 0.5],
  ])
  b.box(paint, [0, 0.709, -1.578], [0.699, 0.514, 2.299], [-0.234, 0, 0], 0.19)
  b.box(stripe, [0, 0.957, -1.578], [0.258, 0.04, 2.043], [-0.234, 0, 0])
  b.box(paint, [0, 0.29, -2.459], [3.047, 0.131, 0.679], [-0.16, 0, 0], 0.063)
  for (const s of both) {
    b.box(stripe, [s * 1.454, 0.376, -2.46], [0.109, 0.41, 0.83], [0, 0, 0], 0.05)
    for (const z of [-1.64, 1.64]) {
      b.rod(rubber, [s * 0.27, 0.387, z + 0.475], [s * 1.39, 0.55, z], 0.071)
      b.rod(trim, [s * 0.282, 0.79, z - 0.322], [s * 1.39, 0.55, z], 0.071)
    }
    b.box(stripe, [s * 0.946, 0.699, 0.257], [0.431, 0.585, 1.619], [0, 0, 0], 0.148)
    b.box(rubber, [s * 0.946, 0.737, -0.549], [0.318, 0.355, 0.033])
    b.box(paint, [s * 0.814, 1.234, -0.746], [0.371, 0.204, 0.218], [0, 0, 0], 0.076)
  }
  b.ball(rubber, [0, 1.128, 0.126], [0.584, 0.226, 0.966])
  b.ball(stripe, [0, 1.424, 0.057], [0.414, 0.434, 0.414])
  b.ball(glass, [0, 1.47, -0.159], [0.416, 0.182, 0.32])
  b.ball(shine, [0, 1.509, -0.418], [0.25, 0.036, 0.085])
  b.box(paint, [0, 1.399, 1.205], [0.657, 0.854, 1.289], [0.254, 0, 0], 0.19)
  b.box(rubber, [0, 1.681, 0.545], [0.508, 0.4, 0.165], [0.254, 0, 0], 0.081)
  b.box(trim, [0, 1.104, 2.188], [0.41, 1.488, 0.276])
  wing(b, paint, 1.87, 2.254, 2.21, 1.427)
  b.box(stripe, [0, 1.99, 2.27], [1.994, 0.044, 0.209], [0.08, 0, 0])
  b.box(brake, [0, 0.617, 2.388], [0.292, 0.214, 0.109])
}

function buggy(b: Batch, paint: Ink, stripe: Ink) {
  b.box(trim, [0, 0.646, 0], [1.975, 0.547, 4.043], [0, 0, 0], 0.16)
  b.box(paint, [0, 1.033, -0.212], [2.114, 0.68, 3.891], [-0.081, 0, 0], 0.255)
  b.shell(glass, [
    [1.277, 1.958, 2.287, 0, 0.089],
    [2.26, 1.547, 1.453, 0, 0.189],
  ])
  b.box(paint, [0, 2.275, 0.192], [1.763, 0.201, 1.608], [0, 0, 0], 0.09)
  b.box(stripe, [0, 1.303, -1.636], [0.578, 0.033, 0.735], [-0.081, 0, 0])
  for (const s of both) {
    b.rod(trim, [s * 1.035, 1.235, -1.153], [s * 0.813, 2.302, -0.539], 0.094)
    b.rod(trim, [s * 1.05, 1.014, 1.818], [s * 0.791, 2.293, 0.823], 0.108)
    b.rod(steel, [s * 0.98, 0.953, -1.131], [s * 0.99, 0.919, 1.236], 0.127)
    b.cylinder(steel, [s * 0.974, 0.964, 2.092], 0.099, 0.099, 1.105, [0.61, 0, 0])
    b.cylinder(headlamp, [s * 0.689, 1.015, -2.12], 0.207, 0.207, 0.193, [rightAngle, 0, 0])
    for (const z of [-1.64, 1.64]) {
      b.box(paint, [s * 1.366, 1.41, z], [0.758, 0.235, 1.209], [0, 0, 0], 0.095)
      b.rod(steel, [0, 0.73, z], [s * 1.19, 0.596, z], 0.148)
    }
  }
  for (const x of [-0.59, -0.198, 0.198, 0.59]) {
    b.cylinder(tire, [x, 2.433, -0.46], 0.194, 0.194, 0.222, [rightAngle, 0, 0])
    b.cylinder(headlamp, [x, 2.433, -0.594], 0.135, 0.135, 0.05, [rightAngle, 0, 0])
  }
  b.cylinder(tire, [0, 1.422, 1.882], 0.658, 0.658, 0.388, [0.276, 0, 0], 14)
  b.cylinder(steel, [0, 1.638, 1.929], 0.398, 0.398, 0.09, [0.276, 0, 0], 12)
  b.rod(trim, [-1, 0.652, -2.302], [1, 0.652, -2.302], 0.112)
}
function electric(b: Batch, paint: Ink, stripe: Ink) {
  b.shell(
    rubber,
    [
      [0.205, 2.957, 5.501, 0, 0],
      [0.74, 2.97, 5.334, 0, 0],
    ],
    0.4,
  )
  b.shell(
    paint,
    [
      [0.453, 3, 5.369, 0, 0],
      [0.77, 2.856, 5.26, 0, 0],
      [1.379, 2.43, 3.212, 0, 0.558],
    ],
    0.44,
  )
  b.ball(glass, [0, 1.229, -0.14], [0.894, 0.788, 1.71], [-0.16, 0, 0], 16)
  b.ball(blue, [0, 1.512, -0.445], [0.763, 0.507, 1.349], [-0.259, 0, 0], 16)
  for (const s of both) {
    b.box(paint, [s * 1.152, 1.074, -0.027], [0.623, 0.399, 4.131], [-0.144, 0, 0], 0.19)
    b.box(stripe, [s * 1.169, 1.284, -0.049], [0.155, 0.065, 3.712], [-0.144, 0, 0])
    b.box(shine, [s * 1.129, 0.785, -2.273], [0.721, 0.12, 0.227], [0, s * -0.746, 0], 0.045)
    b.box(brake, [s * 0.838, 0.839, 2.421], [0.847, 0.121, 0.153], [0, s * 0.364, 0])
    b.box(rubber, [s * 1.466, 0.655, 0], [0.096, 0.379, 1.438])
    b.box(shine, [s * 1.515, 0.642, 0], [0.032, 0.068, 1.109])
  }
  wing(b, trim, 1.759, 2.205, 2.955, 0.77)
}

function roundel(color: string) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = white
  ctx.beginPath()
  ctx.arc(64, 64, 62, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color
  ctx.font = 'italic 1000 107px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('7', 57, 101)
  const tex = new CanvasTexture(cv)
  tex.colorSpace = SRGBColorSpace
  return tex
}

export function makeCar(model: number, paintId: number) {
  const b = new Batch()
  const paint = new Color(PAINTS[paintId]),
    stripe = paintId === 6 ? '#1658b0' : paintId === 7 ? '#ffce14' : white
  const group = new Group()
  if (model === 1) formula(b, paint, stripe)
  else if (model === 3) buggy(b, paint, stripe)
  else if (model === 5) electric(b, paint, stripe)
  else coupe(b, paint, stripe, model)
  wheels(b, model)
  const mat = paintMaterial(true)
  mat.specular.set('#474955')
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float edge = 1.0 - max(0., dot(normalize(vViewPosition), normal));
      vec3 refl = reflect(-normalize(vViewPosition), normal);
      if (vColor.b>0.133 && vColor.b<.26 && vColor.r<.04 && vColor.g>.024) {
        float stripe=smoothstep(.093,.099,refl.x+.66*refl.y)-smoothstep(.23,.238,refl.x+.66*refl.y);
        outgoingLight=vec3(.009,.037,.091)+vec3(.036,.133,.163)*smoothstep(.15,.94,refl.y)+vec3(.024,.061,.076)*stripe;
      }
      outgoingLight += vec3(.20,.29,.34) * pow(edge, 3.) + vec3(.067,.102,.138) * smoothstep(.57,.61,refl.y) * smoothstep(-.3,.6,normal.y);
      #include <opaque_fragment>`,
    )
  }
  group.add(b.mesh(mat))
  if (model === 0 || model === 2 || model === 4) {
    const decal = new MeshBasicMaterial({ map: roundel('#193458'), transparent: true, depthWrite: false })
    for (const s of both) {
      const d = new Mesh(new PlaneGeometry(0.727, 0.727), decal)
      d.rotation.y = s * rightAngle
      d.position.set(1.478 * s, 0.811, -0.095)
      group.add(d)
    }
  }
  return group
}
