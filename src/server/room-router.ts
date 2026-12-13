import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import type { Rooms, Peer } from '../shared/rooms.ts'
import { TRACKS } from '../shared/data.ts'
import { validRoom, type Command, type Event, type Join } from '../shared/protocol.ts'

interface Player {
  peer: Peer
  owner: string
  joining: boolean
}
type Packet =
  | { type: 'event'; id: string; data: Event }
  | { type: 'command'; id: string; source: string; data: Command }
  | { type: 'drop'; id: string; source: string }

const prefix = 'orbit:' + (process.env.VERCEL_DEPLOYMENT_ID || 'dev') + ':'
const channel = (node: string) => prefix + 'inbox:' + node
const invite = (code: string) => prefix + 'invite:' + code
const grid = (track: number) => prefix + 'grid:' + track
const unreachable = 'Race server unavailable. Please try again.'

/**
 * One simulation owns a race. Function instances receiving other players'
 * sockets forward their commands to that owner and relay the replies.
 * Redis holds only short-lived routing hints. No 60 Hz simulation state
 * is stored there. Solo races and players already on the owner stay local.
 */
export class RoomRouter {
  private id = randomUUID()
  private out: Redis
  private incoming: Redis
  private subscribed?: Promise<unknown>
  private local = new Map<string, Player>()
  private visiting = new Map<string, { peer: Peer; source: string; seen: number }>()
  private lastSweep = 0
  constructor(
    private rooms: Rooms,
    url: string,
  ) {
    this.out = new Redis(url, {
      lazyConnect: true,
      enableReadyCheck: false,
      connectTimeout: 3500,
      maxRetriesPerRequest: 2,
      commandTimeout: 3800,
    })
    this.incoming = this.out.duplicate()
    for (const redis of [this.out, this.incoming])
      redis.on('error', (e) => console.warn('Room connection', e.name))
    this.incoming.on('message', (_, bytes) => {
      const packet: Packet = JSON.parse(bytes)
      const { id } = packet
      if (packet.type === 'event') {
        const driver = this.local.get(id)
        if (driver) driver.peer.send(packet.data)
        return
      }
      let guest = this.visiting.get(id)
      if (guest && guest.source !== packet.source) return
      if (packet.type === 'drop') {
        if (guest) this.rooms.drop(guest.peer)
        this.visiting.delete(id)
        return
      }
      if (!guest) {
        if (packet.data.type !== 'join') return
        const source = packet.source
        guest = {
          source,
          seen: Date.now(),
          peer: { id, send: (data) => this.publish(source, { type: 'event', id, data }) },
        }
        this.visiting.set(id, guest)
      }
      guest.seen = Date.now()
      if (packet.data.type !== 'ping') this.rooms.handle(guest.peer, packet.data)
    })
  }

  private ready() {
    this.subscribed ??= this.incoming.subscribe(channel(this.id)).catch((e) => {
      this.subscribed = undefined
      throw e
    })
    return this.subscribed
  }

  private publish(to: string, packet: Packet, missing?: () => void) {
    void this.out.publish(channel(to), JSON.stringify(packet)).then(
      (count) => {
        if (!count) missing?.()
      },
      () => missing?.(),
    )
  }
  private async owner(cmd: Join) {
    await this.ready()
    if (cmd.mode === 'invite' && validRoom(cmd.code)) {
      return (await this.out.get(invite(cmd.code!))) ?? this.id
    }
    if (cmd.mode === 'public' && Number.isInteger(cmd.track) && TRACKS[cmd.track]) {
      const key = grid(cmd.track)
      if (await this.out.set(key, this.id, 'EX', 9, 'NX')) return this.id
      return (await this.out.get(key)) ?? this.id
    }
    return this.id
  }
  // Announce a code only after a guest on another instance can resolve it.
  private async host(p: Peer, cmd: Join) {
    const send = p.send
    const pending: Event[] = []
    p.send = (event) => pending.push(event)
    try {
      this.rooms.handle(p, cmd)
      const code = p.room?.code
      if (code) await this.out.set(invite(code), this.id, 'EX', 310)
    } finally {
      p.send = send
    }
    if (this.local.has(p.id)) for (const event of pending) send(event)
  }
  private async connect(driver: Player, cmd: Join) {
    const { peer: p } = driver
    const localOnly = cmd.mode === 'solo' || cmd.mode === 'cup'
    try {
      if (!localOnly) driver.owner = await this.owner(cmd)
      if (!this.local.has(p.id)) return
      if (driver.owner === this.id) {
        if (cmd.mode === 'host') await this.host(p, cmd)
        else this.rooms.handle(p, cmd)
      } else this.forward(driver, cmd)
    } catch {
      if (!this.local.has(p.id)) return
      if (cmd.mode === 'public' && !p.room) {
        driver.owner = this.id
        this.rooms.handle(p, cmd)
      } else p.send({ type: 'error', message: unreachable })
    } finally {
      driver.joining = false
    }
  }
  private forward({ peer: p, owner }: Player, cmd: Command) {
    this.publish(
      owner,
      { type: 'command', source: this.id, id: p.id, data: cmd },
      cmd.type === 'join' || cmd.type === 'ping'
        ? () => {
            if (this.local.has(p.id)) p.send({ type: 'error', message: unreachable })
          }
        : undefined,
    )
  }
  keepAlive(p: Peer) {
    const driver = this.local.get(p.id)
    if (driver && !driver.joining && driver.owner !== this.id) this.forward(driver, { type: 'ping', stamp: 0 })
  }
  handle(p: Peer, cmd: Command) {
    if (!cmd || typeof cmd !== 'object') return
    const driver = this.local.get(p.id)
    if (cmd.type === 'ping') {
      this.rooms.handle(p, cmd)
      return
    }
    if (!driver) {
      if (cmd.type !== 'join') return
      const rider = { peer: p, owner: this.id, joining: true }
      this.local.set(p.id, rider)
      void this.connect(rider, cmd)
      return
    }
    if (cmd.type === 'leave') {
      this.drop(p)
      return
    }
    if (cmd.type === 'join' && cmd.mode !== 'rematch') return
    if (driver.owner === this.id) this.rooms.handle(p, cmd)
    else this.forward(driver, cmd)
  }
  drop(p: Peer) {
    const driver = this.local.get(p.id)
    if (driver && driver.owner !== this.id)
      this.publish(driver.owner, { type: 'drop', source: this.id, id: p.id })
    this.local.delete(p.id)
    this.rooms.drop(p)
  }
  get visitors() {
    const now = Date.now()
    if (this.visiting.size && now - this.lastSweep > 2000) {
      for (const [id, guest] of this.visiting) {
        if (now - guest.seen < 35000) continue
        this.rooms.drop(guest.peer)
        this.visiting.delete(id)
      }
      this.lastSweep = now
    }
    return this.visiting.size
  }
  close() {
    this.incoming.disconnect()
    this.out.disconnect()
  }
}
