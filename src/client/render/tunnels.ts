import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshPhongMaterial } from 'three'
import { randomStream } from '../../shared/data.ts'
import { type Stage, iron, ivory, navy, bark } from './set.ts'
import { tunnel } from './sections.ts'
import type { Triple } from './kit.ts'

/** Sweep the lining, pillars and lamps along the same banked road as the cars.
 * Pinewood has a stone vault, Lunar Drift an illuminated glass pressure tube. */
export function buildTunnels(stage: Stage) {
  const { c, b } = stage,
    bore = tunnel(c)
  if (!bore) return
  const { center, half } = bore
  if (c.index === 8) return monacoGallery(stage, center, half)
  const moon = c.index === 4,
    radius = c.gate + (moon ? 1.1 : 1.32)
  const panels = 14
  const random = randomStream(761)
  const glass = new Color('#46ffff').multiplyScalar(2.27)
  const plum = '#402270',
    slate = '#626176'
  const gold = new Color('#ffd944').multiplyScalar(2.51)
  function path(d: number, i: number, outset = 0): Triple {
    const t = Math.PI * Math.min(1, Math.max(0, i / panels))
    const x = (radius + outset) * Math.cos(t)
    const y = i < 0 || i > panels ? -1.3 : 2.34 + (radius * 0.72 + outset) * Math.sin(t)
    return c.position(center + d, x, y).toArray() as Triple
  }
  const verts: number[] = [],
    uvs: number[] = [],
    triangles: number[] = []
  for (let d = -half; d <= half; d++) {
    for (let i = -1; i <= panels + 1; i++) {
      const j = verts.length / 3,
        k = j - panels - 3
      verts.push(...path(d, i))
      uvs.push(d, i)
      if (i >= 0 && d > -half) triangles.push(k - 1, j - 1, j, j, k, k - 1)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(verts, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const m = new MeshPhongMaterial({
    color: moon ? '#35bfff' : '#524657',
    shininess: moon ? 98 : 12,
    side: DoubleSide,
    transparent: moon,
    depthWrite: !moon,
    opacity: moon ? 0.305 : 1,
    specular: moon ? 0xafefff : 0x141222,
  })
  if (moon) {
    m.customProgramCacheKey = () => 'lunar-shield'
    m.onBeforeCompile = (shader) => {
      shader.uniforms.tPulse = stage.land.time
      shader.vertexShader =
        'varying vec2 vTube;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTube = uv;')
      shader.fragmentShader =
        'uniform float tPulse; varying vec2 vTube;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float ring = pow(max(0.,cos(.53*vTube.x-tPulse*4.2)), 18.);
        float ribs = 1.-smoothstep(.03,.065,abs(fract(vTube.y+.5)-.5));
        outgoingLight += vec3(.03,.98,1.)*(ring*.67+ribs*.72);
        diffuseColor.a += ring*.22 + ribs*.16;
        #include <opaque_fragment>`,
        )
    }
  }
  const lining = new Mesh(g, m)
  lining.castShadow = !moon
  lining.receiveShadow = true
  stage.root.add(lining)
  b.root.identity()
  for (let d = -half; d <= half; d += 4) {
    const end = Math.abs(d) === half
    for (let j = -1; j <= panels; j++) {
      const a = path(d, j),
        z = path(d, j + 1)
      b.rod(moon ? plum : end ? (j % 2 ? '#b2b0af' : '#969399') : slate, a, z, end ? 0.88 : 0.31, 8)
      if (end || moon) {
        const color = moon ? (end ? glass : '#ac5cfe') : gold
        const p = d + (d < 0 ? -1 : 1) * (end ? 0.85 : 0.291)
        b.rod(color, path(p, j), path(p, j + 1), end ? 0.207 : 0.106, 8)
      }
    }
    for (const side of [-1, 1]) {
      const x = (radius + 0.08) * side
      const n = stage.along(center + d, x)
      stage.protect(n, moon ? 2.15 : 4.07)
      b.box(moon ? navy : iron, [0, 0.85, 0], [1.36, 3.58, 1.29])
      b.box(moon ? glass : gold, [-0.72 * side, 1.91, 0], [0.227, 0.54, 1.17])
      if (end) {
        for (let j = 0; j < 5; j++)
          b.box(j % 2 ? navy : moon ? ivory : '#ffb61c', [0, j * 0.493 + 0.13, 0], [1.62, 0.51, 2.14])
      }
      b.root.identity()
    }
  }
  // Long guide lights can be seen from either portal.
  for (const i of [1, panels - 1]) {
    for (let d = -half; d < half; d += 2)
      b.rod(moon ? glass : gold, path(d, i, -0.25), path(d + 1.65, i, -0.25), 0.134)
  }
  if (moon) return
  for (let d = -half + 3; d < half; d += 3.75) {
    for (const side of [-1, 1]) {
      const x = (radius + 2.83) * side
      stage.along(center + d, x)
      b.rock(
        random() < 0.56 ? '#706369' : '#877576',
        [0, 3.9, 0],
        [3.1, 5.6 + random() * 2.6, 3.21],
        [0.142, 0.279, 0.121],
        1,
        0.52,
      )
    }
    stage.along(center + d, 0)
    b.rock(slate, [0, 8.05, 0], [10.2, 3.17, 3.79], [0, 0.031, 0], 1, 0.39)
    b.rock('#8fa33b', [0, 9.45, 0], [9.38, 2.77, 3.22], [0, 0, 0.069], 1, 0.43)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 4.07
      b.local(
        [x, 10.7 - x * x * 0.035, random() - 0.5],
        [0, random() * 2, 0.16 * random() - 0.08],
        0.61 + random() * 0.64,
        () => {
          b.cylinder(bark, [0, 0.78, 0], 0.23, 0.36, 3.26)
          b.cylinder('#244c41', [0, 2.7, 0], 0.16, 1.58, 3.57, undefined, 7, 0.39)
          b.cylinder(
            ['#f67727', '#377846', '#ffa924'][Math.floor(random() * 3)],
            [0, 3.67, 0],
            0.09,
            1.22,
            3.43,
            undefined,
            7,
            0.36,
          )
        },
      )
    }
  }
  stage.flush()
}

