import { GRAND_PRIX } from './grand-prix.ts'
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const mod = (x: number, length: number) => ((x % length) + length) % length
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export function randomStream(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const SLOTS = 6
export const LAPS = 3
export const RADIUS = 58
export const ROAD_HEIGHT = 0.32
export const FIXED = 1 / 60
export const CLOCK_LIMIT = 210
export const START_TIME = 3.45

// Distances and widths in metres. A negative side puts the boost on the left arm.
export interface Fork {
  start: number
  end: number
  gap: number
  width: number
  boost: number
  side: -1 | 1
}
// Bridge hints use fractions of lap length for the upper and lower branches, then rise in metres.
const ORIGINALS = [
  {
    name: 'Sunshine GP',
    type: 'Grand Prix',
    surface: 'asphalt',
    accent: '#ff5546',
    caption: 'Seaside straights, striped curbs and a double hairpin.',
    width: 12.4,
    seed: 12,
    grip: 1,
    roll: 0.14,
    knots: [
      [-9, 5],
      [-26, -1],
      [-33, -13],
      [-24, -25],
      [-4, -25],
      [29, -15],
      [54, -11],
      [85, -31],
      [105, -53],
      [91, -69],
      [48, -61],
      [49, -42],
      [79, -21],
      [113, -10],
      [130, 13],
      [149, 20],
      [164, 12],
      [164, -12],
      [177, -24],
      [204, -23],
      [228, -6],
      [247, 16],
      [266, 16],
      [290, 24],
      [317, 30],
      [348, 31],
      [378, 36],
      [397, 33],
      [406, 19],
      [395, 8],
      [374, 8],
    ],
    bridges: [[0.206, 0.38, 11.6]],
    forks: [],
    boosts: [],
    jumps: [],
    banks: [
      [0.535, 0.076, 5.2],
      [0.716, 0.052, 4.2],
    ],
  },
  {
    name: 'Turbo Heights',
    type: 'Stunt circuit',
    surface: 'metal',
    accent: '#ff8d12',
    caption: 'Hit the boost arrows and fly between the floating gates.',
    width: 13.5,
    seed: 92,
    grip: 1.08,
    roll: -0.24,
    knots: [
      [9, -15],
      [38, -5],
      [50, 11],
      [39, 27],
      [9, 28],
      [-17, 23],
      [-34, 34],
      [-58, 39],
      [-74, 16],
      [-74, -19],
      [-61, -45],
      [-43, -44],
      [-35, -24],
      [-52, -10],
      [-87, -7],
      [-126, -11],
      [-171, 5],
      [-212, 16],
      [-230, 11],
      [-256, -11],
      [-266, -23],
      [-263, -37],
      [-241, -40],
      [-231, -24],
      [-241, -7],
      [-264, 5],
      [-287, -1],
      [-310, -31],
      [-338, -44],
      [-366, -43],
      [-378, -38],
      [-376, -25],
    ],
    bridges: [
      [0.416, 0.265, 12.5],
      [0.647, 0.779, 13.4],
    ],
    forks: [{ start: 353, end: 435, gap: 14, width: 9.4, boost: 398, side: -1 }],
    boosts: [0.022, 0.132, 0.317, 0.803, 0.884],
    jumps: [0.063, 0.174, 0.348, 0.557, 0.825, 0.925],
    banks: [
      [0.089, 0.041, 8],
      [0.234, 0.024, 4.5],
      [0.875, 0.032, 6],
    ],
  },
  {
    name: 'Mushroom Wilds',
    type: 'Woodland trail',
    surface: 'loam',
    accent: '#fb6294',
    caption: 'Slide past giant mushrooms and bounce across the jungle.',
    width: 12,
    seed: 377,
    grip: 0.82,
    roll: 0.27,
    knots: [
      [6, 2],
      [24, 11],
      [28, 28],
      [45, 39],
      [82, 28],
      [112, 35],
      [139, 24],
      [148, -3],
      [173, -9],
      [192, 4],
      [209, 29],
      [231, 32],
      [247, 19],
      [232, -14],
      [246, -35],
      [283, -33],
      [319, -46],
      [342, -44],
      [380, -14],
      [404, -13],
      [411, -29],
      [392, -47],
      [376, -47],
      [346, -20],
      [322, -12],
      [304, 17],
      [319, 29],
      [336, 24],
      [342, 7],
    ],
    bridges: [[0.787, 0.617, 11.2]],
    forks: [{ start: 41, end: 125, gap: 8.4, width: 8.4, boost: 89, side: 1 }],
    boosts: [0.457, 0.891],
    jumps: [0.212, 0.489, 0.925],
    banks: [
      [0.3, 0.051, 5.8],
      [0.41, 0.05, 6],
    ],
  },
  {
    name: 'Pinewood Rally',
    type: 'Classic rally',
    surface: 'gravel',
    accent: '#ef864e',
    caption: 'Loose gravel and tight bends through the autumn pines.',
    width: 11.6,
    seed: 82,
    grip: 0.71,
    roll: -0.13,
    knots: [
      [-2, -6],
      [-25, 11],
      [-44, 9],
      [-44, -10],
      [-16, -32],
      [5, -40],
      [25, -34],
      [38, -18],
      [62, -20],
      [94, 5],
      [98, 25],
      [81, 32],
      [68, 18],
      [89, -7],
      [120, -31],
      [151, -31],
      [160, 6],
      [179, 13],
      [210, -19],
      [231, -22],
      [245, -12],
      [248, 11],
      [264, 33],
      [303, 31],
      [344, 40],
      [370, 32],
      [382, 12],
      [380, -6],
      [371, -12],
    ],
    bridges: [[0.289, 0.422, 11.3]],
    forks: [],
    boosts: [],
    jumps: [0.119, 0.539, 0.743],
    banks: [
      [0.189, 0.065, 4],
      [0.625, 0.052, 4.9],
    ],
  },
  {
    name: 'Lunar Drift',
    type: 'Low gravity',
    surface: 'lunar',
    accent: '#ae73ff',
    caption: 'Glide over glowing craters under a sky full of stars.',
    width: 12.8,
    seed: 233,
    grip: 0.9,
    roll: 0.19,
    knots: [
      [-11, -7],
      [4, -14],
      [41, 10],
      [45, 31],
      [26, 46],
      [9, 40],
      [7, 19],
      [29, -7],
      [52, -17],
      [80, -12],
      [108, -18],
      [136, -18],
      [152, 6],
      [168, 21],
      [189, 14],
      [206, -15],
      [225, -27],
      [261, -22],
      [286, -36],
      [317, -65],
      [347, -60],
      [346, -35],
      [315, -9],
      [295, 11],
      [316, 32],
      [341, 38],
      [351, 26],
      [339, 8],
    ],
    bridges: [[0.237, 0.057, 12.6]],
    forks: [],
    boosts: [0.296, 0.449, 0.649, 0.839],
    jumps: [0.352, 0.505, 0.699, 0.892],
    banks: [
      [0.416, 0.05, 7.2],
      [0.623, 0.056, 9.3],
      [0.79, 0.051, 6.8],
    ],
  },
] as const

export const SERIES_SIZE = ORIGINALS.length
export const TRACKS = [...ORIGINALS, ...GRAND_PRIX] as const
export type TrackDef = (typeof TRACKS)[number]
export const VEHICLES = [
  {
    name: 'Comet GT',
    kind: 'Sports coupe',
    top: 32.2,
    accel: 16.6,
    turn: 2.35,
    grip: 1,
    pitch: 112,
    wave: 'sawtooth',
  },
  {
    name: 'Slipstream',
    kind: 'Open wheel',
    top: 35,
    accel: 15,
    turn: 2.05,
    grip: 1.12,
    pitch: 172,
    wave: 'triangle',
  },
  {
    name: 'Pocket RS',
    kind: 'Rally hatch',
    top: 30.7,
    accel: 18.1,
    turn: 2.65,
    grip: 1.09,
    pitch: 124,
    wave: 'square',
  },
  {
    name: 'Dune Bug',
    kind: 'Off-road buggy',
    top: 29.9,
    accel: 19.5,
    turn: 2.85,
    grip: 0.95,
    pitch: 84,
    wave: 'sawtooth',
  },
  {
    name: 'Bandit V8',
    kind: 'Muscle car',
    top: 33.5,
    accel: 17.2,
    turn: 2.15,
    grip: 0.82,
    pitch: 66,
    wave: 'square',
  },
  {
    name: 'Nova X',
    kind: 'Electric racer',
    top: 31.8,
    accel: 19,
    turn: 2.22,
    grip: 1,
    pitch: 215,
    wave: 'sine',
  },
] as const
export const PAINTS = ['#ff3028', '#2098ff', '#ffbf04', '#20d590', '#af62ff', '#ff589c', '#f2f8ff', '#202a44']
export const PAINT_NAMES = ['Cherry', 'Sky', 'Honey', 'Mint', 'Grape', 'Bubblegum', 'Snow', 'Midnight']
export const BOT_NAMES = [
  'Mochi',
  'Pip',
  'Biscuit',
  'Blaze',
  'Clover',
  'Pixel',
  'Rocket',
  'Ziggy',
  'Turbo',
  'Sunny',
  'Rumi',
  'Taffy',
  'Kiwi',
  'Dex',
]
export interface Profile {
  name: string
  model: number
  paint: number
  assist: boolean
}
export interface Driver extends Profile {
  id: string
  slot: number
  bot: boolean
}
export function nickname(input: unknown): string {
  return typeof input === 'string'
    ? Array.from(
        input
          .replace(/[\p{C}<>]/gu, '')
          .trim()
          .replace(/\s+/g, ' '),
      )
        .slice(0, 14)
        .join('')
    : ''
}

export function cleanName(input: unknown): string {
  return nickname(input) || 'Racer'
}
