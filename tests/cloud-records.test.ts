import test from 'node:test'
import assert from 'node:assert/strict'
import { BlobPreconditionFailedError, type GetCommandOptions, type PutCommandOptions } from '@vercel/blob'
import { CloudRecords } from '../src/server/cloud-records.ts'
import type { FinishRecord } from '../src/shared/records.ts'

function finish(id: number, extra: Partial<FinishRecord> = {}): FinishRecord {
  return {
    key: id.toString(16).padStart(64, '0'),
    name: ' <Pip>  Pop ',
    track: 0,
    model: 1,
    paint: 1,
    lap: 20.0001,
    race: 71.0016,
    mode: 'cup',
    botLevel: 2,
    ...extra,
  }
}

// Each read captures an immutable snapshot, as if from a separate function instance.
class PrivateStore {
  files = new Map<string, { text: string; etag: string }>()
  writes = 0
  createsLost = 0
  changesLost = 0
  reads = 0
  async get(path: string, options: GetCommandOptions) {
    assert.equal(options.access, 'private')
    assert.equal(options.useCache, false)
    this.reads++
    const file = this.files.get(path)
    return file ? { stream: new Response(file.text).body, blob: { etag: file.etag } } : null
  }
  async put(path: string, text: string, options: PutCommandOptions) {
    assert.equal(options.access, 'private')
    assert.equal(options.contentType, 'application/json')
    assert.equal(options.addRandomSuffix, false)
    assert.equal(options.allowOverwrite, !!options.ifMatch)
    const file = this.files.get(path)
    if (file && !options.allowOverwrite) {
      this.createsLost++
      throw new Error('Blob already exists')
    }
    if (options.ifMatch !== file?.etag) {
      this.changesLost++
      throw new BlobPreconditionFailedError()
    }
    this.files.set(path, { text, etag: `"version-${++this.writes}"` })
  }
}

test('simultaneous first finishes and later updates merge against the winning version', async () => {
  const store = new PrivateStore()
  const a = new CloudRecords(store),
    b = new CloudRecords(store)
  assert.deepEqual(await a.board(0), { lap: [], race: [] })
  await Promise.all([a.save(finish(1)), b.save(finish(2))])
  assert.equal(store.createsLost, 1)
  await Promise.all([
    a.save(finish(1, { lap: 18, race: 79, model: 3 })),
    b.save(finish(1, { lap: 21, race: 68, model: 2 })),
  ])
  assert.equal(store.changesLost, 1)
  assert.equal(store.writes, 4)
  assert.equal(store.files.size, 1)
  const board = await new CloudRecords(store).board(0, finish(1).key)
  assert.equal(board.lap[0].lap, 18)
  assert.equal(board.lap[0].model, 3)
  assert.equal(board.race[0].race, 68)
  assert.equal(board.race[0].model, 2)
  assert.ok(board.lap[0].mine && board.race[0].mine)
  assert.equal(board.race.length, 2)
  assert.equal(board.race[1].race, 71.002)
  assert.equal(board.race[1].mine, false)
  assert.equal(board.race[1].name, 'Pip Pop')
  await a.save(finish(1))
  assert.equal(store.writes, 4)
})

test('track snapshots contain no raw keys or extra fields and boards never expose hashes', async () => {
  const store = new PrivateStore()
  const cloud = new CloudRecords(store)
  const record = { ...finish(41), extra: 'discard this field' }
  await cloud.save(record)
  await cloud.save(finish(41, { track: 4, lap: 17 }))
  assert.equal(store.files.size, 2)
  for (const { text } of store.files.values()) {
    assert.equal(text.includes(record.key), false)
    assert.equal(text.includes(record.extra), false)
    assert.match(JSON.parse(text).times[0].owner, /^[a-f0-9]{64}$/)
  }
  for (let i = 0; i < 21; i++) await cloud.save(finish(i, { lap: 19, race: 68 }))
  const list = await cloud.board(0, record.key)
  assert.equal(list.lap.length, 21)
  assert.equal(list.lap[20].rank, 22)
  assert.equal(list.lap[20].mine, true)
  assert.equal(list.lap[20].lap, 20)
  assert.doesNotMatch(JSON.stringify(list), /key|owner|[a-f0-9]{64}/)
  assert.equal((await cloud.board(0)).lap.length, 20)
  assert.equal((await cloud.board(4)).lap[0].lap, 17)
})

test('invalid finishes consume no storage requests and corrupt snapshots remain untouched', async () => {
  const store = new PrivateStore()
  const cloud = new CloudRecords(store)
  for (const invalid of [{ key: 'anon' }, { lap: Infinity }, { race: 2 }, { track: -1 }])
    await cloud.save(finish(1, invalid))
  await assert.rejects(cloud.board(-1), RangeError)
  assert.equal(store.reads, 0)
  await cloud.save(finish(1))
  const [file] = store.files.values()
  file.text = 'incomplete'
  await assert.rejects(cloud.save(finish(2)), SyntaxError)
  file.text = JSON.stringify({ version: 1, times: [] })
  file.etag = ''
  await assert.rejects(cloud.save(finish(2)), /Incomplete/)
  assert.equal(store.writes, 1)
})

test('failed creates and non-conflict storage errors are surfaced', async () => {
  const store = new PrivateStore()
  const cloud = new CloudRecords(store)
  await cloud.save(finish(1))
  store.put = async () => {
    throw new Error('Read-only store')
  }
  await assert.rejects(cloud.save(finish(2, { track: 1 })), /Read-only store/)
  await assert.rejects(cloud.save(finish(2)), /Read-only store/)
  assert.equal((await cloud.board(0)).lap.length, 1)
})