// The harbour side of Monaco's tunnel is an open-sided gallery. Two low
// parapets and a row of planters form the promenade above the covered road.
function monacoGallery(stage: Stage, center: number, half: number) {
  const { c, b } = stage
  const reach = c.gate + 0.94
  const lamp = new Color('#fff3b8').multiplyScalar(2.6)
  const shell = '#ffdbab'
  const dark = '#254260'
  const red = '#e93041'
  const step = 1.6
  for (let i = 0; i < Math.round((2 * half) / step); i++) {
    const d = center - half + (i + 0.5) * step
    const f = c.frame(d)
    const last = i === 0 || i === Math.round((2 * half) / step) - 1
    for (const side of [-1, 1]) {
      const k = 1 - side * f.k * reach
      const n = stage.along(d, reach * side)
      stage.protect(n, 1.35)
      b.box(ivory, [0, 5.38, 0], [0.77, 1.12, step * 1.22 * k])
      b.box(last ? red : dark, [0, 6.03, 0], [0.82, 0.26, step * 1.21 * k])
      if (i % 3 === 0 || last) {
        b.box(shell, [0, 2.1, 0], [0.91, 5.94, 0.89])
        b.box(ivory, [0, 4.28, 0], [1.06, 1.19, 1.13])
        b.box(last ? red : dark, [0, 0.87, 0], [1.12, 1.75, 1.01])
      }
      if (i % 5 === 2) {
        b.box(shell, [-side * 0.82, 5.8, 0], [1.02, 0.7, 2.27])
        b.rock(i % 2 === 0 ? '#31874a' : '#50a448', [-side * 0.82, 6.27, 0], [0.62, 0.56, 1.35], undefined, 1)
      }
      stage.along(d, reach * side * 0.5)
      const l = step * 1.24 * (1 - side * f.k * reach * 0.5)
      b.box(last ? red : shell, [0, 5.22, 0], [reach * 1.15, 0.81, l])
      b.box(i % 4 === 1 ? '#d39269' : '#e59f75', [0, 5.64, 0], [reach * 1.098, 0.1, l])
      b.box(lamp, [0, 4.78, 0], [0.24, 0.2, l])
      if (last) b.box(ivory, [0, 4.94, 0], [reach * 1.15, 0.29, l + 0.05])
    }
  }
  // The terrace doubles as a visual landmark when the street disappears.
  // A central tiled pool and its shade umbrellas are visible from orbit.
  stage.along(center, 0)
  b.box(ivory, [0, 5.75, 0], [8.63, 0.72, 15.27], undefined, 0.28)
  b.box('#16b2ca', [0, 6.12, 0], [7.52, 0.12, 14.22])
  b.box('#17dce2', [0, 6.19, 0], [7.06, 0.05, 13.79])
  for (const [x, z] of [
    [1.81, 3.11],
    [-1.43, -2.17],
  ]) {
    b.ring(x < 0 ? red : '#ffce1a', [x, 6.43, z], 0.81, 0.253, [Math.PI / 2, 0, 0])
    for (const sign of [-1, 1]) b.box(ivory, [x + 0.8 * sign, 6.48, z], [0.52, 0.42, 0.41], undefined, 0.17)
  }
  for (let i = 0; i < 9; i++) {
    b.box(
      '#85ffff',
      [(i % 3) * 2.2 - 2.4, 6.224, i * 1.38 - 5.54],
      [0.65 + i * 0.054, 0.025, 0.13],
      [0, 0.12, 0],
    )
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const d = side * (11.5 + j * 7.15)
      const x = (j % 2 ? 1 : -1) * 2.58
      const ink = (j + side + 1) % 2 ? red : '#1e9cbb'
      stage.along(center + d, x)
      b.cylinder(ivory, [0, 6.68, 0], 0.088, 0.088, 2.55)
      b.cylinder(ink, [0, 7.91, 0], 0.2, 1.93, 0.72, undefined, 12)
      b.cylinder(ivory, [0, 8.115, 0], 0.19, 0.88, 0.35, undefined, 12)
      b.ball(ink, [0, 8.34, 0], [0.17, 0.17, 0.17])
      for (const sign of [-1, 1]) {
        stage.along(center + d + sign * 1.45, -x)
        b.box(ivory, [0, 5.89, 0], [3.55, 0.39, 1.32], undefined, 0.12)
        b.box(ink, [0, 6.12, 0], [2.61, 0.18, 1.09])
        b.box(ivory, [Math.sign(x) * 1.26, 6.37, 0], [1.32, 0.26, 1.23], [0, 0, 0.46 * Math.sign(x)])
      }
    }
  }
  stage.flush()
}
