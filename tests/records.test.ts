import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { cpuPilot } from '../src/shared/race.ts'
import { Rooms, type Peer } from '../src/shared/rooms.ts'
import { Records, serveTimes } from '../src/server/records.ts'
import type { FinishRecord, TimeBoard } from '../src/shared/records.ts'

function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'orbit-rally-times-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const key = (id: number) => id.toString(16).padStart(64, '0')
const finish = (id: number, extra: Partial<FinishRecord> = {}): FinishRecord => ({
  key: key(id),
  name: 'Mika',
  track: 0,
  model: 1,
  paint: 2,
  lap: 20.0001,
  race: 72.91152,
  mode: 'public',
  botLevel: 2,
  ...extra,
})

test('one browser can set lap and race records in separate heats on each track', (t) => {
  const dir = workspace(t)
  const records = new Records(dir)
  records.save(finish(1))
  records.save(finish(1, { race: 77, lap: 18.514, model: 4, mode: 'cup', botLevel: 3 }))
  records.save(finish(1, { race: 77, lap: 22, model: 2 }))
  records.save(finish(1, { track: 2, paint: 6 }))
  const board = records.board(0, key(1))
  assert.equal(board.lap.length, 1)
  assert.equal(board.race.length, 1)
  const [fastLap] = board.lap,
    [fastRace] = board.race
  assert.equal(fastLap.lap, 18.514)
  assert.equal(fastLap.model, 4)
  assert.equal(fastLap.mode, 'cup')
  assert.equal(fastLap.botLevel, 3)
  assert.equal(fastRace.race, 72.912)
  assert.equal(fastRace.lap, 20)
  assert.equal(fastRace.model, 1)
  assert.ok(fastLap.mine && fastRace.mine && fastRace.date > 0)
  assert.deepEqual(records.board(1), { lap: [], race: [] })
  assert.equal(records.board(2).lap[0].paint, 6)
  const restored = new Records(dir)
  assert.deepEqual(restored.board(0, key(1)), board)
  assert.equal(restored.board(0, key(2)).race[0].mine, false)
  const disk = readFileSync(join(dir, 'records.json'), 'utf8')
  assert.equal(disk.includes(key(1)), false)
})

test('top twenty plus the viewer use driver identity even with identical nicknames', (t) => {
  const records = new Records(workspace(t))
  for (let i = 1; i <= 25; i++) records.save(finish(i, { lap: 22 - i * 0.12, race: 68 + i }))
  const board = records.board(0, key(25))
  assert.equal(board.race.length, 21)
  assert.equal(board.lap.length, 20)
  assert.equal(board.race.at(-1)!.rank, 25)
  assert.ok(board.race.at(-1)!.mine)
  assert.ok(board.lap[0].mine)
  assert.equal(board.lap[0].lap, 19)
  assert.equal(board.race[0].race, 69)
  assert.equal(records.board(0).race.length, 20)
  for (const row of [...board.race, ...board.lap]) {
    assert.ok(!('key' in row) && !('owner' in row))
  }
})

test('local and LAN hosts merge concurrent finishes and recover an interrupted write', async (t) => {
  const dir = workspace(t)
  const local = new Records(dir),
    lan = new Records(dir)
  local.save(finish(1))
  assert.equal(lan.board(0).race.length, 1)
  lan.save(finish(2))
  assert.equal(local.board(0).race.length, 2)
  const temp = join(dir, 'records.json.pending')
  writeFileSync(temp, 'partial')
  local.save(finish(1, { lap: 19 }))
  local.save(finish(3))
  assert.equal(lan.board(0).race.length, 2)
  rmSync(temp)
  lan.save(finish(1, { lap: 21, race: 67 }))
  for (let i = 0; i < 20 && lan.board(0).race.length < 3; i++) await wait(20)
  const board = new Records(dir).board(0, key(1))
  assert.equal(board.race.length, 3)
  assert.equal(board.race[0].race, 67)
  assert.equal(board.lap[0].lap, 19)
  assert.deepEqual(lan.board(0), local.board(0))
})

