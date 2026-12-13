import { available, restoreProgress, type Progress } from './progression.ts'
import { ios } from './platform.ts'
import { cleanName, PAINTS, TRACKS, VEHICLES, clamp, type Profile } from '../shared/data.ts'
import { restoreCup, type Cup } from './championship.ts'
import { DIFFICULTIES } from '../shared/race.ts'
import type { ViewPrefs } from './render/world.ts'
export interface Preferences extends ViewPrefs, Progress {
  haptics: boolean
  named: boolean
  practiced: boolean
  driver: Profile
  audio: boolean
  fx: number
  engine: number
  music: number
  solo: boolean
  auto: boolean
  track: number
  level: number
  shareTimes: boolean
  flyover: boolean
  cup?: Cup
  otherCup?: Cup
  freeBests: Record<number, number>
  bests: Record<number, { lap: number; race: number }>
}

export function readPrefs(): Preferences {
  let s: Partial<Preferences> = {}
  try {
    const current = localStorage.getItem('orbit-rally.v2')
    if (current === null) {
      // Carry preferences and championship points forward. The shorter original
      // routes keep their own best times in the v1 save.
      s = JSON.parse(localStorage.getItem('orbit-rally.v1') ?? '{}') || {}
      s.bests = {}
    } else s = JSON.parse(current) || {}
  } catch {}
  const valid = (n: unknown, max: number) =>
    Number.isInteger(n) && Number(n) >= 0 && Number(n) < max ? Number(n) : 0
  const volume = (n: unknown, defaultValue: number) =>
    typeof n === 'number' && isFinite(n) ? clamp(n, 0, 1) : defaultValue
  const name = cleanName(s.driver?.name)
  const progress = restoreProgress(s)
  const model = valid(s.driver?.model, VEHICLES.length)
  return {
    ...progress,
    haptics: s.haptics !== false,
    practiced: s.practiced === true,
    named: ios || name !== 'Racer' || (s.named === true && s.driver?.name === 'Racer'),
    driver: {
      name,
      model: available(progress, model) ? model : 0,
      paint: valid(s.driver?.paint, PAINTS.length),
    },
    quality: s.quality === 'low' || s.quality === 'ultra' ? s.quality : 'auto',
    camera: s.camera === 'closer' || s.camera === 'wide' || s.camera === 'chase' ? s.camera : 'steady',
    motion: s.motion ?? !matchMedia('(prefers-reduced-motion:reduce)').matches,
    audio: s.audio !== false,
    fx: volume(s.fx, 0.644),
    engine: volume(s.engine, 0.4),
    music: volume(s.music, 0.26),
    solo: s.solo ?? ios,
    level: typeof s.level === 'number' && Number.isInteger(s.level) && DIFFICULTIES[s.level] ? s.level : 2,
    shareTimes: !ios && s.shareTimes !== false,
    flyover: s.flyover !== false,
    cup: restoreCup(s.cup),
    otherCup: restoreCup(s.otherCup),
    auto: s.auto ?? matchMedia('(any-pointer:coarse)').matches,
    track: valid(s.track, TRACKS.length),
    freeBests: s.freeBests && typeof s.freeBests === 'object' ? s.freeBests : {},
    bests: s.bests && typeof s.bests === 'object' ? s.bests : {},
  }
}
export function persist(p: Preferences) {
  try {
    localStorage.setItem('orbit-rally.v2', JSON.stringify(p))
  } catch {}
}
