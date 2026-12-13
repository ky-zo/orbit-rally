import { openBrowser } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(process.env.BASE || 'http://127.0.0.1:5187/')
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await page.waitForSelector('#series')
  // Toggle during initial generation too. Check the canvas, since the title
  // and the planet can update on different frames.
  await page.evaluate(() => {
    for (const action of ['grand-prix', 'originals', 'grand-prix']) {
      document.querySelector('#series [data-action="' + action + '"]').click()
    }
  })
  async function checkSky(night) {
    await page.waitForFunction(
      (night) => {
        const canvas = document.getElementById('game')
        const gl = canvas.getContext('webgl2')
        const pixel = new Uint8Array(4)
        gl.readPixels(10, canvas.height - 10, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        return pixel[3] > 0 && pixel[1] < 90 === night
      },
      night,
      { timeout: 5000 },
    )
  }
  await checkSky(true)
  await page.click('#series [data-action="originals"]')
  await checkSky(false)
  await page.waitForTimeout(350)
  const times = await page.evaluate(async () => {
    const timings = []
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    for (let i = 0; i < 6; i++) {
      const button = document.querySelector(
        '#series [data-action="' + (i % 2 ? 'originals' : 'grand-prix') + '"]',
      )
      await frame()
      const start = performance.now()
      button.click()
      const handler = performance.now() - start
      await frame()
      await frame()
      timings.push({
        track: document.getElementById('track-name').textContent,
        handler: Math.round(handler),
        twoFrames: Math.round(performance.now() - start),
      })
      await new Promise((resolve) => setTimeout(resolve, 350))
    }
    return timings
  })
  console.table(times)
  // Allow for an occasional GC pause, but repeated long tasks indicate
  // the click is rebuilding the entire world.
  assert.ok(times.filter((t) => t.handler < 50).length >= 4, 'Repeated switches blocked the main thread')
  for (const [i, t] of times.entries()) assert.equal(t.track, i % 2 ? 'Sunshine GP' : 'Singapore')
  await checkSky(false)
  // Returning to the previous series must not invalidate the next switch.
  await page.click('#series [data-action="grand-prix"]')
  await checkSky(true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
