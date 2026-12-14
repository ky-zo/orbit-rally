import { Vector3 } from 'three'
import { ios, raceHost } from './platform.ts'
import { FIXED, START_TIME, mix, clamp } from '../shared/data.ts'
import { getCircuit, type Circuit } from '../shared/circuit.ts'
import { Heat, IDLE, gridCar, respectDivider, type Controls, type VehicleState } from '../shared/race.ts'
import { leaveRoad } from '../shared/roam.ts'
import { Rooms, type Peer } from '../shared/rooms.ts'
import { PATH, type Command, type Event, type Join, type State, type RaceStart } from '../shared/protocol.ts'

/** Public and friend races use a WebSocket. A local heat runs the same rules offline. */
export class Connection {
  id = ''
  online = false
  playingLocal = false
  latency = 0
  private socket?: WebSocket
  private server?: Rooms
  private peer?: Peer
  private backoff?: number
  private pingTimer?: number
  private now = 0
  private paused = false
  private localTick = 0
  private lastMessage = 0
  constructor(public receive: (event: Event) => void) {}
  join(request: Join) {
    this.close()
    this.paused = false
    if (ios && (request.mode === 'solo' || request.mode === 'cup')) return this.local(request)
    const ws = (this.socket = new WebSocket(
      ios
        ? 'wss://' + raceHost + PATH
        : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + PATH,
    ))
    const pingSamples: number[] = []
    let matched = false
    const unavailable = () => {
      if (this.socket !== ws) return
      this.close()
      if (!matched && ['public', 'solo', 'cup'].includes(request.mode)) this.local(request)
      else
        this.receive({
          type: 'error',
          message: matched
            ? 'Connection lost. Rejoin from the track screen.'
            : 'Friend rooms need a connection to the game server.',
        })
    }
    this.backoff = window.setTimeout(unavailable, 6300)
    ws.onmessage = (e) => {
      if (this.socket !== ws) return
      const event = JSON.parse(e.data) as Event
      // Never show free-form names received from the public web game on iOS.
      if (ios && 'roster' in event) {
        for (const driver of event.roster) {
          if (driver && !driver.bot) driver.name = driver.id === this.id ? 'You' : 'Racer ' + (driver.slot + 1)
        }
      }
      this.lastMessage = performance.now()
      if (event.type === 'welcome') {
        this.id = event.id
        this.online = true
        window.clearTimeout(this.backoff)
        this.backoff = window.setTimeout(unavailable, 6800)
        this.send(request)
        this.send({ type: 'ping', stamp: performance.now() })
        this.pingTimer = window.setInterval(() => {
          if (performance.now() - this.lastMessage > 12000) unavailable()
          else this.send({ type: 'ping', stamp: performance.now() })
        }, 2500)
      } else if (event.type === 'pong') {
        // A queued response measures a temporary stall, not extra distance to the server.
        pingSamples.push(performance.now() - event.stamp)
        if (pingSamples.length > 5) pingSamples.shift()
        this.latency = Math.min(...pingSamples)
      } else {
        if (event.type === 'lobby' || event.type === 'race') {
          matched = true
          window.clearTimeout(this.backoff)
        }
        this.receive(event)
      }
    }
    ws.onclose = unavailable
    ws.onerror = unavailable
  }
  private local(request: Join) {
    this.server = new Rooms(true)
    this.id = 'local'
    this.peer = { id: this.id, send: (event) => this.receive(structuredClone(event)) }
    this.playingLocal = true
    this.now = performance.now()
    this.server.handle(this.peer, { ...request, mode: request.mode === 'cup' ? 'cup' : 'solo' })
    this.localTick = window.setInterval(() => {
      const now = performance.now()
      if (this.paused) {
        this.now = now
        return
      }
      this.now = Math.max(this.now, now - 150)
      while (this.server && now - this.now >= 1000 / 60) {
        this.server.step()
        this.now += 1000 / 60
      }
    }, 8)
  }
  freeze(yes: boolean) {
    this.paused = yes
    if (this.online) this.send({ type: 'pause', paused: yes })
  }
  send(cmd: Command) {
    if (this.server && this.peer) this.server.handle(this.peer, cmd)
    else if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(cmd))
  }
  close() {
    window.clearTimeout(this.backoff)
    window.clearInterval(this.pingTimer)
    window.clearInterval(this.localTick)
    const ws = this.socket
    this.socket = undefined
    if (ws && ws.readyState !== WebSocket.CLOSED) ws.close()
    this.server = undefined
    this.peer = undefined
    this.playingLocal = this.online = false
    this.latency = 0
  }
}

