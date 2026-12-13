import { Float32BufferAttribute } from 'three'
import type { Circuit } from '../../shared/circuit.ts'
import { Batch, TAU, paintMaterial, type Ink } from './kit.ts'
import { bark, gold, iron, ivory, navy, silver, wood } from './set.ts'

const orange = '#ff7c10',
  ice = '#57ffff',
  rubber = '#192134'

// Each section joins two exact rail endpoints. On the inside of a bend
// the shorter rail also has a different pitch as it comes off the bridge.
function rails(b: Batch, c: Circuit, start: number, end: number, side: number, inside: boolean) {
  const metal = c.index === 1
  const count = Math.ceil((end - start) / 1.72)
  const joint = (i: number) => {
    const s = start + ((end - start) * i) / count
    const fork = c.forkAt(s)
    if (inside && (!fork || fork.inner < 0.82)) return
    const x = side * (inside ? fork!.inner - 0.43 : c.outer(s) + 0.45)
    return c.position(s, x, 0.72)
  }
  let a = joint(0)
  for (let i = 1; i <= count; i++) {
    const p = joint(i)
    if (a && p) {
      const n = a.clone().lerp(p, 0.5)
      const dir = p.clone().sub(a)
      const slope = Math.asin(dir.clone().normalize().dot(n.clone().normalize()))
      const len = dir.length() + 0.08
      b.at(n, n.clone().normalize(), dir)
      if (metal) {
        b.box(navy, [0, -0.226, 0], [0.63, 1.46, len], [slope, 0, 0])
        b.box(inside ? (i % 4 < 2 ? ivory : orange) : orange, [0, 0.557, 0], [0.596, 0.164, len], [slope, 0, 0])
        if (i % 3 === 0) b.box(ice, [0, 0.663, 0], [0.34, 0.076, 0.35], [slope, 0, 0])
      } else {
        b.box(wood, [0, 0.211, 0], [0.321, 0.312, len], [slope, 0, 0])
        b.box(bark, [0, -0.29, 0], [0.236, 0.213, len], [slope, 0, 0])
      }
      if (i % 2 === 0) {
        b.at(p, p.clone().normalize(), dir)
        b.cylinder(metal ? iron : bark, [0, -0.48, 0], 0.218, 0.247, 1.94, undefined, 7)
        if (!metal) b.cylinder(inside ? '#ff5995' : '#ffc041', [0, 0.533, 0], 0.239, 0.236, 0.182, undefined, 7)
      }
    }
    a = p
  }
}

// Big ducted fans face the overhead camera, with a high-contrast striped rim.
function turbine(b: Batch, blades: Batch) {
  blades.root.copy(b.root)
  b.cylinder(navy, [0, -0.15, 0], 1, 1.01, 0.48, undefined, 24)
  b.cylinder(rubber, [0, 0.111, 0], 0.917, 0.92, 0.15, undefined, 24)
  b.ring(orange, [0, 0.184, 0], 0.931, 0.096, [Math.PI / 2, 0, 0])
  b.ring(ice, [0, 0.233, 0], 0.788, 0.028, [Math.PI / 2, 0, 0])
  for (let i = 0; i < 12; i++) {
    const angle = (TAU * i) / 12
    blades.local([0, 0, 0], [0, angle, 0], 1, () => {
      blades.box(i % 2 ? silver : ivory, [0.075, 0.248, 0.453], [0.172, 0.084, 0.557], [0, 0.248, 0.5])
    })
    if (i % 2 === 0)
      b.box(navy, [Math.sin(angle) * 0.93, 0.202, Math.cos(angle) * 0.93], [0.18, 0.221, 0.232], [0, angle, 0])
  }
  b.cylinder(orange, [0, 0.309, 0], 0.181, 0.296, 0.256, undefined, 12)
  b.cylinder(ivory, [0, 0.449, 0], 0.109, 0.109, 0.054, undefined, 8)
}

