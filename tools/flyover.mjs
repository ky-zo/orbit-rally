/* Render the exact in-game animation on a fixed timeline, independently of browser
 * refresh rate. Requires Chrome with H.264 WebCodecs support and FFmpeg on PATH.
 * Run node tools/flyover.mjs or node tools/flyover.mjs --4k. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createServer } from 'vite'
import { openBrowser } from './browser.mjs'

const gp = process.argv.includes('--gp')
const uhd = process.argv.includes('--4k')
const w = uhd ? 3840 : 1920
const h = uhd ? 2160 : 1080
const fps = 60
const folder = mkdtempSync(join(tmpdir(), 'orbit-rally-film-'))
const frames = join(folder, 'flyover.h264')
const mix = join(folder, 'score.pcm')
const output = resolve(
  process.env.MOVIE || 'preview/Orbit-Rally-' + (gp ? 'Grand-Prix' : 'Flyover') + (uhd ? '-4K' : '') + '.mp4',
)
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, open: false } })
const browser = await openBrowser()
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.on('pageerror', (error) => console.error(error.message))
  page.on('console', (message) => {
    if (message.type() !== 'debug') console.log(message.text().slice(0, 420))
  })
  await page.goto(
    server.resolvedUrls.local[0] + 'tools/flyover.html?export&w=' + w + '&h=' + h + (gp ? '&start=5' : ''),
  )
  await page.waitForFunction(() => window.draw)
  // Playwright transfers encoded segments back into this directory. The studio
  // exposes no upload route or filesystem path on the game server.
  await page.exposeFunction('packet', (data) => appendFileSync(frames, Buffer.from(data, 'base64')))
  await page.exposeFunction('soundtrack', (data) => writeFileSync(mix, Buffer.from(data, 'base64')))
  await page.evaluate(
    async ({ w, h, fps, uhd }) => {
      const { Score } = await import('/src/client/cinema/score.ts')
      const b64 = (bytes) => {
        let binary = ''
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
        return btoa(binary)
      }
      const ac = new OfflineAudioContext(2, 48000 * window.duration, 48000)
      const score = new Score(ac, 0)
      score.schedule(window.duration)
      const audio = await ac.startRendering()
      const buffer = new Float32Array(audio.length * 2)
      const left = audio.getChannelData(0),
        right = audio.getChannelData(1)
      for (let i = 0; i < audio.length; i++) {
        buffer[i * 2] = left[i]
        buffer[i * 2 + 1] = right[i]
      }
      await window.soundtrack(b64(new Uint8Array(buffer.buffer)))
      const config = {
        codec: uhd ? 'avc1.640034' : 'avc1.64002A',
        width: w,
        height: h,
        framerate: fps,
        bitrate: uhd ? 71000000 : 20300000,
        avc: { format: 'annexb' },
        latencyMode: 'realtime',
      }
      if (!(await VideoEncoder.isConfigSupported(config)).supported)
        throw new Error('H.264 at this resolution is unavailable')
      let parts = [],
        size = 0,
        count = 0,
        error
      const encoder = new VideoEncoder({
        output(chunk) {
          const data = new Uint8Array(chunk.byteLength)
          chunk.copyTo(data)
          parts.push(data)
          size += data.length
          count++
        },
        error: (e) => {
          error = e
        },
      })
      encoder.configure(config)
      const flush = async () => {
        if (!size) return
        const block = new Uint8Array(size)
        let off = 0
        for (const part of parts) {
          block.set(part, off)
          off += part.byteLength
        }
        parts = []
        size = 0
        await window.packet(b64(block))
      }
      const canvas = document.getElementById('frame')
      const total = window.duration * fps
      for (let n = 0; n < total; n++) {
        if (error) throw error
        window.draw(n / fps)
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round((n * 1e6) / fps),
          duration: Math.round(1e6 / fps),
        })
        encoder.encode(frame, { keyFrame: n % (2 * fps) === 0 })
        frame.close()
        if (encoder.encodeQueueSize > 3)
          await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }))
        if (size > 2097152) await flush()
        if ((n + 1) % 120 === 0) console.log(n + 1 + ' / ' + total)
      }
      await encoder.flush()
      await flush()
      encoder.close()
      if (error) throw error
      if (count !== total) throw new Error('Expected ' + total + ' frames and got ' + count)
    },
    { w, h, fps, uhd },
  )
  mkdirSync('preview', { recursive: true })
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-fflags',
      '+genpts',
      '-r',
      String(fps),
      '-i',
      frames,
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-i',
      mix,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '224k',
      '-movflags',
      '+faststart',
      '-metadata',
      gp ? 'title=Orbit Rally | Grand Prix' : 'title=Orbit Rally | Five planets in flight',
      output,
    ],
    { stdio: 'inherit' },
  )
  console.log('Movie saved to ' + output)
} finally {
  await browser.close()
  await server.close()
  rmSync(folder, { force: true, recursive: true })
}
