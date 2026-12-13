import { gpRoad } from './gp-road.ts'
import { coastalScenery } from './coastal.ts'
import { forestGP } from './forest-gp.ts'
import { buildTunnels } from './tunnels.ts'
import { buildBridges } from './bridges.ts'
import { otherWorlds } from './landmarks.ts'
import { RADIUS } from '../../shared/data.ts'
import { polar, lateral } from '../../shared/circuit.ts'
import {
  ivory,
  red,
  skyBlue,
  gold,
  navy,
  iron,
  silver,
  wood,
  bark,
  Stage,
  grandstand,
  mill,
  lighthouse,
  cottage,
  sailboat,
  dock,
  ferris,
  pennant,
} from './set.ts'
import { TAU, V, Y, type Ink } from './kit.ts'
import type { Landscape } from './land.ts'

function pine(s: Stage, color: Ink) {
  const b = s.b
  b.cylinder(bark, [0, 0.964, 0], 0.222, 0.396, 2.92, undefined, 6)
  b.cylinder('#195e43', [0, 2.67, 0], 0.395, 2.099, 2.966, undefined, 9, 0.39)
  b.cylinder(color, [0, 3.857, 0], 0.244, 1.828, 2.942, undefined, 9, 0.48)
  b.cylinder(color, [0, 5.035, 0], 0.151, 1.424, 2.936, undefined, 9, 0.29)
}
function tree(s: Stage, color: Ink) {
  const b = s.b
  b.cylinder(bark, [0, 1.377, 0], 0.212, 0.426, 3.67, undefined, 6)
  b.rod(wood, [0, 1.76, 0], [1.29, 3.299, 0.334], 0.157)
  b.rock(color, [0.071, 4.091, 0], [2.427, 2.546, 2.299], [0.21, s.random() * 4, 0.186], 2, 0.43)
  b.rock(color, [1.546, 3.514, 0.403], [1.308, 1.517, 1.459], [0.16, 0.26, 0.31], 0, 0.43)
  b.rock(color, [-1.229, 3.49, -1.358], [1.517, 1.474, 1.428], [0.31, 0.17, 0.25], 0, 0.45)
}
function palm(s: Stage) {
  const b = s.b
  for (let i = 0; i < 6; i++)
    b.cylinder(
      i % 2 ? '#b56d3b' : '#d6884d',
      [0.14 * i, 0.65 * i, 0],
      0.412 - 0.022 * i,
      0.325 - 0.009 * i,
      0.81,
      [0, 0, -0.186],
      8,
    )
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + 0.125 * s.random()
    b.local([0.733, 3.744, 0], [0, angle, 0.018], [1, 0.73 + 0.41 * s.random(), 1], () => {
      const c = s.pick(['#1c9c45', '#53c52f', '#479b28', '#89d936'])
      b.rock(c, [1.453, 0.493, 0], [1.986, 0.305, 0.711], [0, 0, 0.217], 1)
      b.rock(c, [2.938, 0.242, 0], [1.129, 0.188, 0.503], [0, 0, -0.756], 1)
    })
  }
  b.ball(wood, [0.699, 3.68, 0.649], [0.46, 0.54, 0.459], undefined, 6)
}
function toadstool(s: Stage, color: Ink) {
  const b = s.b
  b.cylinder('#ffe4bc', [0, 2.079, 0], 0.717, 1.268, 5.01)
  b.ball('#ffc88d', [0, 4.327, 0], [3.496, 0.843, 3.56])
  b.ball(color, [0, 5.038, 0], [3.574, 2.223, 3.574], undefined, 12, 0.31)
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6
    b.ball(ivory, [Math.cos(a) * 2.521, 6.495, Math.sin(a) * 2.521], [0.569, 0.378, 0.57], undefined, 7)
  }
  b.ball(ivory, [0.024, 7.203, 0.36], [0.926, 0.196, 0.87])
}
function peak(s: Stage, snow = true) {
  const b = s.b
  const ink = s.pick(['#7c8191', '#7a889a', '#83879b', '#9d8e87'])
  b.rock('#62984a', [0, 1.039, 0], [8.652, 4.314, 8.595], [0, 0.184, 0.089], 0)
  b.cylinder(ink, [0, 5.918, 0], 1.044, 7.82, 15.178, undefined, 7, 0.49)
  b.cylinder(snow ? '#f9ffff' : '#80bd32', [0, 12.411, 0], 0.38, 3.137, 5.864, undefined, 7, 0.21)
  if (snow)
    for (let i = 0; i < 7; i++) {
      const d = (i * TAU) / 7
      b.rock(
        '#e2f4ff',
        [Math.sin(d) * 2.861, 9.801, Math.cos(d) * 2.861],
        [0.899, 1.484, 0.841],
        [0, d, 0.015],
        1,
      )
    }
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7
    b.rock(
      ink,
      [Math.sin(a) * 4.93, 1.78, Math.cos(a) * 4.93],
      [3.204, 3.8 + s.random() * 2, 2.375],
      [0.133, a, 0.263],
      0,
    )
  }
}
export function startingGate(s: Stage) {
  const b = s.b,
    world = s.c.index
  const accent = s.c.def.accent
  s.along(0.06, 0)
  const w = s.c.gate + 0.452
  const body = world === 2 || world === 3 ? wood : navy
  for (const sign of [-1, 1]) {
    const x = w * sign
    b.box(body, [x, 2.861, 0], [0.709, 6.318, 0.79])
    b.box(ivory, [x, 0.948, 0], [1.201, 2.416, 1.579])
    b.box(accent, [x, 1.158, 0], [1.232, 0.756, 1.594])
    b.box(accent, [x, 3.717, 0], [0.978, 3.713, 1.126])
    b.box(ivory, [x, 4.62, 0], [1.025, 0.55, 1.231])
    pennant(b, x, 5.843, 0, ivory, 4.518, true, sign)
    s.protect(lateral(s.c.frame(0), x), 1.61)
  }
  b.box(body, [0, 5.987, 0], [2 * w + 1.501, 1.559, 1.902], [0, 0, 0], 0.257)
  b.box(accent, [0, 6.758, 0], [2 * w + 1.595, 0.366, 2.109], [0, 0, 0], 0.157)
  for (let i = -2; i <= 2; i++) {
    b.box('#19233b', [i * 1.137, 5.369, 0.866], [1.011, 1.788, 0.659], [0, 0, 0], 0.144)
    for (const h of [5.122, 5.834])
      b.cylinder(
        h > 5.4 ? '#ff482c' : '#872a42',
        [i * 1.137, h, 1.235],
        0.332,
        0.332,
        0.152,
        [Math.PI * 0.5, 0, 0],
        12,
      )
  }
  for (const z of [-0.498, 0.498])
    for (let i = 0; i < 14; i++) {
      const x = (i - 6.5) * 1.006
      b.box((i + (z > 0 ? 1 : 0)) % 2 === 1 ? ivory : navy, [x, 6.996, z], [1.01, 0.067, 1.001])
    }
}

