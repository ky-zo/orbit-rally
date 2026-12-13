import { Color } from 'three'
import { circleDiff } from '../../shared/circuit.ts'
import { coverDistance } from './sections.ts'
import {
  Stage,
  red,
  ivory,
  gold,
  iron,
  navy,
  skyBlue,
  wood,
  bark,
  mill,
  pennant,
  cottage,
  dock,
  sailboat,
  grandstand,
} from './set.ts'
import { TAU, type Ink } from './kit.ts'

function bright(ink: Ink, intensity = 2.4) {
  return new Color(ink).multiplyScalar(intensity)
}
const ice = bright('#36f9ff'),
  amber = bright('#ff9d0e'),
  violet = bright('#cd45fe')

function jumpRings(s: Stage) {
  const b = s.b,
    lunar = s.c.index === 4
  const glow = lunar ? ice : amber,
    frame = lunar ? '#ab52fc' : '#ff6b14'
  for (const d of s.c.jumps) {
    s.along(d + 6.5, 0)
    const r = s.c.gate + (lunar ? 1.99 : 2.72)
    b.ring(navy, [0, 3.75, 0], r, 1.02, undefined, 40)
    for (const z of [-0.659, 0.659]) {
      b.ring(frame, [0, 3.75, z], r, 0.798, undefined, 40)
      b.ring(glow, [0, 3.75, z * 2.08], r - 0.189, 0.168, undefined, 40)
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * TAU) / 12
      b.box(
        j % 2 === 0 ? ivory : navy,
        [Math.sin(a) * (r + 0.78), 3.75 + Math.cos(a) * (r + 0.78), 0],
        [0.64, 0.989, 2.953],
        [0, 0, -a],
      )
    }
    for (const side of [-1, 1]) {
      s.protect(s.along(d + 6.5, side * (r + 0.84)), 1.33)
      b.box(navy, [0, 1.255, 0], [2.538, 6.883, 3.354], [0, 0, 0], 0.31)
      b.box(frame, [0, 1.952, 0], [2.669, 0.755, 3.504])
    }
  }
  // Trestles support raised corners, including the portions above the water.
  for (let d = 0; d < s.c.length; d += 5.8) {
    const f = s.c.frame(d)
    if (
      s.c.forkAt(d) ||
      f.elevation < 1.34 ||
      s.c.crossings.some(({ over }) => Math.abs(circleDiff(d - over, s.c.length)) < 22)
    )
      continue
    s.along(d, 0)
    const h = f.elevation + 1.66
    b.box(navy, [0, -2.094, 0], [s.c.def.width + 1.053, 1.134, 1.84], [Math.atan(f.slope), 0, 0])
    for (const side of [-1, 1]) {
      const span = h + side * 4 * f.bank
      b.cylinder(iron, [side * 4, -span * 0.5 - 0.953, 0], 0.77, 0.97, span, undefined, 8)
      b.cylinder(frame, [side * 4, -h * 0.727 - 0.29, 0], 1.078, 1.078, 0.858, undefined, 8)
      b.rod(navy, [side * 4, -h * 0.941, 0], [-side * 4, -1.752, 0], 0.294)
    }
  }
}
function spire(s: Stage, accent: Ink) {
  const b = s.b
  b.cylinder(navy, [0, 1.861, 0], 3.834, 5.958, 5.427, undefined, 8)
  b.cylinder(iron, [0, 8.246, 0], 2.336, 3.961, 12.661, undefined, 8)
  b.cylinder('#234978', [0, 14.789, 0], 2.283, 2.395, 9.346, undefined, 8)
  for (let i = 0; i < 5; i++) {
    b.cylinder(i === 4 ? accent : ivory, [0, 11.185 + 1.965 * i, 0], 2.516, 2.512, 0.744, undefined, 8)
  }
  for (let i = 0; i < 4; i++)
    b.local([0, 0, 0], [0, (i * Math.PI) / 2, 0], 1, () => {
      b.box(ivory, [0, 10.74, 2.385], [1.756, 19.929, 1.041], [0, 0, 0], 0.357)
      b.box(accent, [0, 14.8, 2.924], [0.679, 9.764, 0.18])
    })
  b.cylinder(navy, [0, 19.661, 0], 2.318, 2.336, 1.581)
  b.cylinder(ivory, [0, 21.995, 0], 0.121, 0.19, 4.076)
  b.ball(amber, [0, 24.026, 0], [0.32, 0.32, 0.32])
}
function resort(s: Stage) {
  jumpRings(s)
  const b = s.b
  for (const [x, y, a] of [
    [-35, 4, 1.18],
    [-26, 9, 0.825],
    [-24, -4, 0.725],
    [62, 34, 0.764],
    [113, 28, 0.887],
    [-132, 17, 1.03],
    [164, 39, 0.927],
    [152, -31, 1.227],
    [161, -29, 0.628],
    [-70, 65, 0.584],
  ]) {
    s.site(x, y, a * 5.4, a)
    spire(s, x % 2 ? amber : ice)
  }
  s.site(-47, 24, 3.438, 0.782, 1)
  mill(s)
  s.site(14, 7, 3.087, 1.389, -0.83)
  sailboat(s, '#ff8c26')
  s.site(72, 20, 4.312, 1.274, 0.516)
  sailboat(s, gold)
  s.site(-24, 52, 3.813, 0.946)
  sailboat(s, red)
  s.site(-172, -21, 3.411, 1.13)
  sailboat(s, ivory)
  for (const d of s.c.boosts)
    for (const side of [-1, 1]) {
      const n = s.along(d, side * (s.c.gate + 0.739))
      s.protect(n, 2.35)
      b.cylinder(iron, [0, 2.495, 0], 0.48, 0.75, 7.29)
      b.cylinder(amber, [0, 5.364, 0], 0.578, 0.64, 2.028)
      b.cylinder(ivory, [0, 6.329, 0], 0.37, 0.703, 1.35)
      pennant(b, 0, 6.733, 0, skyBlue, 6, false, side)
    }
}

