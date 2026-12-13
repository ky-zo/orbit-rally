import { getCircuit, type Circuit } from '../../shared/circuit.ts'
import { clamp, mod, SERIES_SIZE } from '../../shared/data.ts'

export const locations = [
  'Marina Bay · Singapore',
  'Monza · Italy',
  'Albert Park · Australia',
  'Monte Carlo · Monaco',
  'Spa-Francorchamps · Belgium',
]
const corners: [number, string][][] = [
  [
    [0.046, 'Sheares'],
    [0.598, 'Anderson Bridge'],
    [0.693, 'Esplanade'],
  ],
  [
    [0.095, 'Rettifilo'],
    [0.394, 'Lesmo'],
    [0.64, 'Ascari'],
    [0.838, 'Parabolica'],
  ],
  [
    [0.05, 'Jones'],
    [0.185, 'Sports Centre'],
    [0.52, 'Lakeside Drive'],
    [0.805, 'Turn 11'],
  ],
  [
    [0.07, 'Sainte Dévote'],
    [0.22, 'Casino Square'],
    [0.39, 'Fairmont'],
    [0.545, 'Tunnel'],
    [0.9, 'La Rascasse'],
  ],
  [
    [0.05, 'La Source'],
    [0.17, 'Eau Rouge / Raidillon'],
    [0.34, 'Les Combes'],
    [0.56, 'Pouhon'],
    [0.94, 'Bus Stop'],
  ],
]
export function cornerName(c: Circuit, s: number) {
  const t = mod(s, c.length)
  for (const [fraction, name] of corners[c.index - SERIES_SIZE]) {
    const d = t - fraction * c.length
    if (d >= -26 && d < (name === 'Tunnel' ? 41 : 22)) return name
  }
  return ''
}

// Invert the cylindrical wrapping used to put the circuit onto the globe.
export function mapGP(n: { x: number; y: number; z: number }) {
  return [Math.atan2(n.x, n.z), -Math.asin(clamp(n.y, -1, 1))]
}

export function routePreview(track: number) {
  const points = getCircuit(track)
    .samples.filter((_, i) => i % 6 === 0)
    .map((f) => mapGP(f.n))
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  const width = Math.max(...xs) - x,
    height = Math.max(...ys) - y
  const scale = Math.min(176 / width, 88 / height)
  const line = points.map(([a, b]) => [
    (100 + (a - x - width / 2) * scale).toFixed(2),
    (56 + (b - y - height / 2) * scale).toFixed(2),
  ])
  const path = 'M' + line.join('L') + 'Z'
  return `<svg viewBox="0 0 200 112" aria-hidden="true">
    <path d="${path}" stroke="#10254c" stroke-width="9"/>
    <path d="${path}" stroke="white" stroke-width="4.4"/>
    <circle cx="${line[0][0]}" cy="${line[0][1]}" r="5.4" fill="#ffdd16" stroke="#10254c" stroke-width="2.8"/>
    </svg><span>${locations[track - SERIES_SIZE]}</span>`
}
