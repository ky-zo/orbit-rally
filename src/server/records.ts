import { createHash } from 'node:crypto'
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, resolve } from 'node:path'
import { CLOCK_LIMIT, LAPS, PAINTS, TRACKS, VEHICLES, cleanName } from '../shared/data.ts'
import type { FinishRecord, TimeBoard, TimeEntry } from '../shared/records.ts'

type Mark = Omit<FinishRecord, 'key'> & { owner: string; date: number }
type Pair = { lap: Mark; race: Mark }
const validHash = (key: unknown): key is string => typeof key === 'string' && /^[0-9a-f]{64}$/.test(key)
const ownerOf = (key: unknown) =>
  validHash(key)
    ? createHash('sha256')
        .update('orbit-rally:records:v1:' + key)
        .digest('hex')
    : undefined
const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n < max
export const validTrack = (n: number) => inRange(n, TRACKS.length)
const seconds = (n: number) => Math.round(n * 1000) / 1000

/** Copy only known fields. Neither private driver keys nor extra properties can enter the public board. */
function mark(result: Omit<FinishRecord, 'key'>, owner: unknown, date: number): Mark | undefined {
  if (!result || !validHash(owner) || !Number.isSafeInteger(date) || date < 0) return
  const { track, name, model, paint, botLevel, mode, lap, race } = result
  if (
    !validTrack(track) ||
    !inRange(model, VEHICLES.length) ||
    !inRange(paint, PAINTS.length) ||
    !inRange(botLevel, 4) ||
    !['public', 'friends', 'cup', 'solo'].includes(mode) ||
    !Number.isFinite(lap) ||
    !Number.isFinite(race) ||
    lap < 0.001 ||
    lap * LAPS > race + 0.003 ||
    race > CLOCK_LIMIT + 0.02
  )
    return
  return {
    owner,
    date,
    name: cleanName(name),
    model,
    paint,
    track,
    mode,
    botLevel,
    lap: seconds(lap),
    race: seconds(race),
  }
}

const better = (a: Mark, b: Mark, metric: keyof Pair) =>
  a[metric] < b[metric] || (a[metric] === b[metric] && a.date < b.date)

export function finishMark(result: FinishRecord) {
  return mark(result, ownerOf(result.key), Date.now())
}

/** The same snapshot format, comparison rules and public projection for local and hosted games. */
export class TimeTable {
  private tracks = TRACKS.map(() => new Map<string, Pair>())

  merge(entry: Mark) {
    const track = this.tracks[entry.track]
    const best = track.get(entry.owner)
    if (!best) {
      track.set(entry.owner, { lap: entry, race: entry })
      return true
    }
    const lap = better(entry, best.lap, 'lap')
    const race = better(entry, best.race, 'race')
    if (lap) best.lap = entry
    if (race) best.race = entry
    return lap || race
  }

  load(text: string, expectedTrack?: number) {
    const snapshot = JSON.parse(text)
    if (snapshot?.version !== 1 || !Array.isArray(snapshot.times)) throw new Error('Unknown leaderboard format')
    for (const row of snapshot.times) {
      const entry = mark(row, row?.owner, row?.date)
      if (expectedTrack !== undefined && entry?.track !== expectedTrack)
        throw new Error('Invalid track leaderboard')
      if (entry) this.merge(entry)
    }
  }

  snapshot() {
    const times: Mark[] = []
    for (const track of this.tracks) {
      for (const { lap, race } of track.values()) {
        times.push(lap)
        if (race !== lap) times.push(race)
      }
    }
    return JSON.stringify({ version: 1, times })
  }

  board(track: number, key?: string): TimeBoard {
    const mine = ownerOf(key)
    const drivers = [...this.tracks[track].values()]
    function list(metric: keyof Pair): TimeEntry[] {
      const sorted = drivers
        .map((row) => row[metric])
        .sort((a, b) => a[metric] - b[metric] || a.date - b.date || a.owner.localeCompare(b.owner))
      const rows: TimeEntry[] = []
      for (const [index, { owner, ...entry }] of sorted.entries()) {
        if (index < 20 || owner === mine) rows.push({ ...entry, mine: owner === mine, rank: index + 1 })
      }
      return rows
    }
    return { lap: list('lap'), race: list('race') }
  }
}