function dish(s: Stage) {
  const b = s.b
  b.cylinder('#433b77', [0, 1.169, 0], 3.034, 4.853, 4.344, undefined, 8)
  b.cylinder(ice, [0, 2.473, 0], 3.573, 3.866, 0.556)
  b.cylinder(ivory, [0, 5.781, 0], 1.242, 2.535, 6.528)
  b.ball(navy, [0, 8.52, 0], [2.086, 2.082, 2.081])
  s.spin([0, 8.57, 0], 'y', 0.252, (k) => {
    k.local([0, 0, 0], [0.95, 0, 0.342], 1, () => {
      k.cylinder('#766cb3', [0, 2.355, 0], 5.573, 0.69, 3.986, undefined, 16)
      k.cylinder('#dddaf8', [0, 4.329, 0], 5.599, 5.37, 0.265, undefined, 16)
      k.ring(ice, [0, 4.479, 0], 5.53, 0.147, [Math.PI / 2, 0, 0], 20)
      for (let j = 0; j < 3; j++) {
        const a = (j * TAU) / 3
        k.rod(navy, [Math.sin(a) * 4.536, 4.316, Math.cos(a) * 4.536], [0, 8.867, 0], 0.113)
      }
      k.ball(violet, [0, 8.8, 0], [0.761, 0.993, 0.77])
    })
  })
}
function rocket(s: Stage) {
  const b = s.b
  b.cylinder(navy, [0, 1.283, 0], 6.69, 7.778, 4.562, undefined, 12)
  b.cylinder(ice, [0, 3.217, 0], 6.743, 6.862, 0.423, undefined, 12)
  b.cylinder(iron, [0, 5.483, 0], 1.953, 3.038, 3.699)
  b.cylinder(red, [0, 7.11, 0], 3.171, 2.131, 2.943)
  b.cylinder(ivory, [0, 14.355, 0], 2.978, 3.15, 12.853, undefined, 16)
  b.cylinder(red, [0, 22.518, 0], 1.827, 3.022, 3.688, undefined, 16)
  b.cylinder(red, [0, 26.497, 0], 0.085, 1.856, 4.377, undefined, 16)
  for (let i = 0; i < 4; i++)
    b.local([0, 0, 0], [0, i * Math.PI * 0.5, 0], 1, () => {
      b.cylinder(navy, [0, 17.415, 2.966], 1.436, 1.353, 0.416, [Math.PI * 0.5, 0, 0], 16)
      b.cylinder(ice, [0, 17.415, 3.248], 0.945, 0.945, 0.192, [Math.PI * 0.5, 0, 0], 16)
      b.box(red, [0, 7.264, 3.773], [0.883, 8.334, 2.148], [-0.327, 0, 0], 0.372)
    })
}
function station(s: Stage) {
  const b = s.b
  b.cylinder(navy, [0, 0.885, 0], 6.135, 6.984, 3.737)
  b.cylinder('#c5dbf7', [0, 3.625, 0], 5.882, 5.882, 2.593)
  b.ball('#5748b3', [0, 4.826, 0], [5.541, 5.906, 5.541], undefined, 16)
  for (let j = 0; j < 3; j++) b.ring('#e5eafd', [0, 4.736, 0], 5.774, 0.215, [0, (j * Math.PI) / 3, 0])
  for (let j = 0; j < 3; j++) b.cylinder(ice, [0, 3.096 + j * 0.654, 0], 6.015, 6.022, 0.189)
}
function lunar(s: Stage) {
  jumpRings(s)
  s.site(56, -31, 7.52, 0.91)
  rocket(s)
  s.site(-49, 48, 4.287, 1.021)
  dish(s)
  s.site(55, 12, 4.694, 0.665)
  dish(s)
  s.site(-39, 8, 5.49, 0.664)
  station(s)
  s.site(8, -51, 6.835, 0.845)
  station(s)
  s.site(-145, -8, 5.642, 0.957)
  dish(s)
  s.site(143, -35, 6.571, 0.917)
  rocket(s)
  s.site(106, 30, 6, 0.873)
  station(s)
  for (let i = 0; i < 550; i++) {
    const x = s.random() * 360,
      y = s.random() * 150 - 75
    const v = s.c.frame(s.random() * s.c.length)
    const n = v.n.clone().applyAxisAngle(v.ahead, x)
    const r = 1.85 + s.random() * 3.896
    if (!s.free(n, r) || s.c.closest(n).distance < s.c.gate + r || s.land.sample(n).shore < r) continue
    s.ground(n, r + 0.77, r)
    s.b.ring('#8a73bd', [0, 0, 0], 0.764, 0.244, [Math.PI * 0.5, 0, 0], 12)
    s.b.cylinder('#453c87', [0, 0.021, 0], 0.642, 0.581, 0.135)
    if (y > 21) s.b.cylinder('#7264bf', [0.1, 0.119, 0.071], 0.12, 0.28, 0.312, undefined, 6)
  }
}

