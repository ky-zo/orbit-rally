import { circleDiff, type Circuit } from '../../shared/circuit.ts'
import { smooth } from '../../shared/data.ts'

export interface Tunnel {
  center: number
  half: number
}

// Distances follow the arc of the racing line. Keep both portals away from
// jumps so a car has room to settle before entering the covered section.
export function tunnel(c: Circuit): Tunnel | undefined {
  if (c.index === 3) return { center: 344, half: 14 }
  if (c.index === 4) return { center: 220, half: 16 }
  if (c.index === 8) return { center: c.length * 0.545, half: 40 }
}

// Signed distance to the nearest covered section. Negative means inside.
export function coverDistance(c: Circuit, s: number) {
  const bore = tunnel(c)
  let distance = bore ? Math.abs(circleDiff(s - bore.center, c.length)) - bore.half : Infinity
  for (const { under } of c.crossings)
    distance = Math.min(distance, Math.abs(circleDiff(s - under, c.length)) - c.gate - 1)
  return distance
}

// Cue the shot from the road ahead. The camera starts rising more than a
// second before the crest and lingers long enough to read the landing.
export function panorama(c: Circuit, s: number) {
  let pull = 0
  for (const { over } of c.crossings) {
    const d = circleDiff(s - over, c.length)
    pull = Math.max(pull, smooth(-69, -12, d) * (1 - smooth(11, 68, d)))
  }
  for (const { start, end } of c.forks) {
    const d = circleDiff(s - start, c.length)
    pull = Math.max(pull, 0.53 * smooth(-55, -6, d) * (1 - smooth(end - start - 6, end - start + 44, d)))
  }
  if (c.index === 1 || c.index === 4) {
    const d = circleDiff(s - c.jumps[0], c.length)
    pull = Math.max(pull, 0.68 * smooth(-54, -3, d) * (1 - smooth(22, 68, d)))
  }
  if (c.index === 9) {
    const d = circleDiff(s - 0.19 * c.length, c.length)
    pull = Math.max(pull, 0.64 * smooth(-60, -6, d) * (1 - smooth(18, 81, d)))
  }
  return pull
}