function copyCar(v: VehicleState) {
  return { ...v, laps: v.laps.slice() }
}

const poseKeys = ['s', 'x', 'yaw', 'speed', 'steering', 'slip', 'air', 'vy'] as const
const horizon = 0.6
const noError = () => ({ s: 0, x: 0, yaw: 0, speed: 0, steering: 0, slip: 0, air: 0, vy: 0 })

/** The same fixed-step simulation runs between snapshots. In particular, bots
 * keep steering, jumping and colliding even if a burst of packets comes late.
 * Only the host can record laps, settle places or end a heat. */
export class Playback {
  slot: number
  cars: VehicleState[]
  c: Circuit
  state?: State
  private simulation: Heat
  private prior: VehicleState[]
  private pending: State[] = []
  private inputs = new Map<number, Controls>()
  private errors: ReturnType<typeof noError>[]
  private offset = -Infinity
  private lastFrame?: number
  private waiting = false
  private time = 0
  clock = -START_TIME

  constructor(
    public start: RaceStart,
    id: string,
  ) {
    this.c = getCircuit(start.track)
    this.slot = start.roster.findIndex((x) => x.id === id)
    this.cars = start.roster.map((_, i) => gridCar(i))
    this.errors = start.roster.map(noError)
    this.simulation = new Heat(this.c, start.roster, start.seed, start.level, start.freeDrive)
    this.prior = this.cars
  }
  resume() {
    if (this.start.freeDrive) {
      this.lastFrame = undefined
      return
    }
    // A solo pause suspends simulation time, but the browser clock keeps running.
    this.waiting = true
    this.pending.length = 0
    this.lastFrame = undefined
    this.offset = -Infinity
    this.inputs.clear()
  }
  push(event: State, now = performance.now()) {
    if (this.state && this.state.tick >= event.tick) return
    const period = (event.tick - (this.state?.tick ?? 0)) * FIXED
    this.state = event
    this.waiting = false
    // Track the least delayed packets. Let the baseline drift by at most 5 ms
    // per second when latency rises, so a stalled socket can't rewind the race.
    this.offset = Math.max(event.tick * FIXED - now * 0.001, this.offset - period * 0.005)
    this.pending.push(event)
    if (this.pending.length > 16) this.pending.shift()
  }

  private restore(packet: State) {
    const sim = this.simulation
    sim.cars = packet.cars.map(copyCar)
    sim.tick = packet.tick
    sim.finishBy = packet.finishBy
    sim.firstFinish = packet.cars.reduce((t, v) => (v.finished && (!t || v.finished < t) ? v.finished : t), 0)
    sim.done = packet.done
    sim.drivers = this.start.roster
    sim.inputs = sim.drivers.map((_, i) => packet.inputs?.[i] ?? IDLE)
    this.prior = sim.cars
    for (const tick of this.inputs.keys()) if (tick <= packet.tick) this.inputs.delete(tick)
  }

  // Keep the two steps surrounding the display time for fractional refresh
  // rates. Replay the local driver's actual inputs when a new packet arrives.
  private project(tick: number, controls: Controls) {
    const sim = this.simulation
    while (!sim.done && sim.tick < tick) {
      const next = sim.tick + 1
      if (!this.inputs.has(next)) this.inputs.set(next, { ...controls })
      sim.inputs[this.slot] = this.inputs.get(next)!
      if (next >= tick) this.prior = sim.cars.map(copyCar)
      sim.step()
    }
    return this.interpolate(clamp(tick + 1 - sim.tick, 0, 1))
  }

