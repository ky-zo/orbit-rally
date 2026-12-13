import { TRACKS, VEHICLES } from '../shared/data.ts'
import type { Preferences } from './profile.ts'

// Keep model IDs stable for saved cups, race packets and leaderboard records.
export const garage = [
  { model: 0, xp: 0 },
  { model: 2, xp: 100 },
  { model: 3, xp: 250 },
  { model: 4, xp: 450 },
  { model: 5, xp: 700 },
  { model: 1, xp: 1000 },
]
export const lapXP = 25
export const finishXP = (place: number) => 100 + ([50, 30, 15][place - 1] ?? 0)

export interface Progress {
  xp: number
  legacyCars: number[]
}

export function restoreProgress(s: Partial<Preferences>): Progress {
  if (s.xp !== undefined) {
    return {
      xp: Number.isSafeInteger(s.xp) && s.xp >= 0 ? s.xp : 0,
      legacyCars: Array.isArray(s.legacyCars)
        ? s.legacyCars.filter((m) => Number.isInteger(m) && !!VEHICLES[m])
        : [],
    }
  }
  // Older saves have personal bests but no race count. Credit one finish
  // per recorded track, plus any cars in use before progression shipped.
  const valid = (time?: number) => typeof time === 'number' && time > 0 && Number.isFinite(time)
  let xp = 0
  for (let i = 0; i < TRACKS.length; i++) {
    if (valid(s.bests?.[i]?.race)) xp += finishXP(6)
    if (valid(s.freeBests?.[i])) xp += lapXP
  }
  const legacyCars = [...new Set([s.driver?.model, s.cup?.driver?.model, s.otherCup?.driver?.model])].filter(
    (m): m is number => typeof m === 'number' && Number.isInteger(m) && m > 0 && !!VEHICLES[m],
  )
  return { xp, legacyCars }
}

export function available(p: Progress, model: number) {
  return garage.some((tier) => tier.model === model && (p.xp >= tier.xp || p.legacyCars.includes(model)))
}
export function nextCar(p: Progress) {
  return garage.find((tier) => !available(p, tier.model))
}

export function awardXP(p: Progress, amount: number) {
  const next = nextCar(p)
  p.xp += amount
  const message =
    next && available(p, next.model)
      ? VEHICLES[next.model].name + ' unlocked'
      : next
        ? next.xp - p.xp + ' XP to ' + VEHICLES[next.model].name
        : p.xp + ' XP total'
  return '+' + amount + ' XP · ' + message
}
