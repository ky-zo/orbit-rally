import { picture } from '../platform.ts'
import { TRACKS, clamp, mix, randomStream, smooth } from '../../shared/data.ts'
import { TAU } from '../render/kit.ts'

const ink = '#10264c'
const lemon = '#ffdf25'
const cream = '#fffefe'
type Brush = CanvasRenderingContext2D
const random = randomStream(799044)
const sprinkles = Array.from({ length: 144 }, (_, i) => ({
  x: random(),
  y: random() * 1.43 - 0.31,
  spin: 9 * random() - 4.5,
  w: random() * 0.012 + 0.006,
  color: [lemon, cream, '#f33c56', '#38e6fe', '#ff914c', '#c763f5'][i % 6],
  phase: random() * TAU,
}))
function star(c: Brush, x: number, y: number, r: number, rot: number, color: string, n = 4) {
  c.beginPath()
  for (let j = 0; j < 2 * n; j++) {
    const a = rot + (j * Math.PI) / n,
      d = j % 2 ? r * (n === 4 ? 0.29 : 0.46) : r
    c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d)
  }
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function checker(c: Brush, x: number, y: number, columns: number, rows: number, d: number) {
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      c.fillStyle = (i + j) % 2 ? ink : cream
      c.fillRect(x + i * d, y + j * d, d + 0.33, d + 0.33)
    }
}
function nameplate(c: Brush, index: number, u: number, width: number, height: number) {
  if (u < -0.023 || u > 2.057) return
  const appear = smooth(-0.023, 0.463, u),
    leave = smooth(1.41, 1.96, u)
  const pop = 1 + 0.13 * Math.sin(5.98 * appear) * Math.sin(2.81 * appear) - 0.028 * Math.sin(2.15 * u)
  const portrait = width < height
  const size = portrait ? Math.min(width * 0.789, height * 0.61) : Math.min(width * 0.403, height * 0.707)
  c.save()
  c.translate(
    width * (portrait ? 0.5 : 0.254) - size * (1.22 * (1 - appear) + 1.21 * leave),
    height * (portrait ? 0.187 : 0.465),
  )
  c.rotate(-0.095 + 0.055 * Math.cos(u * 1.36))
  c.scale((size / 600) * pop, (size / 600) * pop)
  c.transform(1, 0, -0.127, 1, 0, 0)
  c.shadowOffsetY = size * 0.013
  c.shadowBlur = size * 0.018
  c.shadowColor = 'rgba(0,45,115,.25)'
  const [first, second] = index === 5 ? ['MARINA', 'BAY'] : TRACKS[index].name.toUpperCase().split(' ')
  const title = (text: string, y: number, px: number, w: number, colored: boolean) => {
    c.save()
    c.font = px + 'px "Lilita One",sans-serif'
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.textBaseline = 'alphabetic'
    c.scale(Math.min(1, w / c.measureText(text).width), 1)
    c.lineWidth = px * 0.145
    c.strokeStyle = ink
    c.shadowColor = 'transparent'
    c.strokeText(text, 0, y + px * 0.084)
    c.strokeText(text, 0, y)
    const fill = c.createLinearGradient(0, y - 0.74 * px, 0, y)
    fill.addColorStop(0, colored ? '#fffb7a' : '#ffffff')
    fill.addColorStop(0.627, colored ? '#ffdc15' : '#ffffff')
    fill.addColorStop(0.637, colored ? '#ffbe0c' : '#ddf4ff')
    fill.addColorStop(1, colored ? '#ff7814' : '#8cd6ff')
    c.fillStyle = colored ? '#dc4b14' : '#4da6fa'
    c.fillText(text, 0, y + 0.047 * px)
    c.fillStyle = fill
    c.fillText(text, 0, y)
    c.restore()
  }
  c.beginPath()
  c.roundRect(-127, -171, 248, 71, 29)
  c.fillStyle = ink
  c.fill()
  c.shadowColor = 'transparent'
  checker(c, -111, -156, 5, 3, 12.18)
  checker(c, 44, -156, 5, 3, 12.18)
  c.font = '53px "Lilita One",sans-serif'
  c.textAlign = 'center'
  c.fillStyle = lemon
  c.fillText('0' + ((index % 5) + 1), -3, -120)
  title(first, -2, 146, 550, false)
  title(second, 116, 163, 520, true)
  for (const [x, y, r] of [
    [-220, -133, 21],
    [164, -154, 15],
    [241, 146, 21],
    [-190, 168, 12],
  ]) {
    const s = r * (0.88 + 0.335 * Math.sin(7 * u + x))
    star(c, x, y, s + 0.62 * r, 0.096, ink)
    star(c, x, y, s, 0.096, lemon)
  }
  c.restore()
}
// Fast corner titles stay out of the driving line. The first and final
// shots keep the larger titles with negative space reserved beside a globe.
function circuitLabel(c: Brush, index: number, t: number, w: number, h: number) {
  const u = t - [0, 0.13, 2.05, 0.14, 0.1][index % 5]
  const end = [0, 1.47, 1.86, 1.87, 1.35][index % 5]
  if (u < 0 || u > end) return
  const enter = smooth(0, 0.254, u),
    exit = smooth(end - 0.21, end, u)
  const portrait = w < h
  const left = index !== 3 || portrait
  const span = Math.min(w * (portrait ? 0.66 : 0.301), h * 0.59)
  const label = TRACKS[index].name.toUpperCase()
  const accent = ['', lemon, '#ff7dae', '#ff9658', '#71f7ff'][index % 5]
  const x = left ? w * 0.044 : w * 0.956 - span
  const y = portrait ? h * 0.22 : index === 1 || index === 4 ? h * 0.878 : h * 0.139
  c.save()
  c.translate(x + (left ? -1 : 1) * span * 1.32 * (1 - enter + exit), y)
  c.rotate(-0.04 + 0.044 * Math.sin(u * 3))
  c.scale(span / 560, span / 560)
  c.transform(1, 0, -0.142, 1, 0, 0)
  c.shadowColor = '#02113977'
  c.shadowOffsetY = 6
  c.shadowBlur = 7
  c.beginPath()
  c.roundRect(0, -48, 553, 95, 16)
  c.fillStyle = ink
  c.fill()
  c.shadowColor = 'transparent'
  c.fillStyle = accent
  c.beginPath()
  c.roundRect(7, -41, 85, 81, 11)
  c.fill()
  c.fillStyle = ink
  c.font = '62px "Lilita One", sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillText('0' + ((index % 5) + 1), 50, 2)
  c.font = '61px "Lilita One", sans-serif'
  c.fillStyle = cream
  c.fillText(label, 296, 1, 368)
  checker(c, 503, -30, 2, 4, 15)
  c.fillStyle = accent
  c.fillRect(106, 32, 388 * enter, 4)
  c.restore()
}