test('invalid entries are discarded, nicknames are cleaned and malformed files survive intact', (t) => {
  const dir = workspace(t)
  const records = new Records(dir)
  for (const invalid of [
    { key: '' },
    { lap: NaN },
    { race: Infinity },
    { lap: 0 },
    { lap: 30 },
    { track: -1 },
    { model: 9 },
    { paint: 99 },
    { botLevel: 4 },
  ]) {
    records.save(finish(1, invalid))
  }
  assert.equal(records.board(0).race.length, 0)
  const file = join(dir, 'records.json')
  writeFileSync(file, 'incomplete')
  t.mock.method(console, 'warn', () => {})
  records.save(finish(2, { name: ' <Kai>  Ko  ' }))
  assert.equal(records.board(0).race[0].name, 'Kai Ko')
  assert.equal(readFileSync(file, 'utf8'), 'incomplete')
})

test('the HTTP leaderboard only reads server times and never discloses driver keys', async (t) => {
  const records = new Records(workspace(t))
  records.save(finish(1))
  const server = createServer((req, res) => {
    if (!serveTimes(req, res, records)) res.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const url = 'http://127.0.0.1:' + address.port + '/api/times'
  const response = await fetch(url + '?track=0', { headers: { 'X-Driver-Key': key(1) } })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  assert.match(response.headers.get('content-type')!, /application\/json/)
  const text = await response.text()
  assert.equal(text.includes(key(1)), false)
  const board = JSON.parse(text) as TimeBoard
  assert.deepEqual(board, records.board(0, key(1)))
  assert.equal(board.lap[0].mine, true)
  const post = await fetch(url + '?track=0', { method: 'POST', body: JSON.stringify(finish(2)) })
  assert.equal(post.status, 405)
  for (const query of ['', '?track=', '?track=-1', '?track=10', '?track=1.5', '?track=0&track=1']) {
    assert.equal((await fetch(url + query)).status, 400)
  }
  const anonymous = await fetch(url + '?track=0&key=' + key(1))
  const list = (await anonymous.json()) as TimeBoard
  assert.equal(list.race.length, 1)
  assert.equal(list.race[0].mine, false)
})

test('a championship round publishes only the human finish calculated by the simulation', (t) => {
  const records = new Records(workspace(t))
  const finishes: FinishRecord[] = []
  const rooms = new Rooms(false, (result) => {
    finishes.push(result)
    records.save(result)
  })
  const peer: Peer = {
    id: 'driver',
    send(event) {
      if (event.type !== 'state') assert.ok(!JSON.stringify(event).includes(key(5)))
    },
  }
  rooms.handle(peer, {
    type: 'join',
    profile: { name: 'Tess', model: 0, paint: 2 },
    mode: 'cup',
    level: 0,
    cupSeed: 123,
    track: 0,
    driverKey: key(5),
  })
  rooms.handle(peer, { type: 'start' })
  rooms.step()
  const heat = peer.room!.heat!
  const car = heat.cars[0]
  assert.equal(records.board(0).race.length, 0)
  for (let i = 0; i < 13500 && peer.room; i++) {
    rooms.handle(peer, { type: 'drive', controls: cpuPilot(heat.c, heat.cars, 0, 0.6, 2, 0) })
    rooms.step()
  }
  assert.equal(finishes.length, 1)
  assert.equal(finishes[0].race, car.finished)
  assert.equal(finishes[0].lap, Math.min(...car.laps))
  const board = records.board(0, key(5))
  assert.equal(board.race.length, 1)
  assert.equal(board.race[0].name, 'Tess')
  assert.equal(board.race[0].mode, 'cup')
  assert.equal(board.race[0].botLevel, 0)
  assert.ok(board.race[0].mine)
})