// Every rotor axis passes through the planet's origin. Rotate all the blades
// in one draw call and leave the housings stationary.
function rotors(blades: Batch, axes: number[], time: { value: number }) {
  const material = paintMaterial(true)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.spinTime = time
    shader.vertexShader =
      `
      uniform float spinTime;
      attribute vec3 rotor;
      vec3 spinBlade(vec3 v) {
        vec3 axis = normalize(rotor);
        float angle = spinTime * length(rotor);
        return v*cos(angle) + cross(axis,v)*sin(angle) + axis*dot(v,axis)*(1.-cos(angle));
      }
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nobjectNormal = spinBlade(objectNormal);',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = spinBlade(transformed);')
  }
  const mesh = blades.mesh(material, false)
  mesh.geometry.setAttribute('rotor', new Float32BufferAttribute(axes, 3))
  return mesh
}

function mushroom(b: Batch, color: Ink) {
  b.cylinder('#ffe0a5', [0, 0.41, 0], 0.224, 0.356, 1.16, undefined, 8)
  b.ball('#ffd69c', [0, 0.968, 0], [0.96, 0.27, 0.975])
  b.ball(color, [0, 1.159, 0], [1, 0.611, 1], undefined, 12)
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    b.ball(ivory, [0.654 * Math.cos(a), 1.573, 0.654 * Math.sin(a)], [0.169, 0.124, 0.17], undefined, 7)
  }
  b.ball(ivory, [0, 1.77, 0], [0.238, 0.063, 0.238], undefined, 7)
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5
    b.rock(
      i % 2 ? '#26ac4f' : '#a7df32',
      [0.45 * Math.sin(a), 0.08, 0.45 * Math.cos(a)],
      [0.289, 0.2, 0.566],
      [-0.24, a, 0],
    )
  }
}

export function buildForks(c: Circuit, time: { value: number }) {
  const b = new Batch(),
    blades = new Batch()
  const axes: number[] = []
  for (const fork of c.forks) {
    const { start, end } = fork
    for (const side of [-1, 1]) {
      // Overlap the last ordinary guardrail at the edge of the split.
      rails(b, c, start - 2.25, end + 2.25, side, false)
      rails(b, c, start, end, side, true)
    }
    const midpoint = (start + end) / 2
    const place = (s: number, x: number, size: number) => {
      const p = c.position(s, x)
      b.at(p, p.clone().normalize(), c.frame(s).ahead, size)
    }
    if (c.index === 1) {
      for (const [d, size] of [
        [-12, 3.61],
        [0, 5.44],
        [12, 3.61],
      ]) {
        place(midpoint + d, 0, size)
        turbine(b, blades)
        const axis = c.frame(midpoint + d).n.multiplyScalar(d ? 2.461 : -1.283)
        while (axes.length < blades.vertices.length) axes.push(axis.x, axis.y, axis.z)
      }
      // Shock-absorbing tyres protect both noses of the triangular divider.
      for (const s of [start + 9, end - 9]) {
        place(s, 0, 1)
        for (let i = 0; i < 3; i++)
          b.ring(i === 1 ? gold : rubber, [0, i * 0.46 + 0.105, 0], 0.556, 0.272, [Math.PI / 2, 0, 0], 12)
      }
    } else {
      for (let i = -4; i <= 4; i++) {
        const s = midpoint + i * 6.56
        const room = c.forkAt(s)!.inner - 1.01
        const size = Math.min(room * 0.83, i % 2 ? 1.5 : 2.11)
        if (size < 0.34) continue
        place(s, (i % 2 ? -1 : 1) * (room - size) * 0.72, size)
        mushroom(b, i % 3 ? '#ff3657' : '#ff9b16')
        if (room > 2.55) {
          place(s + 0.64, (i % 2 ? 1 : -1) * 1.93, 0.74)
          mushroom(b, '#df58ed')
        }
      }
    }
  }
  const mesh = b.mesh()
  if (axes.length) mesh.add(rotors(blades, axes, time))
  return mesh
}
