import { openBrowser } from './browser.mjs'
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const base = process.env.BASE || 'http://127.0.0.1:5187/'
const output = process.env.OUTPUT || 'test-results'
mkdirSync(output, { recursive: true })
const browser = await openBrowser()
const host = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const guest = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
const errors = []
const clients = []
const click = (page, what) =>
  page
    .locator('[data-action="' + what + '"]:visible')
    .first()
    .click()
const shot = (page, name) => page.screenshot({ path: output + '/' + name + '.png' })
const invite = (i, code) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(new URL('/race-socket', base.replace(/^http/, 'ws')))
    const client = { ws, lobby: null, start: null, state: null }
    clients.push(client)
    const timer = setTimeout(() => reject(new Error('Guest did not join')), 6000)
    ws.on('message', (raw) => {
      const event = JSON.parse(raw.toString())
      if (event.type === 'welcome') {
        const profile = { name: 'Driver ' + i, paint: i, model: i, assist: true }
        ws.send(JSON.stringify({ type: 'join', mode: 'invite', track: 0, profile, code }))
      } else if (event.type === 'lobby' || event.type === 'error') {
        client.lobby = event
        clearTimeout(timer)
        resolve(client)
      } else if (event.type === 'race') client.start = event
      else if (event.type === 'state') client.state = event
    })
    ws.on('error', (error) => {
      errors.push(error.message)
      reject(error)
    })
  })

for (const page of [host, guest]) {
  page.setDefaultTimeout(9000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150))
  })
}

try {
  await host.addInitScript(() => {
    // Inspect the signal reaching the speaker, without accessing the user's microphone.
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...options) {
      if (to instanceof AudioDestinationNode) {
        window.meter = this.context.createAnalyser()
        connect.call(this, window.meter)
      }
      return connect.call(this, to, ...options)
    }
    window.level = () => {
      const data = new Float32Array(window.meter.fftSize)
      window.meter.getFloatTimeDomainData(data)
      return Math.sqrt(data.reduce((n, x) => n + x * x, 0) / data.length)
    }
    // Keep the system clipboard intact.
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.invite = text
        },
      },
    })
    const buttons = Array.from({ length: 17 }, () => ({ value: 0 }))
    window.pad = buttons
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [{ mapping: 'standard', connected: true, axes: [0, 0], buttons }],
    })
  })
  await host.goto(base)
  await host.fill('#welcome-name', 'Scout')
  await host.press('#welcome-name', 'Enter')
  await click(host, 'garage')
  await host.locator('#player-name').fill('Nori')
  await host.locator('#player-name').press('Enter')
  await click(host, 'friends')
  await click(host, 'host')
  const code = await host.locator('.copy-code strong').innerText()
  await click(host, 'copy')
  const url = await host.evaluate(() => window.invite)
  assert.equal(new URL(url).searchParams.get('room'), code)
  await guest.goto(url)
  await guest.fill('#welcome-name', 'Jet')
  await guest.press('#welcome-name', 'Enter')
  await guest.waitForSelector('#lobby .seat.me')
  assert.ok((await guest.locator('#lobby').innerText()).includes('Nori'))
  assert.equal(new URL(guest.url()).search, '')
  for (let i = 2; i <= 5; i++) {
    const player = await invite(i, code)
    assert.equal(player.lobby.type, 'lobby')
  }
  const seventh = await invite(6, code)
  assert.match(seventh.lobby.message, /full/)
  seventh.ws.close()
  await host.waitForFunction(() => document.querySelector('.lobby-status').textContent.includes('Grid full'))
  await host.waitForTimeout(300)
  await shot(host, 'full-room')
  await click(host, 'start')
  await host.waitForSelector('#marker')
  await guest.waitForSelector('#marker')
  await host.evaluate(() => (window.pad[7].value = 1))
  await host.waitForFunction(() => Number(document.querySelector('#velocity').textContent) > 50)
  const lineup = clients[0].start.roster
  assert.equal(lineup.length, 6)
  assert.equal(lineup.filter((d) => d.bot).length, 0)
  for (const client of clients.slice(0, 4)) assert.deepEqual(client.start.roster, lineup)
  console.log('Six network drivers, no bots. Seventh seat rejected. Invitation and gamepad input passed.')
  const peak = await host.evaluate(() => window.level())
  assert.ok(peak > 0.001)
  await host.keyboard.press('m')
  await host.waitForTimeout(665)
  const muted = await host.evaluate(() => window.level())
  assert.ok(muted < 0.0001, 'Mute should silence engine, effects and music')
  await host.keyboard.press('m')
  await host.waitForTimeout(750)
  assert.ok((await host.evaluate(() => window.level())) > 0.001)
  console.log('Audio active, muted and active again', peak.toFixed(4), muted.toFixed(5))
  await shot(host, 'six-drivers')
  // Leave the four clients connected at the start so the old heat stays open
  // while the two finishers form a new room.
  await Promise.all([guest, host].map((p) => p.waitForSelector('#results .finish-panel', { timeout: 138000 })))
  for (const c of clients.slice(0, 4)) assert.ok(!c.state.done)
  await host.evaluate(() => (window.pad[7].value = 0))
  for (const page of [guest, host]) {
    if (await page.locator('.flight-skip').isVisible()) await page.locator('.flight-skip').click()
  }
  await click(guest, 'again')
  await guest.waitForSelector('#lobby .seat.me')
  await click(host, 'again')
  await host.waitForSelector('#lobby .seat.me')
  assert.equal(await host.locator('.copy-code strong').innerText(), code)
  assert.equal(await guest.locator('.copy-code strong').innerText(), code)
  assert.ok((await guest.locator('#lobby').innerText()).includes('Nori'))
  await guest.waitForTimeout(350)
  await shot(guest, 'rematch')
  await click(guest, 'start')
  await host.waitForSelector('#race-ui:not([hidden]) #marker')
  await guest.waitForSelector('#race-ui:not([hidden]) #marker')
  console.log('The same code launched a second private race before the first grid timed out.')
  assert.deepEqual(errors, [])
} finally {
  for (const client of clients) client.ws.terminate()
  if (errors.length) console.error(errors)
  await browser.close()
}