/** Only completed heats on this host can call save. One driver may set each record in a different race. */
export class Records {
  private file: string
  private times = new TimeTable()
  private revision = ''
  private retry?: NodeJS.Timeout
  private warning = false
  constructor(directory = process.env.ORBIT_DATA_DIR || 'data') {
    this.file = resolve(directory, 'records.json')
  }

  // Local and LAN game servers may be running side by side. Merge new records
  // from the other process before ranking or replacing its snapshot.
  private refresh() {
    const info = statSync(this.file, { throwIfNoEntry: false })
    if (!info) return
    const revision = [info.ino, info.size, info.mtimeMs].join('/')
    if (revision === this.revision) return
    this.times.load(readFileSync(this.file, 'utf8'))
    this.revision = revision
  }

  private warn(error: unknown) {
    if (this.warning) return
    this.warning = true
    console.warn(
      'Orbit Rally is keeping times in memory. Check ' + this.file,
      error instanceof Error ? error.message : error,
    )
  }

  private persist() {
    if (this.retry) return
    // Exclusive creation acts as a short write lock. Readers only ever see
    // a complete JSON document. A stale temporary file can survive a crash.
    const temp = this.file + '.pending'
    let locked = false
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const previous = statSync(temp, { throwIfNoEntry: false })
      if (previous && Date.now() - previous.mtimeMs > 30000) rmSync(temp, { force: true })
      const fd = openSync(temp, 'wx', 0o600)
      locked = true
      try {
        this.refresh()
        writeFileSync(fd, this.times.snapshot())
      } finally {
        closeSync(fd)
      }
      renameSync(temp, this.file)
      this.warning = false
    } catch (error) {
      const fsError = error as NodeJS.ErrnoException
      if (!locked && fsError.code === 'EEXIST' && fsError.path === temp) {
        this.retry = setTimeout(() => {
          this.retry = undefined
          this.persist()
        }, 45).unref()
        return
      }
      if (locked) {
        try {
          rmSync(temp, { force: true })
        } catch {
          // Leave the current snapshot intact even if the directory became read-only.
        }
      }
      this.warn(error)
    }
  }

  save(result: FinishRecord) {
    const entry = finishMark(result)
    if (!entry) return
    try {
      this.refresh()
    } catch (error) {
      this.warn(error)
    }
    if (this.times.merge(entry)) this.persist()
  }

  board(track: number, key?: string): TimeBoard {
    try {
      this.refresh()
    } catch (error) {
      this.warn(error)
    }
    return this.times.board(track, key)
  }
}

export function serveTimes(
  req: IncomingMessage,
  res: ServerResponse,
  records: { board(track: number, key?: string): TimeBoard | Promise<TimeBoard> },
) {
  const path = req.url ?? ''
  if (path.split('?', 1)[0] !== '/api/times') return false
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vary', 'X-Driver-Key')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end(JSON.stringify({ error: 'Times are read only.' }))
    return true
  }
  const values = new URL(path, 'http://localhost').searchParams.getAll('track')
  const track = Number(values[0])
  if (values.length !== 1 || String(track) !== values[0] || !validTrack(track)) {
    res.writeHead(400).end(JSON.stringify({ error: 'Choose a valid track.' }))
    return true
  }
  const key = req.headers['x-driver-key']
  if (req.method === 'HEAD') res.end()
  else
    void Promise.resolve(records.board(track, typeof key === 'string' ? key : undefined))
      .then((data) => {
        res.end(JSON.stringify(data))
      })
      .catch((error: unknown) => {
        console.error('Leaderboard read failed', error instanceof Error ? error.name : 'unknown')
        res.writeHead(503).end(JSON.stringify({ error: 'Times unavailable' }))
      })
  return true
}
