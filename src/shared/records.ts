/** Created by the race simulation when a human driver finishes all three laps. */
export interface FinishRecord {
  key: string
  name: string
  track: number
  model: number
  paint: number
  /** Seconds, with millisecond precision on the public board. */
  lap: number
  race: number
  botLevel: number
  mode: 'public' | 'friends' | 'cup' | 'solo'
}

export type TimeEntry = Omit<FinishRecord, 'key'> & {
  mine: boolean
  rank: number
  /** Unix timestamp in milliseconds. */
  date: number
}

export interface TimeBoard {
  lap: TimeEntry[]
  race: TimeEntry[]
}
