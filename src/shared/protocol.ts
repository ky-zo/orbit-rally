import type { Driver, Profile } from './data.ts'
import type { Controls, VehicleState } from './race.ts'

export type Mode = 'public' | 'host' | 'invite' | 'solo' | 'cup' | 'rematch'
export interface Join {
  type: 'join'
  profile: Profile
  track: number
  mode: Mode
  code?: string
  driverKey?: string
  level?: number
  cupSeed?: number
}

export type Command =
  | Join
  | { type: 'pause'; paused: boolean }
  | { type: 'leave' | 'start' }
  | { type: 'drive'; controls: Controls }
  | { type: 'ping'; stamp: number }

export interface Lobby {
  type: 'lobby'
  track: number
  roster: (Driver | null)[]
  host: string
  seconds: number
  code: string
  level: number
  cup: boolean
  solo: boolean
}

export interface RaceStart {
  freeDrive?: boolean
  seed: number
  type: 'race'
  track: number
  roster: Driver[]
  code: string
  level: number
  cup: boolean
}
export interface State {
  type: 'state'
  tick: number
  inputs: (Controls | null)[]
  cars: VehicleState[]
  finishBy: number
  done: boolean
}

export type Event =
  | { type: 'welcome'; id: string }
  | { type: 'pong'; stamp: number }
  | { type: 'error'; message: string }
  | { type: 'grid'; roster: Driver[] }
  | Lobby
  | RaceStart
  | State

export const validRoom = (v: unknown) => typeof v === 'string' && /^[A-Z2-9]{5}$/.test(v)
export const PATH = '/race-socket'