function swipe(c: Brush, x: number, width: number, height: number, track: number) {
  const t = (x + 0.391) / 0.782
  c.save()
  c.translate(width * 0.5, height * 0.5)
  const d = Math.hypot(width, height)
  const distance = d * (1 - smooth(0.05, 0.94, t)) * 2.34 - d * 1.17
  if (track === 1 || track === 4) {
    c.rotate(track === 1 ? 0.246 : -0.352)
    if (track === 4) c.scale(-1, 1)
    c.translate(distance, 0)
    const start = -d * 0.55
    const base = track === 1 ? lemon : '#975bfe'
    c.fillStyle = ink
    c.fillRect(start, -d, d * 1.1, d * 2)
    c.fillStyle = base
    c.fillRect(start + 0.017 * d, -d, d * 1.066, d * 2)
    c.fillStyle = track === 1 ? '#ff9a0d' : '#6d3fe2'
    c.fillRect(-d * 0.24, -d, 0.352 * d, d * 2)
    if (track === 1) {
      checker(c, -0.439 * d, -0.54 * d, 2, 20, 0.064 * d)
      checker(c, 0.361 * d, -0.54 * d, 1, 20, 0.064 * d)
      c.fillStyle = ink
      for (let i = 0; i < 3; i++) {
        const x = i * d * 0.124 - d * 0.14
        c.beginPath()
        c.moveTo(x, 0.131 * d)
        c.lineTo(x - 0.116 * d, 0)
        c.lineTo(x, -0.131 * d)
        c.lineTo(x + d * 0.081, -0.131 * d)
        c.lineTo(x - 0.031 * d, 0)
        c.lineTo(x + d * 0.081, 0.131 * d)
        c.closePath()
        c.fill()
      }
    } else {
      for (let i = 0; i < 24; i++)
        star(
          c,
          d * Math.sin(9 * i) * 0.425,
          d * Math.cos(4 * i) * 0.455,
          d * (0.012 + (0.047 * (i % 5)) / 5),
          i + t * 1.51,
          i % 3 === 0 ? '#57faff' : cream,
        )
      star(c, 0, 0, d * 0.192, t * 1.23, ink, 5)
      star(c, 0, 0, d * 0.156, t * 1.23, lemon, 5)
    }
  } else {
    const zoom = smooth(-0.39, -0.038, x) * (1 - smooth(0.034, 0.39, x))
    c.rotate(t * 1.52)
    c.scale(0.001 + zoom, 0.001 + zoom)
    if (track === 2) {
      const petals = 11
      for (let i = 0; i < petals; i++) {
        c.rotate(TAU / petals)
        c.fillStyle = i % 2 ? '#ff6d94' : '#ff436d'
        c.beginPath()
        c.ellipse(0, d * 0.321, d * 0.246, d * 0.376, 0, 0, TAU)
        c.fill()
      }
      for (let i = 0; i < petals; i++) {
        c.rotate(TAU / petals)
        c.fillStyle = cream
        c.beginPath()
        c.ellipse(0, d * 0.221, d * 0.146, d * 0.249, 0, 0, TAU)
        c.fill()
      }
      for (const [color, r] of [
        ['#ff9333', 0.203],
        [lemon, 0.181],
      ] as const) {
        c.fillStyle = color
        c.beginPath()
        c.arc(0, 0, d * r, 0, TAU)
        c.fill()
      }
      star(c, 0, 0, d * 0.12, 0, cream)
    } else {
      const fill = track === 3 ? ['#ff9841', '#ff5340', lemon, cream] : [cream, '#40dcff', '#1d6fff', lemon]
      for (let i = 0; i < 4; i++) {
        const r = (1.31 - 0.265 * i) * d
        star(c, 0, 0, r, i * 0.032, fill[i], track === 3 ? 10 : 5)
      }
      star(c, 0, 0, 0.269 * d, 0, ink, track === 3 ? 10 : 5)
      star(c, 0, 0, 0.214 * d, 0, track === 3 ? '#ff6936' : cream, track === 3 ? 10 : 5)
    }
  }
  c.restore()
}
export class Titles {
  readonly canvas = document.createElement('canvas')
  readonly ctx = this.canvas.getContext('2d')!
  readonly logo = new Image()
  constructor() {
    this.logo.src = picture('/logo.svg')
  }
  resize(width: number, height: number) {
    this.canvas.width = width
    this.canvas.height = height
  }
  async ready() {
    await Promise.all([this.logo.decode(), document.fonts.load('72px "Lilita One"')])
  }
  finish(t: number) {
    const {
      ctx: c,
      canvas: { width: w, height: h },
    } = this
    const v = smooth(0.51, 1.34, t)
    const r = smooth(0.61, 1.69, t)
    const size = (w < h ? w * 0.83 : Math.min(w * 0.49, h * 0.97)) * (v + 0.246 * Math.sin(r * 3.62))
    c.save()
    c.translate(w * (w < h ? 0.5 : 0.274), h * (w < h ? 0.22 : 0.449))
    c.rotate(0.24 * (v - 1) - Math.sin(t * 1.63) * 0.024)
    c.translate(0, Math.sin(t * 2.256) * h * 0.011)
    c.shadowColor = '#10467863'
    c.shadowOffsetY = h * 0.018
    c.shadowBlur = h * 0.021
    if (this.logo.complete && this.logo.naturalWidth && size > 0)
      c.drawImage(this.logo, -size * 0.5, -size * 0.304, size, size * 0.608)
    c.restore()
    c.save()
    c.globalAlpha = smooth(0.83, 1.15, t)
    for (const p of sprinkles) {
      const u = (p.y + (t - 0.9) * (0.24 + 0.198 * Math.sin(p.spin))) % 1.41
      const x = w * (p.x + Math.sin(t * p.spin + p.phase) * 0.032),
        y = h * (u - 0.239)
      c.save()
      c.translate(x, y)
      c.rotate(t * p.spin + p.phase)
      c.fillStyle = p.color
      c.fillRect(-p.w * h * 0.5, -p.w * h * 0.24, h * p.w, h * p.w * Math.cos(t * 5 + p.phase) * 0.58)
      c.restore()
    }
    c.restore()
  }
  draw(time: number, t: number, index: number, chapter: number, short: boolean) {
    const {
      ctx: c,
      canvas: { width: w, height: h },
    } = this
    c.clearRect(0, 0, w, h)
    const d = Math.hypot(w, h)
    const edge = c.createRadialGradient(w * 0.5, h * 0.5, d * 0.253, w * 0.5, h * 0.5, d * 0.56)
    edge.addColorStop(0, '#05174e00')
    edge.addColorStop(1, '#04164843')
    c.fillStyle = edge
    c.fillRect(0, 0, w, h)
    if (index !== 4 && index !== 5) {
      const glow = c.createRadialGradient(0.22 * w, -0.081 * h, 0, 0.22 * w, -0.081 * h, h * 0.78)
      glow.addColorStop(0, '#fffcd69d')
      glow.addColorStop(0.42, '#ffe99519')
      glow.addColorStop(1, '#ffe67c00')
      c.fillStyle = glow
      c.fillRect(0, 0, w, h)
    }
    const out = chapter === 5
    if (!short && out) this.finish(t)
    else {
      if (index === 0 || index === 5) nameplate(c, index, t, w, h)
      else circuitLabel(c, index, t, w, h)
    }
    if (!short) {
      for (let j = 0; j < 5; j++) {
        const k = time - (7 + 5 * j)
        if (Math.abs(k) < 0.39) swipe(c, k, w, h, (j + 1) % 5)
      }
    }
    // A quick sun flare as the propeller banks away.
    if (!short && time < 2.1) {
      const f = clamp(1 - Math.abs(1.81 - time) * 3.3, 0, 1)
      c.fillStyle = 'rgba(255,250,224,' + mix(0, 0.34, f) + ')'
      c.fillRect(0, 0, w, h)
    }
  }
}
