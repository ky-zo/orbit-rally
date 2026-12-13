import assert from 'node:assert/strict'
import test from 'node:test'
import { Rooms, type Peer } from '../src/shared/rooms.ts'
import { validRoom, type Event, type Mode } from '../src/shared/protocol.ts'
import { cpuPilot, IDLE } from '../src/shared/race.ts'
import { SLOTS } from '../src/shared/data.ts'

function fixture(name = 'Potato') {
  const messages: Event[] = []
  const p: Peer = {
    id: name,
    send(event) {
      messages.push(structuredClone(event))
    },
  }
  return { p, messages }
}
function join(rooms: Rooms, p: Peer, mode: Mode = 'public', track = 1, code?: string) {
  rooms.handle(p, {
    type: 'join',
    track,
    profile: { name: p.id, model: 0, paint: 1 },
    mode,
    code,
  })
}
function step(rooms: Rooms, n: number) {
  while (n--) rooms.step()
}

test('public lobbies are per planet, add bots gradually and accept late human drivers', () => {
  const rooms = new Rooms()
  const a = fixture(),
    b = fixture('Taco'),
    c = fixture('Tea')
  join(rooms, a.p)
  join(rooms, b.p, 'public', 2)
  const room = a.p.room!
  assert.notEqual(a.p.room, b.p.room)
  step(rooms, 140)
  assert.equal(room.roster.filter(Boolean).length, 1)
  step(rooms, 302)
  assert.equal(room.roster.filter((x) => x?.bot).length, SLOTS - 1)
  join(rooms, c.p)
  assert.equal(room, c.p.room)
  assert.equal(room.roster.filter((x) => x?.bot).length, SLOTS - 2)
  step(rooms, 100)
  assert.deepEqual(room.heat!.drivers.map((d) => d.id).slice(0, 2), ['Potato', 'Tea'])
  assert.equal(new Set(room.roster.map((x) => x!.name)).size, SLOTS)
  const late = fixture('Pickle')
  join(rooms, late.p)
  assert.notEqual(late.p.room, room)
  rooms.drop(a.p)
  assert.ok(room.heat!.drivers[0].bot)
  rooms.drop(c.p)
  assert.ok(!rooms.rooms.has(room))
})
test('room codes reserve a private starting grid and transfer the host', () => {
  const r = new Rooms()
  const { p } = fixture('Host')
  join(r, p, 'host', 3)
  const room = p.room!
  assert.ok(validRoom(room.code))
  const guest = fixture('Mint')
  const outsider = fixture('Melon')
  join(r, guest.p, 'invite', 0, room.code)
  join(r, outsider.p, 'public', 3)
  assert.equal(guest.p.room, room)
  assert.equal(guest.p.room?.track, 3)
  assert.notEqual(outsider.p.room, room)
  r.handle(guest.p, { type: 'start' })
  step(r, 700)
  assert.equal(room.heat, undefined)
  r.drop(p)
  assert.equal(room.host, guest.p.id)
  r.handle(guest.p, { type: 'start' })
  step(r, 1)
  assert.ok(guest.messages.some((x) => x.type === 'race' && x.roster.length === 6))
  const late = fixture('Late')
  join(r, late.p, 'invite', 3, room.code)
  assert.equal(late.p.room, undefined)
  assert.equal(late.messages[0].type, 'error')
})
test('two connections receive identical physical states and stale input expires', () => {
  const r = new Rooms()
  const a = fixture('One'),
    b = fixture('Two')
  join(r, a.p)
  join(r, b.p)
  r.handle(a.p, { type: 'start' })
  step(r, 215)
  r.handle(a.p, { type: 'drive', controls: { ...IDLE, gas: 1 } })
  step(r, 49)
  assert.deepEqual(a.messages.at(-1), b.messages.at(-1))
  const room = a.p.room!
  assert.ok(room.heat!.cars[0].speed > room.heat!.cars[1].speed)
  step(r, 24)
  assert.equal(room.heat!.inputs[0].gas, 0)
  r.handle(a.p, { type: 'leave' })
  assert.equal(a.p.room, undefined)
  assert.ok(room.heat!.drivers[0].bot)
})
test('full rooms split automatically, duplicate joins do not consume seats', () => {
  const r = new Rooms()
  const drivers = Array.from({ length: 7 }, (_, i) => fixture('Car ' + i).p)
  for (const p of drivers) {
    join(r, p)
    join(r, p)
  }
  assert.equal(r.rooms.size, 2)
  assert.equal(drivers[0].room!.peers.size, SLOTS)
  assert.notEqual(drivers[6].room, drivers[0].room)
  for (const p of drivers) r.drop(p)
  assert.equal(r.rooms.size, 0)
})
test('offline racing uses the same lap count, events and final standings', () => {
  const r = new Rooms(true)
  const { p, messages } = fixture()
  join(r, p, 'solo', 4)
  r.handle(p, { type: 'start' })
  for (let i = 0; i < 11000 && p.room; i++) {
    const heat = p.room.heat
    if (heat) r.handle(p, { type: 'drive', controls: cpuPilot(heat.c, heat.cars, 0, 0.6, 2, 0) })
    r.step()
  }
  const last = messages.at(-1)
  assert.ok(last?.type === 'state' && last.done)
  assert.ok(last.cars.every((v) => v.finished && v.laps.length === 3))
  assert.equal(r.rooms.size, 0)
  assert.equal(p.room, undefined)
})
test('invalid requests are rejected and profile values are bounded', () => {
  const r = new Rooms()
  const { p, messages } = fixture()
  join(r, p, 'public', -1)
  assert.ok(!p.room)
  assert.equal(messages[0].type, 'error')
  r.handle(p, {
    type: 'join',
    mode: 'public',
    track: 0,
    profile: { name: '<b>Hello+++++ there world', model: -1, paint: 79 },
  })
  const last = messages.at(-1)
  assert.ok(last?.type === 'lobby')
  const me = last.roster[0]!
  assert.ok(!me.name.includes('<') && me.name.length <= 14)
  assert.equal(me.model, 0)
  assert.equal(me.paint, 0)
})

test('friends can reserve the next race on the same code without waiting for stragglers', () => {
  const r = new Rooms()
  const host = fixture('Casey'),
    guest = fixture('Red')
  join(r, host.p, 'host', 2)
  const room = host.p.room!
  join(r, guest.p, 'invite', 1, room.code)
  r.handle(host.p, { type: 'start' })
  step(r, 1)
  assert.ok(room.heat)
  join(r, guest.p, 'rematch')
  assert.equal(guest.p.room, room, 'a racing client must not jump the queue')
  room.heat.cars[guest.p.slot!].finished = 67
  join(r, guest.p, 'rematch')
  assert.equal(guest.p.room?.code, room.code)
  assert.equal(guest.p.room?.track, room.track)
  assert.equal(guest.p.room?.round, 2)
  assert.notEqual(guest.p.room, host.p.room)
  room.heat.cars[host.p.slot!].finished = 70
  join(r, host.p, 'rematch')
  assert.equal(guest.p.room, host.p.room)
  assert.equal(r.rooms.size, 1)
  assert.equal(host.p.room?.host, guest.p.id)
})
