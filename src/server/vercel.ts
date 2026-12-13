import { createServer } from 'node:http'
import { waitUntil } from '@vercel/functions'
import { CloudRecords } from './cloud-records.ts'
import { serveTimes } from './records.ts'
import { RoomRouter } from './room-router.ts'
import { attachRaces } from './runtime.ts'

const records = new CloudRecords()
const server = createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname === '/api/times' || url.searchParams.get('route') === 'times') {
    req.url = '/api/times' + url.search
    if (serveTimes(req, res, records)) return
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ ok: true, game: 'orbit-rally' }))
})

attachRaces(
  server,
  (record) => {
    waitUntil(
      records.save(record).catch((error: unknown) => {
        console.error('Unable to save finish', error instanceof Error ? error.name : 'unknown')
      }),
    )
  },
  false,
  (rooms) => (process.env.REDIS_URL ? new RoomRouter(rooms, process.env.REDIS_URL) : rooms),
)
export default server