function rails(s: Stage) {
  const b = s.b,
    world = s.c.index
  const color = world === 4 ? '#64fffe' : world === 1 ? '#ff951c' : world === 2 || world === 3 ? wood : ivory
  for (const sign of [-1, 1]) {
    let was = false,
      chain = 0
    for (let d = 6; d < s.c.length - 6; d += 2.28) {
      const f = s.c.frame(d)
      const active = world === 1 || world === 4 || world === 8 || sign * f.k < -0.033 || f.elevation > 1.3
      if (!active || s.c.forks.some(({ start, end }) => d >= start - 1.1 && d <= end + 1.1)) {
        was = false
        chain = 0
        continue
      }
      const n = s.along(d, (s.c.gate + 0.448) * sign, -0.151)
      if (Math.abs(f.bank) > 0.05)
        b.at(
          n.clone().multiplyScalar(RADIUS + f.elevation + (s.c.gate + 0.448) * sign * f.bank - 0.151),
          n,
          f.ahead,
        )
      const stretch = (1 - (s.c.gate + 0.44) * sign * f.k) * (1 + f.elevation / RADIUS)
      const slope = f.slope + f.bankRate * (s.c.gate + 0.448) * sign
      const len = 2.386 * Math.hypot(stretch, slope),
        tilt = Math.atan2(slope, stretch)
      b.box(world === 2 || world === 3 ? bark : iron, [0, 0.528, 0], [0.272, 1.817, 0.302])
      if (world === 2 || world === 3) {
        b.box(color, [0, 0.969, 0], [0.335, 0.357, len], [tilt, 0, 0])
      } else {
        const bright = world === 1 || world === 4
        b.box(
          bright ? navy : world === 8 ? (chain % 13 < 3 ? red : silver) : chain % 6 < 3 ? color : red,
          [0, 0.751, 0],
          [0.647, 1.383, len],
          [tilt, 0, 0],
        )
        b.box(bright ? color : silver, [0, 1.442, 0], [0.531, 0.15, len], [tilt, 0, 0])
      }
      if ((!was || chain % 7 === 3) && sign * f.k < -0.036) {
        const side = sign > 0 ? 1 : -1
        b.box(navy, [0, 1.884, 0], [0.294, 2.992, 0.231])
        b.local([0, 2.935, 0], [0, -side * 0.974, 0], 1, () => {
          b.box('#273448', [0, 0, 0], [3.109, 1.943, 0.206])
          for (let i = -1; i <= 1; i += 2)
            for (const dy of [-1, 1])
              b.box(gold, [i * 0.64, dy * 0.356, 0.125], [0.932, 0.306, 0.054], [0, 0, side * dy * 0.773])
        })
      }
      if (chain % 2 === 0) s.protect(n, 0.599)
      chain++
      was = true
    }
  }
}
function sunshine(s: Stage) {
  s.site(-9, 17, 7.6, 0.91, 0.168)
  grandstand(s)
  s.site(66, 26, 6.3, 0.964)
  lighthouse(s)
  s.site(-57, 6, 7.77, 0.91, 1.429)
  ferris(s)
  s.site(-48, 49, 8.7, 1.095)
  peak(s)
  s.site(-31, 54, 5.65, 0.729)
  peak(s)
  s.site(-70, 44, 6.115, 0.72)
  peak(s)
  s.site(3, 58, 3.619, 0.797, 0.13)
  mill(s)
  s.site(33, 52, 3.218, 0.652, 0.27)
  mill(s)
  s.site(26, 22, 4.612, 0.895, -0.124)
  cottage(s, red)
  s.site(34, -28, 4.456, 1, 0.09)
  cottage(s, '#ec4b2c')
  s.site(4, -8, 2.564, 0.902, -0.982)
  sailboat(s, '#ff6229')
  s.site(-11, -9, 2.731, 0.876, 1.28)
  dock(s)
  s.site(69, 3, 3.762, 1.28, -0.31)
  sailboat(s, red)
  s.site(-73, -13, 3.4, 1.56, 0.931)
  sailboat(s, gold)
  s.site(14, -56, 3.7, 1.354, 0.882)
  sailboat(s, red)
  s.site(-33, -64, 3.7, 1.086, 0.585)
  sailboat(s, skyBlue)
  s.site(116, -47, 4.53, 0.844)
  mill(s)
  s.site(155, 41, 4.22, 0.939)
  lighthouse(s)
  s.site(-151, 25, 7.6, 1)
  peak(s)
  s.site(-170, 29, 7.6, 1.19)
  peak(s)
  s.site(-126, -24, 6.9, 0.766, 0.078)
  grandstand(s)
}
function forest(s: Stage) {
  const b = s.b,
    world = s.c.index,
    rnd = s.random
  const colors = [
    ['#359934', '#70c22c', '#209543', '#34b248', '#24893e', '#91cd29'],
    ['#16ab8d', '#00b89f', '#44cf74'],
    ['#45c243', '#96d830', '#35c963', '#64c320', '#d752a2', '#0ba361'],
    ['#f49314', '#dd501a', '#f8b61c', '#408848', '#286650', '#247750'],
    ['#6e77ed', '#de78f0', '#4252b7'],
    ['#1faf9e', '#126878', '#157154', '#4891bb'],
    [],
    ['#82c543', '#70af45', '#3f9949', '#46a75d'],
    ['#298246', '#288052', '#70a832', '#529f24'],
  ][world]
  const treeCount = [1780, 470, 3140, 3050, 700, 680, 0, 1120, 860][world]
  for (let i = 0; i < treeCount; i++) {
    const n = polar(rnd() * 360, Math.asin(rnd() * 2 - 1) * 57.29578)
    const nearest = s.c.closest(n),
      d = nearest.distance - s.c.outer(nearest.s)
    const { shore, height } = s.land.sample(n, nearest.distance, nearest.s)
    if (d < 1.516 || shore < 0.892) continue
    const scale = Math.min(0.49 + rnd() * 0.728, d * (world === 1 ? 0.267 : 0.393))
    if (!s.free(n, scale * 1.826)) continue
    const front = V(rnd(), rnd(), rnd()).normalize()
    s.ground(n, 1.55 * scale, scale, front, -0.151)
    const ink = s.pick(colors)
    if (world === 4) {
      for (let j = 0; j < 3; j++) {
        const x = j - 1
        b.cylinder(
          ink,
          [x, 1.725 - Math.abs(x) * 0.48, 0],
          0.327,
          0.929,
          4.684 - Math.abs(x) * 1.517,
          [0, 0, -x * 0.29],
          5,
        )
      }
    } else if (world === 2 && i % 6 === 0) toadstool(s, s.pick(['#ff3226', '#fc7a24', '#d95df0', '#ff3e6b']))
    else if (
      world === 1 ||
      ((world === 5 || world === 8) && shore < 8) ||
      (world === 0 && shore < 4.07 && n.y < 0.09)
    )
      palm(s)
    else if ((world === 3 && i % 3 !== 0) || height > 1.06 || n.y > 0.725 || i % 4 === 0) pine(s, ink)
    else tree(s, ink)
  }
  s.flush()
  // Scatter flowers and shore rocks in separate clusters, leaving a clear run-off.
  for (let i = 0; i < (world >= 5 ? 1300 : 3650); i++) {
    const n = polar(rnd() * 360, Math.asin(rnd() * 2 - 1) * 57.29578)
    const nearest = s.c.closest(n)
    const { shore, height } = s.land.sample(n, nearest.distance, nearest.s)
    const margin = nearest.distance - s.c.outer(nearest.s)
    if (shore < -0.88 || margin < 1.003 || !s.free(n, 0.07)) continue
    const size = 0.37 + rnd() * 0.81
    b.at(n.clone().multiplyScalar(RADIUS + height - 0.14), n, Y, size)
    if ((shore < 2.18 && i % 3 !== 0) || world === 4 || i % 8 === 1) {
      const r = Math.min(margin * 0.64, shore < 2.18 ? 1.86 : 1.188)
      s.land.shade(n, r * size * 1.65)
      const ink = s.pick(
        world === 4 ? ['#8776ca', '#5253a7', '#765ab8'] : ['#93938c', '#7b8485', '#aa9988', '#c4b59c'],
      )
      b.rock(ink, [0, 0, 0], [r, 0.94 * r, 1.237 * r], [rnd(), rnd(), rnd()])
      if (i % 2 === 0)
        b.rock(ink, [r * 0.879, 0.144, 0.539], [r * 0.64, r * 0.664, 0.72 * r], [0.551, 0.17, rnd()])
    } else if (i % 6 === 1) {
      b.rock(s.pick(colors), [0, 0.42, 0], [1.46, 1.394, 1.449], [0, 0.161, 0.38], 0, 0.4)
    } else if (world !== 1 && world !== 5) {
      const flower = i % 4 === 1 || (world === 2 && i % 2 === 0)
      const c = s.pick(['#fbfcdb', '#ffb50b', '#ff5b32', '#fbf4b7'])
      for (let j = -1; j < 2; j++) {
        const x = j * 0.401,
          z = rnd() * 0.674
        b.rock(
          i % 2 === 0 ? '#89c420' : '#4eac24',
          [x, 0.368, z],
          [0.149, 0.345 + rnd() * 0.372, 0.181],
          [0, 0, -x * 0.941],
          1,
        )
        if (flower) b.rock(c, [x, 0.91, z], [0.27, 0.259, 0.271], undefined, 1)
      }
    }
  }
}

export function buildScenery(land: Landscape) {
  const stage = new Stage(land)
  startingGate(stage)
  if (stage.c.index === 0) sunshine(stage)
  else if (stage.c.index === 6 || stage.c.index === 9) forestGP(stage)
  else if (stage.c.index >= 5) coastalScenery(stage)
  else otherWorlds(stage)
  stage.flush()
  buildTunnels(stage)
  stage.root.add(buildBridges(stage.c))
  for (const { over } of stage.c.crossings) {
    for (let d = -19; d <= 19; d += 3) {
      for (const side of [-1, 1])
        stage.protect(
          lateral(stage.c.frame(over + d), (stage.c.gate + 1) * side),
          stage.c.index === 2 ? 4.26 : 2.22,
        )
    }
  }
  rails(stage)
  if (stage.c.index >= 5) gpRoad(stage)
  stage.flush()
  if (stage.c.index !== 6 && stage.c.index !== 9) forest(stage)
  stage.flush()
  return stage
}