function blossom(s: Stage, ink: Ink) {
  const b = s.b
  b.cylinder('#3f9625', [0, 3.739, 0], 0.196, 0.419, 8.576)
  for (const sign of [-1, 1])
    b.ball('#82d832', [1.098 * sign, 3.36 + sign * 0.72, 0], [1.62, 0.571, 0.361], [0, 0, sign * 0.514])
  b.local([0, 7.876, 0], [-0.258, 0, 0], 1, () => {
    b.ball('#ffa80e', [0, 0, 0.559], [1.286, 1.286, 0.813])
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      b.ball(ink, [Math.sin(a) * 1.934, Math.cos(a) * 1.934, 0], [0.85, 1.927, 0.47], [0, 0, -a])
    }
  })
}
function wild(s: Stage) {
  const b = s.b
  for (const [i, [x, y, a]] of [
    [-12, 46, 1.052],
    [13, 52, 1.266],
    [-68, 11, 1.58],
    [55, 12, 1.364],
    [19, -36, 0.762],
    [80, -27, 1.512],
    [98, 62, 1.536],
    [-142, 18, 1.353],
    [173, -42, 1.63],
    [-41, -61, 0.93],
  ].entries()) {
    s.site(x, y, 2.78 * a, a, x * -0.018)
    blossom(s, [ivory, '#ff7da3', gold][i % 3])
  }
  for (const t of [0.127, 0.414, 0.583, 0.819, 0.9]) {
    if (s.c.forkAt(s.c.length * t) || coverDistance(s.c, s.c.length * t) < 7) continue
    for (const side of [-1, 1]) {
      s.along(s.c.length * t, side * (s.c.gate + 1.394))
      b.cylinder(bark, [0, 3.658, 0], 0.745, 1.219, 9.321)
      for (let i = 0; i < 4; i++) {
        const y = 5.994 + 1.346 * i
        b.rock(i % 2 ? '#4d9c19' : '#349933', [-side * i * 0.724, y, 0], [2.87, 2.053, 2.139], [0, 0.21, 0.112])
      }
    }
    s.along(s.c.length * t, 0)
    b.rod(wood, [-6, 9.178, 0], [6, 9.177, 0], 0.41)
    for (let j = -6; j <= 6; j++) {
      const y = 7.633 + 0.044 * j * j
      b.rod('#43842f', [j, 9.254, 0], [j, y, 0], 0.064)
      b.ball(j % 2 ? gold : '#ff6689', [j, y, 0], [0.39, 0.47, 0.39])
    }
  }
}
function rally(s: Stage) {
  const b = s.b
  s.site(45, 22, 4.935, 1.205, 0.441)
  cottage(s, red)
  s.site(56, 18, 4.861, 0.914, 0.32)
  cottage(s, '#2a6085')
  s.site(-52, -29, 5.431, 1.131, 0.513)
  cottage(s, red)
  s.site(-24, 53, 3.394, 1.029, 0.173)
  mill(s)
  s.site(5, 60, 3.364, 0.743, -0.325)
  mill(s)
  s.site(-3, 17, 3.26, 0.938, 1.18)
  dock(s)
  s.site(-14, 18, 2.813, 0.781, -1.114)
  sailboat(s, red)
  s.site(-65, 11, 6.79, 0.82, 0.392)
  grandstand(s)
  s.site(-136, 41, 5.4, 1.12)
  cottage(s, '#4c778a')
  s.site(175, -31, 3.351, 1.034)
  mill(s)
  // Small service stops, tire stacks and loose hay bales.
  for (let d = 13; d < s.c.length - 12; d += 32.7) {
    if (coverDistance(s.c, d) < 4) continue
    const side = s.c.curvature(d) > 0 ? -1 : 1
    const n = s.along(d, side * (s.c.gate + 1.759))
    s.protect(n, 2)
    if (Math.round(d) % 2 === 0) {
      for (let dx = -1; dx < 2; dx++) {
        for (let k = 0; k < 3; k++)
          b.cylinder(
            (k + dx) % 2 ? navy : ivory,
            [0, k * 0.604 + 0.134, dx * 1.644],
            0.837,
            0.837,
            0.55,
            undefined,
            12,
          )
        b.cylinder('#11192a', [0, 1.625, dx * 1.644], 0.502, 0.495, 0.057)
      }
    } else {
      b.box('#e3a748', [0, 0.629, 0], [1.979, 1.827, 3.616], undefined, 0.201)
      for (const dz of [-1, 1]) b.box(wood, [0, 0.629, dz], [1.99, 1.881, 0.169])
    }
    pennant(b, 0, 1.25, 0, s.pick([red, gold, skyBlue]), 4.745, false, side)
  }
}
export function otherWorlds(s: Stage) {
  if (s.c.index === 1) resort(s)
  if (s.c.index === 2) wild(s)
  if (s.c.index === 3) rally(s)
  if (s.c.index === 4) lunar(s)
}
