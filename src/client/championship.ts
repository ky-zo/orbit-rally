import { TRACKS, cleanName, PAINTS, SLOTS, SERIES_SIZE, VEHICLES, type Profile } from '../shared/data.ts'
import { DIFFICULTIES } from '../shared/race.ts'

export const POINTS = [15, 10, 7, 5, 3, 1] as const

// Each round keeps the same six grid slots. Slot zero is the human.
export type Cup = {
  tracks: number[]
  first: number
  level: number
  seed: number
  driver: Profile
  rivals: Profile[]
  rounds: number[][]
}

export function seriesTracks(first: number) {
  return Array.from({ length: SERIES_SIZE }, (_, i) => first + i)
}

export function startCup(
  driver: Profile,
  level: number,
  seed: number,
  first = 0,
  tracks = seriesTracks(first),
): Cup {
  return { first, tracks: tracks.slice(), driver: { ...driver }, level, seed, rivals: [], rounds: [] }
}

export function restoreCup(input: unknown): Cup | undefined {
  if (!input || typeof input !== 'object') return
  const cup = { first: 0, ...(input as Partial<Cup>) } as Cup
  if (cup.first !== 0 && cup.first !== SERIES_SIZE) return
  if (cup.tracks === undefined) cup.tracks = seriesTracks(cup.first)
  if (
    !Array.isArray(cup.tracks) ||
    cup.tracks.length !== SERIES_SIZE ||
    !cup.tracks.every((i) => Number.isInteger(i) && TRACKS[i])
  )
    return
  const valid = (p: Profile) =>
    p &&
    typeof p.name === 'string' &&
    cleanName(p.name) === p.name &&
    Number.isInteger(p.paint) &&
    !!PAINTS[p.paint] &&
    Number.isInteger(p.model) &&
    !!VEHICLES[p.model]
  if (
    !Number.isInteger(cup.level) ||
    !DIFFICULTIES[cup.level] ||
    !Number.isInteger(cup.seed) ||
    !valid(cup.driver)
  )
    return
  if (
    !Array.isArray(cup.rounds) ||
    cup.rounds.length > SERIES_SIZE ||
    !cup.rounds.every(
      (times) =>
        Array.isArray(times) && times.length === SLOTS && times.every((t) => Number.isFinite(t) && t >= 0),
    )
  )
    return
  if (
    !Array.isArray(cup.rivals) ||
    cup.rivals.length !== (cup.rounds.length ? SLOTS - 1 : 0) ||
    !cup.rivals.every(valid)
  )
    return
  return cup
}

export function finishRound(cup: Cup, track: number, roster: Profile[], times: number[]) {
  if (
    track !== cup.tracks[cup.rounds.length] ||
    cup.rounds.length >= SERIES_SIZE ||
    times.length !== SLOTS ||
    roster.length !== SLOTS
  )
    return false
  if (!cup.rounds.length) cup.rivals = roster.slice(1).map(({ name, model, paint }) => ({ name, model, paint }))
  cup.rounds.push(times.slice())
  return true
}

export function standings(cup: Cup) {
  const drivers = [cup.driver, ...cup.rivals].map((profile, slot) => ({
    profile,
    slot,
    points: 0,
    total: 0,
    wins: 0,
    last: 0,
    lastPosition: 0,
    finishes: 0,
  }))
  for (const times of cup.rounds) {
    const order = times.map((_, i) => i).sort((a, b) => (times[a] || Infinity) - (times[b] || Infinity))
    order.forEach((slot, i) => {
      const d = drivers[slot]
      d.lastPosition = times[slot] ? i + 1 : 0
      d.last = times[slot] ? POINTS[i] : 0
      if (!d.lastPosition) return
      d.points += d.last
      d.wins += Number(i === 0)
      d.total += times[slot]
      d.finishes++
    })
  }
  // Count back victories, then finishes and elapsed time for equal scores.
  return drivers.sort(
    (a, b) =>
      b.points - a.points || b.wins - a.wins || b.finishes - a.finishes || a.total - b.total || a.slot - b.slot,
  )
}
