import { BOT_NAMES, PAINTS, SLOTS, TRACKS, VEHICLES, cleanName, type Driver, type Profile } from './data.ts'
import { getCircuit } from './circuit.ts'
import type { FinishRecord } from './records.ts'
import { DIFFICULTIES, Heat, IDLE, sanitizeInput } from './race.ts'
import { validRoom, type Command, type Event, type Join, type Lobby, type State } from './protocol.ts'

export interface Peer {
  id: string
  send: (event: Event) => void
  room?: Room
  slot?: number
  lastInput?: number
  driverKey?: string
  rematch?: { code: string; track: number; round: number }
}
const PUBLIC_WAIT = 9
const validIndex = (x: unknown, arr: readonly unknown[]) =>
  Number.isInteger(x) && Number(x) >= 0 && Number(x) < arr.length
function profile(p: Profile) {
  return {
    name: cleanName(p.name),
    model: validIndex(p.model, VEHICLES) ? p.model : 0,
    paint: validIndex(p.paint, PAINTS) ? p.paint : 0,
    assist: p.assist !== false,
  }
}

export class Room {
  roster: (Driver | null)[] = Array(SLOTS).fill(null)
  peers = new Set<Peer>()
  age = 0
  heat?: Heat
  remaining = PUBLIC_WAIT
  private serial = 0
  private forceStart = false
  paused = false
  level = 2
  cup = false
  onFinish?: (record: FinishRecord) => void
  constructor(
    public track: number,
    public code: string,
    public solo: boolean,
    public seed: number,
    public round = 1,
  ) {}
  get host() {
    return this.peers.values().next().value?.id ?? ''
  }
  broadcast(event: Event) {
    for (const p of this.peers) p.send(event)
  }
  join(p: Peer, detail: Profile) {
    const vacant = this.roster.findIndex((x) => !x || x.bot)
    if (vacant === -1 || this.heat) return false
    const driver = { ...profile(detail), bot: false, slot: vacant, id: p.id }
    if (this.roster.some((r) => r?.name === driver.name)) {
      driver.name = Array.from(driver.name).slice(0, 10).join('') + ' ' + (vacant + 1)
    }
    this.roster[vacant] = driver
    p.room = this
    p.slot = vacant
    this.peers.add(p)
    if (!this.code && !this.solo && this.peers.size === SLOTS) this.remaining = Math.min(2, this.remaining)
    this.syncLobby()
    return true
  }
  remove(p: Peer) {
    const i = p.slot!
    this.peers.delete(p)
    if (this.heat && !this.heat.cars[i].finished) {
      const ai = { ...this.heat.drivers[i], bot: true, assist: true }
      this.heat.drivers[i] = ai
      this.roster[i] = ai
      this.broadcast({ type: 'grid', roster: this.heat.drivers })
    } else if (!this.heat) {
      this.roster[i] = null
      this.syncLobby()
    }
    p.room = undefined
    p.slot = undefined
    p.lastInput = undefined
  }
  start(p: Peer) {
    if (!this.heat && p.id === this.host) this.forceStart = true
  }
  nextBot(i: number) {
    const unique = (length: number, allowed: (n: number) => boolean) => {
      const start = (this.seed + this.serial + i) % length
      for (let n = 0; n < length; n++) {
        const choice = (n + start) % length
        if (allowed(choice)) return choice
      }
      return start
    }
    const name = BOT_NAMES[unique(BOT_NAMES.length, (n) => !this.roster.some((x) => x?.name === BOT_NAMES[n]))]
    const model = unique(VEHICLES.length, (n) => !this.roster.some((x) => x?.model === n))
    const paint = unique(PAINTS.length, (n) => !this.roster.some((x) => x?.paint === n))
    this.roster[i] = { id: 'bot' + this.serial++, bot: true, slot: i, assist: true, name, model, paint }
  }
  syncLobby() {
    const lobby: Lobby = {
      type: 'lobby',
      track: this.track,
      host: this.host,
      roster: this.roster,
      code: this.code,
      solo: this.solo,
      level: this.level,
      cup: this.cup,
      seconds: this.code ? -1 : Math.max(0, Math.ceil(this.remaining)),
    }
    this.broadcast(lobby)
  }
  private grid() {
    for (let i = 0; i < SLOTS; i++) if (!this.roster[i]) this.nextBot(i)
    const drivers = this.roster as Driver[]
    this.heat = new Heat(getCircuit(this.track), drivers, this.seed, this.level)
    if (this.code)
      for (const p of this.peers) p.rematch = { code: this.code, track: this.track, round: this.round + 1 }
    this.broadcast({
      type: 'race',
      seed: this.seed,
      roster: drivers,
      track: this.track,
      code: this.code,
      cup: this.cup,
      level: this.level,
    })
    this.sendState()
  }
  private sendState() {
    const heat = this.heat!
    const state: State = {
      type: 'state',
      tick: heat.tick,
      inputs: heat.inputs.map((input, i) => (heat.drivers[i].bot ? null : input)),
      cars: heat.cars,
      finishBy: heat.finishBy,
      done: heat.done,
    }
    this.broadcast(state)
  }
  step() {
    if (this.paused) return
    this.age++
    if (!this.heat) {
      const previous = Math.ceil(this.remaining)
      if (!this.code) this.remaining -= 1 / 60
      if (this.forceStart || this.remaining < 0.001) {
        this.grid()
        return
      }
      const firstBot = this.solo ? 28 : 184,
        interval = this.solo ? 26 : 51
      const i = this.roster.findIndex((x) => !x)
      if (i !== -1 && this.age >= firstBot && (this.age - firstBot) % interval === 0) {
        this.nextBot(i)
        this.syncLobby()
      } else if (Math.ceil(this.remaining) !== previous) this.syncLobby()
      return
    }
    for (const peer of this.peers) {
      if (this.age - (peer.lastInput ?? 0) > 60) this.heat.inputs[peer.slot!] = IDLE
    }
    this.heat.step()
    // With a single human finisher, settle the rest of the grid immediately.
    if (this.solo && this.heat.cars[0].finished) {
      while (!this.heat.done) this.heat.step()
    }
    if (this.onFinish)
      for (const peer of this.peers) {
        const v = this.heat.cars[peer.slot!]
        if (!v.finished || !peer.driverKey) continue
        const driver = this.heat.drivers[peer.slot!]
        const key = peer.driverKey
        peer.driverKey = undefined
        this.onFinish({
          key,
          track: this.track,
          name: driver.name,
          model: driver.model,
          paint: driver.paint,
          lap: Math.min(...v.laps),
          race: v.finished,
          botLevel: this.level,
          mode: this.cup ? 'cup' : this.solo ? 'solo' : this.code ? 'friends' : 'public',
        })
      }
    if (this.heat.tick % 3 === 0 || this.heat.done) this.sendState()
  }
}

