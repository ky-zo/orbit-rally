// Keep the entire game in one signed document. WKWebView never has to fetch
// modules, styles or images from a custom scheme during a cold launch.
import { build } from 'esbuild'
import { readFile, writeFile, mkdir, readdir, cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const web = resolve('build/ios-web')
const out = resolve('ios/Web')
const read = (name) => readFile(resolve(web, name), 'utf8')
const data = async (name, mime) =>
  'data:' + mime + ';base64,' + (await readFile(resolve(web, name))).toString('base64')
let html = await read('index.html')
const [entry] = html.matchAll(/<script type="module"[^>]* src="\/([^"]+)"><\/script>/g)
const [style] = html.matchAll(/<link rel="stylesheet"[^>]* href="\/([^"]+)">/g)
assert(entry && style, 'Expected a Vite entry and stylesheet')
const result = await build({
  entryPoints: [resolve(web, entry[1])],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'safari17',
  minify: true,
})
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
let css = await read(style[1])
for (const [url, font, ext] of css.matchAll(/url\(\/(assets\/[^)]+\.(woff2?))\)/g)) {
  css = css.replaceAll(url, 'url(' + (await data(font, 'font/' + ext)) + ')')
}
assert(!css.includes('url(/'), 'Unbundled asset in iOS CSS')
const pictures = { '/logo.svg': await data('logo.svg', 'image/svg+xml') }
for (const name of await readdir(resolve(web, 'previews'))) {
  if (name.endsWith('.webp')) pictures['/previews/' + name] = await data('previews/' + name, 'image/webp')
}
assert.equal(Object.keys(pictures).length, 59, 'Missing track or vehicle previews')
html = html
  .replace(entry[0], '')
  .replace(style[0], () => '<style>' + css + '</style>')
  .replace(/<link rel="(?:icon|modulepreload)"[^>]*>/g, '')
  .replace(
    '<head>',
    `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src wss://orbit-rally.vercel.app; base-uri 'none'; form-action 'none'">`,
  )
  .replace(
    '</body>',
    () => `<script>window.rallyPictures=${JSON.stringify(pictures)}</script>
    <script>${script}</script></body>`,
  )
assert(!/<script[^>]+src=|<link rel="(?:modulepreload|stylesheet)"/.test(html))
await mkdir(out, { recursive: true })
await writeFile(resolve(out, 'index.html'), html)
for (const file of ['licenses', 'third-party.txt'])
  await cp(resolve(web, file), resolve(out, file), { recursive: true })
