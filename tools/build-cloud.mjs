import { build } from 'esbuild'

// Vercel discovers the HTTP server exported by api/race.mjs. Keep the SDK
// external so runtime context and waitUntil share the platform's instance.
await build({
  entryPoints: ['src/server/vercel.ts'],
  outfile: 'build/vercel.mjs',
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  external: ['ws', 'ioredis', '@vercel/blob', '@vercel/functions'],
})
