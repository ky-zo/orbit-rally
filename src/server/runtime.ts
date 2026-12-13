import type { Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { Rooms, type Peer } from '../shared/rooms.ts'
import { PATH, type Command } from '../shared/protocol.ts'
import type { FinishRecord } from '../shared/records.ts'

/** The local server and the production function run identical racing rules.
 * Only tick while a socket is connected, including after a warm start. */
type Router = Pick<Rooms, 'handle' | 'drop'> & {
  keepAlive?: (peer: Peer) => void
  readonly visitors?: number
  close?: () => void
}
export function attachRaces(
  server: Server,
  save: (record: FinishRecord) => void,
  dev = false,
  route?: (rooms: Rooms) => Router,
) {
  const rooms = new Rooms(false, save)
  const transport: Router = route?.(rooms) ?? rooms
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  server.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] !== PATH && req.url?.split('?')[0] !== '/api/race') {
      if (!dev) socket.destroy()
      return
    }
    if (req.headers.origin) {
      try {
        if (
          new URL(req.headers.origin).host !==
          ((process.env.VERCEL && req.headers['x-forwarded-host']) || req.headers.host)
        ) {
          socket.destroy()
          return
        }
      } catch {
        socket.destroy()
        return
      }
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws, req))
  })

  // Compact changing telemetry, but preserve the original finish and lap times.
  // Rounding them twice can change a displayed record by one millisecond.
  function wireNumber(this: unknown, key: string, value: unknown) {
    if (typeof value !== 'number' || key === 'finished' || Array.isArray(this)) return value
    return Math.round(value * 10000) / 10000
  }

  const waiting = new Set<WebSocket>()
  sockets.on('connection', (ws: WebSocket) => {
    if (sockets.clients.size === 1) startClock()
    const p: Peer = {
      id: randomUUID().slice(0, 12),
      send(event) {
        if (ws.readyState !== WebSocket.OPEN) return
        if (ws.bufferedAmount > 128000 && event.type === 'state' && !event.done) return
        ws.send(JSON.stringify(event, wireNumber))
      },
    }
    p.send({ type: 'welcome', id: p.id })
    let start = performance.now(),
      messages = 0
    ws.on('message', (raw, isBinary) => {
      if (performance.now() - start > 1000) {
        start = performance.now()
        messages = 0
      }
      if (isBinary || ++messages > 150) {
        ws.close(1008)
        return
      }
      try {
        const cmd = JSON.parse(raw.toString()) as Command
        transport.handle(p, cmd)
      } catch {
        ws.close(1007)
      }
    })
    ws.on('pong', () => {
      waiting.delete(ws)
      // Relay liveness for controllers that rely on protocol pings.
      transport.keepAlive?.(p)
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      waiting.delete(ws)
      transport.drop(p)
      if (!sockets.clients.size && !transport.visitors) stopClock()
    })
  })
  let heartbeat: NodeJS.Timeout, sim: NodeJS.Timeout
  function startClock() {
    stopClock()
    heartbeat = setInterval(() => {
      for (const ws of sockets.clients) {
        if (waiting.has(ws)) ws.terminate()
        else {
          waiting.add(ws)
          ws.ping()
        }
      }
    }, 15000)

    let then = performance.now()
    sim = setInterval(() => {
      if (!transport.visitors && !sockets.clients.size) {
        stopClock()
        return
      }
      const now = performance.now()
      then = Math.max(then, now - 250)
      while (now - then >= 1000 / 60) {
        if (rooms.rooms.size) rooms.step()
        then += 1000 / 60
      }
    }, 8)
  }
  function stopClock() {
    clearInterval(sim)
    clearInterval(heartbeat)
  }
  function shutdown() {
    stopClock()
    sockets.clients.forEach((ws) => ws.terminate())
    transport.close?.()
    sockets.close()
  }
  return { rooms, sockets, shutdown }
}
