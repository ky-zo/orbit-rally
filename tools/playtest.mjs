import { openBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = process.env.BASE || 'http://127.0.0.1:5187/'
const output = process.env.OUTPUT || 'test-results'
mkdirSync(output, { recursive: true })
const browser = await openBrowser()
const errors = []
function trace(page, name) {
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(name, e.stack)
  })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(name, m.text().slice(0, 400))
  })
  page.setDefaultTimeout(9000)
}
const click = (page, s) =>
  page
    .locator('[data-action="' + s + '"]:visible')
    .first()
    .click()
const shot = async (page, name, wait = 290) => {
  await page.waitForTimeout(wait)
  await page.screenshot({ path: output + '/' + name + '.png' })
  console.log('captured', name)
}
const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
})
trace(desktop, 'desktop')
trace(mobile, 'phone')
try {
  await Promise.all([desktop.goto(base), mobile.goto(base)])
  await mobile.fill('#welcome-name', 'Scout')
  await mobile.press('#welcome-name', 'Enter')
  await desktop.fill('#welcome-name', 'Scout')
  await desktop.press('#welcome-name', 'Enter')
  await desktop.waitForSelector('#race')
  await shot(mobile, 'mobile')
  await click(desktop, 'garage')
  await shot(desktop, 'garage')
  await desktop.locator('#player-name').fill('Mango')
  await click(desktop, 'next-car')
  await desktop.locator('[data-paint="1"]').click()
  await shot(desktop, 'car1')
  assert.equal(await desktop.locator('#garage [data-action=save]').isDisabled(), true)
  await desktop.press('#player-name', 'Enter')
  assert.ok(await desktop.isVisible('#garage'))
  await click(desktop, 'prev-car')
  await click(desktop, 'save')
  await click(mobile, 'garage')
  await mobile.locator('#player-name').fill('Sunny')
  await shot(mobile, 'phonegarage')
  await click(mobile, 'save')
  await click(desktop, 'settings')
  await shot(desktop, 'settings')
  await click(desktop, 'close')
  await click(desktop, 'race')
  await desktop.waitForSelector('#lobby .seat.me')
  await click(mobile, 'race')
  await desktop.waitForFunction(() => document.querySelector('#lobby').innerText.includes('Sunny'))
  await mobile.waitForFunction(() => document.querySelector('#lobby').innerText.includes('Mango'))
  await shot(desktop, 'lobby', 4000)
  await shot(mobile, 'phonelobby')
  await desktop.waitForSelector('#marker', { timeout: 14000 })
  await desktop.keyboard.down('ArrowUp')
  await shot(desktop, 'countdown', 1850)
  await shot(mobile, 'phonecount', 100)
  await desktop.waitForFunction(() => document.querySelector('#velocity').innerText !== '0')
  await shot(desktop, 'drive', 1470)
  await shot(mobile, 'phonedrive', 110)
  await desktop.keyboard.down('ArrowRight')
  await desktop.keyboard.down('Space')
  await shot(desktop, 'drift', 739)
  await desktop.keyboard.up('ArrowRight')
  await desktop.keyboard.up('Space')
  await shot(desktop, 'boost', 252)
  await desktop.keyboard.press('KeyC')
  await shot(desktop, 'closer', 1320)
  await desktop.keyboard.press('KeyC')
  await shot(desktop, 'wide', 1536)
  await desktop.keyboard.press('KeyC')
  await desktop.keyboard.press('Escape')
  await shot(desktop, 'pause')
  await click(desktop, 'close')
  await desktop.keyboard.up('ArrowUp')
  await desktop.keyboard.down('ArrowUp')
  const summary = (page) =>
    page.evaluate(() => ({
      time: document.querySelector('#timer').innerText,
      speed: document.querySelector('#velocity').innerText,
      lap: document.querySelector('#lap').innerText,
    }))
  console.log('position after controls', await summary(desktop), await summary(mobile))
  if (!process.env.SHORT) {
    // An unattended car driving straight can no longer ride the walls to
    // a lap. Confirm it stays on lap one until the field finishes.
    await desktop.waitForTimeout(35000)
    assert.equal((await summary(desktop)).lap, '1')
    await shot(desktop, 'off-road')
    await mobile.waitForSelector('#results .finish-panel', { timeout: 185000 })
    await desktop.waitForSelector('#results .finish-panel', { timeout: 45000 })
    await desktop.keyboard.up('ArrowUp')
    for (const page of [mobile, desktop]) {
      if (await page.locator('.flight-skip').isVisible()) await page.locator('.flight-skip').click()
    }
    await shot(mobile, 'mobileresults')
    await shot(desktop, 'results', 1750)
    console.log('results', await desktop.locator('#results').innerText())
    await click(desktop, 'again')
    await desktop.waitForSelector('#lobby .seat.me')
    await click(desktop, 'leave')
    await desktop.waitForSelector('#race')
  }
  assert.equal(errors.length, 0)
  console.log('Browser race check passed')
} finally {
  await browser.close()
}
