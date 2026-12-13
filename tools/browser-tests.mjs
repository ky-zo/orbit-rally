import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'

// Use the production build on an unused local port, so this never touches a live lobby.
const sandbox = mkdtempSync(join(tmpdir(), 'orbit-tests-'))
const server = spawn(process.execPath, ['build/server.mjs', '--port', '0', '--host', '127.0.0.1'], {
  env: { ...process.env, ORBIT_DATA_DIR: sandbox },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const lines = createInterface({ input: server.stdout })
const shutdown = () => {
  if (server.exitCode === null) server.kill('SIGTERM')
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
try {
  const [message] = await Promise.race([
    once(lines, 'line'),
    once(server, 'exit').then(() => {
      throw Error('Build the game before running the browser checks.')
    }),
  ])
  const base = message.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
  if (!base) throw Error(message)
  console.log('Testing', base)
  const tests =
    process.argv.length > 2
      ? process.argv.slice(2)
      : ['compat', 'explore', 'series-switch', 'free-drive', 'grand-prix', 'playtest', 'friends']
  for (const test of tests) {
    const run = spawn(process.execPath, ['tools/' + test + '.mjs'], {
      stdio: 'inherit',
      env: { ...process.env, BASE: base },
    })
    const [exit] = await once(run, 'exit')
    if (exit !== 0) throw new Error(test + ' failed')
  }
} finally {
  lines.close()
  shutdown()
  rmSync(sandbox, { recursive: true, force: true })
}
