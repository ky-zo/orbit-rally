import { openBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = process.env.BASE || 'http://127.0.0.1:5187/'
const out = process.env.OUTPUT || 'test-results'
mkdirSync(out, { recursive: true })
const browser = await openBrowser()
const errors = []
const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true })
const click = (action) =>
  page
    .locator('[data-action="' + action + '"]:visible')
    .first()
    .click()
const shot = async (name) => {
  await page.waitForTimeout(300)
  await page.screenshot({ path: out + '/' + name + '.png' })
}
page.setDefaultTimeout(9000)
page.on('pageerror', (e) => errors.push(e.message))

try {
  await page.routeWebSocket('**/race-socket', (ws) => ws.close())
  await page.goto(base)
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await click('settings')
  const engine = page.locator('#settings [data-pref=engine]')
  assert.equal(await engine.inputValue(), '40')
  await engine.fill('14')
  assert.ok(await page.locator('input[data-pref=auto]').isChecked())
  await page.locator('input[data-pref=auto]').uncheck()
  await page.selectOption('[data-pref=quality]', 'low')
  await click('close')
  await click('friends')
  await click('host')
  await page.waitForSelector('#menu:not([hidden])')
  assert.match(await page.innerText('#toast'), /connection/)
  await click('race')
  await page.waitForSelector('#lobby .seat.me')
  assert.match(await page.innerText('#lobby'), /SOLO RACE/i)
  assert.match(await page.innerText('#toast'), /Playing with bots/)
  await click('start')
  await page.waitForSelector('.pedal.throttle')
  await shot('small-phone')
  const cd = await page.context().newCDPSession(page)
  const point = async (key, id) => {
    const { x, y, width, height } = await page.locator('[data-drive="' + key + '"]').boundingBox()
    return { x: x + width * 0.5, y: y + height * 0.5, id }
  }
  const press = (type, touchPoints) => cd.send('Input.dispatchTouchEvent', { type, touchPoints })
  const gas = await point('ArrowUp', 0)
  const turn = await point('ArrowLeft', 1)
  const drift = await point('Space', 2)
  await press('touchStart', [gas])
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent > 72)
  await press('touchStart', [gas, turn])
  await press('touchStart', [gas, turn, drift])
  await page.waitForSelector('#feedback:not(:empty)')
  assert.equal(await page.locator('.pedal.held').count(), 3)
  await shot('three-inputs')
  await press('touchEnd', [])
  await page.waitForFunction(() => !document.querySelector('.held'))
  await page.setViewportSize({ width: 740, height: 360 })
  await shot('touch-landscape')
  await click('pause')
  assert.equal(await page.locator('#pause [data-pref=engine]').inputValue(), '14')
  await page.locator('#pause [data-pref=engine]').fill('0')
  await click('leave')
  await page.waitForSelector('#race')
  await page.reload()
  await click('settings')
  assert.equal(await page.locator('input[data-pref=auto]').isChecked(), false)
  assert.equal(await engine.inputValue(), '0')
  await click('close')
  console.log('Bot fallback, three simultaneous touches, rotation and saved controls passed.')
  const boardId = async () => {
    const request = page.waitForRequest((req) => req.url().includes('/api/times'))
    await click('times')
    const id = (await request).headers()['x-driver-key']
    await click('close')
    return id
  }
  await click('nickname')
  await page.fill('#player-name', 'Cobalt')
  await page.keyboard.press('Enter')
  const firstId = await boardId()
  assert.match(firstId, /^[a-f0-9]{64}$/)
  await page.reload()
  assert.equal(await boardId(), firstId)
  assert.match(await page.innerText('#driver-name'), /Cobalt/)
  await click('settings')
  await page.locator('[data-pref=shareTimes]').uncheck()
  await click('close')
  assert.equal(await boardId(), undefined)
  await click('settings')
  await page.locator('[data-pref=shareTimes]').check()
  await page.locator('.privacy summary').click()
  page.once('dialog', (dialog) => dialog.accept())
  await click('reset-id')
  await click('close')
  const newId = await boardId()
  assert.match(newId, /^[a-f0-9]{64}$/)
  assert.notEqual(newId, firstId)
  await click('film')
  await page.waitForSelector('.flight-skip')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.flight-skip', { state: 'detached' })
  assert.equal(await page.locator('#ui').evaluate((el) => el.inert), false)
  console.log('Nickname, persistent driver ID, sharing controls, reset and film skip passed.')
  const noGpu = await browser.newPage()
  await noGpu.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return kind === 'webgl2' ? null : get.call(this, kind, ...rest)
    }
  })
  await noGpu.goto(base)
  await noGpu.waitForSelector('.unsupported')
  assert.match(await noGpu.innerText('.unsupported'), /WebGL 2/i)
  console.log('WebGL availability message passed.')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
