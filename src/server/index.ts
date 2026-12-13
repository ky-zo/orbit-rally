import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { networkInterfaces } from 'node:os'
import { attachRaces } from './runtime.ts'
import { Records, serveTimes } from './records.ts'

const args = process.argv.slice(2)
function flag(name: string) {
  const i = args.indexOf('--' + name)
  return i < 0 ? undefined : args[i + 1]
}
const dev = args.includes('--dev')
const host = flag('host') || process.env.HOST || '127.0.0.1'
const port = Number(flag('port') || process.env.PORT || (host === '0.0.0.0' ? 5188 : 5187))
const root = resolve('dist')
const content: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
}
// Longer routes need a separate leaderboard from the original five circuits.
const records = new Records(resolve(process.env.ORBIT_DATA_DIR || 'data', 'v2'))

function serve(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end()
    return
  }
  try {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path))
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error()
    res.writeHead(200, {
      'Content-Type': content[extname(file)] || 'application/octet-stream',
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') res.end()
    else
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
  } catch {
    res.writeHead(404).end('Not found')
  }
}
const server = createServer((req, res) => {
  if (serveTimes(req, res, records)) return
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(
      JSON.stringify({
        ok: true,
        game: 'orbit-rally',
        rooms: rooms.rooms.size,
        connections: sockets.clients.size,
      }),
    )
    return
  }
  if (vite) vite.middlewares(req, res)
  else serve(req, res)
})
const vite = dev
  ? await (
      await import('vite')
    ).createServer({
      server: {
        middlewareMode: true,
        hmr: { server },
        // Keep the leaderboard file outside both Vite's static server and its reload watcher.
        fs: {
          deny: [
            '.env',
            '.env.*',
            '*.{crt,pem,key,p12,pfx,cer,der}',
            '.npmrc',
            '.yarnrc.yml',
            '**/.git/**',
            'records.json',
            'records.json.pending',
          ],
        },
        watch: { ignored: ['**/records.json', '**/records.json.pending'] },
      },
      appType: 'spa',
    })
  : null
const { rooms, sockets, shutdown } = attachRaces(server, (record) => records.save(record), dev)
server.listen(port, host, () => {
  const addr = server.address()
  const bound = typeof addr === 'object' && addr ? addr.port : port
  const shared = host === '0.0.0.0'
  const hostname = shared ? '127.0.0.1' : host.includes(':') ? '[' + host + ']' : host
  console.log('Orbit Rally is ready at http://' + hostname + ':' + bound + '/')
  if (shared) {
    for (const addresses of Object.values(networkInterfaces())) {
      for (const info of addresses || []) {
        if (!info.internal && info.family === 'IPv4')
          console.log('Play on your network at http://' + info.address + ':' + bound + '/')
      }
    }
  }
})
async function close() {
  shutdown()
  await vite?.close()
  server.close()
}
process.once('SIGINT', close)
process.once('SIGTERM', close)
