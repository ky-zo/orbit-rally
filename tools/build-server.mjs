import { build } from 'esbuild'

// Include the simulation and WebSocket host in a portable production file.
// The development middleware is loaded only by "npm run dev".
await build({
  entryPoints: ['src/server/index.ts'],
  outfile: 'build/server.mjs',
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  logLevel: 'info',
  external: ['vite'],
  banner: {
    js: "import {createRequire as createNodeRequire} from 'node:module';const require = createNodeRequire(import.meta.url);",
  },
  define: {
    'process.env.WS_NO_BUFFER_UTIL': '"true"',
    'process.env.WS_NO_UTF_8_VALIDATE': '"true"',
  },
})