  private interpolate(fraction: number) {
    return this.simulation.cars.map((v, i) => {
      const prior = this.prior[i]
      if (fraction >= 1 - 1e-7) return copyCar(v)
      // A reset is instantaneous. Keep the old pose until its tick arrives.
      if (v.recovery > prior.recovery) return copyCar(prior)
      const car = copyCar(v)
      // Stay in the previous coordinate system until the crossing is complete.
      // The departure tick still has valid road coordinates. On re-entry,
      // convert the new road pose to a surface pose for the last partial step.
      if (!prior.roam) car.roam = undefined
      else if (!car.roam) leaveRoad(this.c, car)
      if (car.roam && prior.roam) {
        // Off road the car's position and heading are unit vectors on the planet.
        const normal = new Vector3(...prior.roam.normal)
          .lerp(new Vector3(...car.roam.normal), fraction)
          .normalize()
        const forward = new Vector3(...prior.roam.forward)
          .lerp(new Vector3(...car.roam.forward), fraction)
          .projectOnPlane(normal)
          .normalize()
        car.roam = { normal: normal.toArray(), forward: forward.toArray() }
      }
      for (const key of poseKeys) car[key] = mix(prior[key], v[key], fraction)
      return car
    })
  }

  sample(now: number, input: Controls, latency: number) {
    if (this.start.freeDrive) {
      // Local, unlimited practice uses the same fixed-step driving and gate
      // rules. No networking or public leaderboard submission.
      const sim = this.simulation
      this.time += Math.min(0.15, (now - (this.lastFrame ?? now)) / 1000)
      this.lastFrame = now
      sim.inputs[0] = input
      // Blend the last two completed steps so high-refresh displays don't
      // alternate between frozen frames and full ticks of movement.
      const tick = this.time / FIXED
      const completed = Math.floor(tick + 1e-7)
      while (sim.tick < completed) {
        if (sim.tick + 1 === completed) this.prior = sim.cars.map(copyCar)
        sim.step()
      }
      this.cars = this.interpolate(Math.max(0, tick - completed))
      this.clock = sim.clock
      return
    }
    const state = this.state
    if (!state || this.waiting) return
    const recent = state.tick * FIXED
    if (state.done || state.cars[this.slot].finished) {
      this.clock = recent - START_TIME
      this.cars = state.cars.map(copyCar)
      this.pending.length = 0
      return
    }

    const dt = this.lastFrame === undefined ? Infinity : Math.max(0, (now - this.lastFrame) * 0.001)
    this.lastFrame = now
    const estimate = now * 0.001 + this.offset + clamp(latency * 0.0005, 0, 0.075)
    const reset = dt > horizon || recent - this.time > horizon
    // The display clock advances once per frame. Slew toward the server at
    // up to 4% extra speed instead of re-timing every car on packet arrival.
    const next = this.time + dt
    this.time = reset
      ? clamp(estimate, recent, recent + horizon)
      : Math.min(recent + horizon, next + clamp((estimate - next) * dt * 2, -dt * 0.04, dt * 0.04))
    this.clock = this.time - START_TIME
    const tick = this.time / FIXED
    let packet: State | undefined
    while (this.pending.length && this.pending[0].tick <= tick + 1e-7) packet = this.pending.shift()
    // Compare paths at the same instant. Only decay the correction, never the
    // forward motion itself, so the pack stays aligned with the driver's car.
    const old = packet && !reset ? this.project(tick, input) : undefined
    if (packet) this.restore(packet)
    const predicted = this.project(tick, input)
    const decay = Math.exp(-dt * 16)
    this.cars = predicted.map((v, i) => {
      const confirmed = state.cars[i]
      if (confirmed.finished) return copyCar(confirmed)
      v.finished = confirmed.finished
      v.time = confirmed.time
      v.checkpoint = confirmed.checkpoint
      v.laps = confirmed.laps.slice()
      const error = this.errors[i]
      if (old) for (const key of poseKeys) error[key] += old[i][key] - v[key]
      // Recovery is a deliberate relocation. Never blend across a median.
      const fork = this.c.forkAt(v.s)
      const snap =
        reset ||
        !!v.roam ||
        !!old?.[i].roam ||
        Math.abs(error.yaw) > Math.PI ||
        Math.abs(error.s) > 8 ||
        Math.abs(error.x) > 4 ||
        (old && v.recovery > old[i].recovery + 0.08) ||
        (fork && (v.x + error.x) * v.x < 0)
      const side = Math.sign(v.x) || 1
      for (const key of poseKeys) {
        error[key] *= snap ? 0 : decay
        v[key] += error[key]
      }
      v.air = Math.max(0, v.air)
      if (this.start.roster[i].bot) v.x = respectDivider(this.c, this.c.forkAt(v.s), v.x, side)
      return v
    })
  }
}