/** Shared by the WebSocket host and local play. One authoritative seat per connection. */
export class Rooms {
  rooms = new Set<Room>()
  constructor(
    private solo = false,
    private onFinish?: (record: FinishRecord) => void,
  ) {}
  private code() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    let candidate = ''
    do {
      candidate = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(
        '',
      )
    } while ([...this.rooms].some((r) => r.code === candidate))
    return candidate
  }
  private join(peer: Peer, join: Join) {
    const fail = (message: string) => peer.send({ type: 'error', message })
    if (!join.profile || !validIndex(join.track, TRACKS)) return fail('Select a valid track and car.')
    const retry = join.mode === 'rematch' ? peer.rematch : undefined
    if (peer.room && !peer.room.heat?.done) {
      if (!retry || !peer.room.heat?.cars[peer.slot!].finished) return
      this.drop(peer)
    }
    let room: Room | undefined
    if (retry && !this.solo) {
      // The first finisher can open the next grid while the old heat runs out.
      room = [...this.rooms].find((r) => r.code === retry.code && r.round === retry.round)
      if (room?.heat) return fail('Your group has already started another race.')
      if (!room) {
        room = new Room(retry.track, retry.code, false, Math.floor(Math.random() * 1e6), retry.round)
        this.rooms.add(room)
      }
    } else if (join.mode === 'invite' && !this.solo) {
      if (!validRoom(join.code)) return fail('Enter the five characters on your friend’s screen.')
      room = [...this.rooms].find((r) => r.code === join.code && !r.heat)
      if (!room || room.heat) return fail('That room has closed or the race has started.')
    } else if (join.mode === 'public' && !this.solo) {
      room = [...this.rooms].find(
        (r) => !r.heat && !r.code && !r.solo && r.track === join.track && r.peers.size < SLOTS,
      )
    } else if (!['host', 'solo', 'cup'].includes(join.mode) && !this.solo) return fail('Choose a race mode.')
    if (!room) {
      room = new Room(
        join.track,
        join.mode === 'host' && !this.solo ? this.code() : '',
        this.solo || join.mode === 'cup' || join.mode === 'solo',
        join.mode === 'cup' && Number.isInteger(join.cupSeed)
          ? join.cupSeed! >>> 0
          : Math.floor(Math.random() * 1e6),
      )
      if (room.solo) room.remaining = 3.2
      room.cup = join.mode === 'cup'
      this.rooms.add(room)
    }
    if (!room.peers.size) room.level = validIndex(join.level, DIFFICULTIES) ? join.level! : 2
    room.onFinish = this.onFinish
    peer.driverKey =
      typeof join.driverKey === 'string' && /^[0-9a-f]{64}$/.test(join.driverKey) ? join.driverKey : undefined
    peer.rematch = undefined
    if (!room.join(peer, join.profile)) fail('That grid is full. Try another race.')
  }
  drop(p: Peer) {
    const room = p.room
    if (!room) return
    room.remove(p)
    if (!room.peers.size) this.rooms.delete(room)
  }
  handle(p: Peer, cmd: Command) {
    if (!cmd || typeof cmd !== 'object') return
    switch (cmd.type) {
      case 'join':
        this.join(p, cmd)
        break
      case 'leave':
        this.drop(p)
        break
      case 'start':
        p.room?.start(p)
        break
      case 'pause':
        if (p.room?.solo && p.room.heat) p.room.paused = cmd.paused === true
        break
      case 'drive':
        if (p.room?.heat && cmd.controls) {
          p.room.heat.inputs[p.slot!] = sanitizeInput(cmd.controls)
          p.lastInput = p.room.age
        }
        break
      case 'ping':
        if (typeof cmd.stamp === 'number') p.send({ type: 'pong', stamp: cmd.stamp })
    }
  }
  step() {
    for (const room of this.rooms) {
      room.step()
      if (room.heat?.done) {
        for (const p of room.peers) {
          p.room = undefined
          p.slot = undefined
          p.lastInput = undefined
        }
        this.rooms.delete(room)
      }
    }
  }
}
