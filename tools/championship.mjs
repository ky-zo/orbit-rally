import { openBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const base = process.env.BASE || 'http://127.0.0.1:5187/'
const output = process.env.OUTPUT || 'test-results'
mkdirSync(output, { recursive: true })
const browser = await openBrowser()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log('Page error', e.message)
})
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 130))
})
const click = (action) =>
  page
    .locator('[data-action="' + action + '"]:visible')
    .first()
    .click()
const shot = async (name, wait = 360) => {
  await page.waitForTimeout(wait)
  await page.screenshot({ path: output + '/' + name + '.png' })
}
const cup = () => page.evaluate(() => JSON.parse(localStorage.getItem('orbit-rally.v2')).cup)
try {
  await page.goto(base)
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await page.waitForSelector('#race')
  await shot('hub', 1200)
  await click('settings')
  await page.locator('[data-pref=auto]').check()
  assert.equal(await page.locator('[data-pref=camera]').inputValue(), 'steady')
  await shot('preferences')
  await click('close')
  await click('championship')
  await page.fill('#cup-nickname', 'Apex Kid')
  await click('level-3')
  await shot('legend')
  await click('level-2')
  await shot('cup-setup')
  await click('cup-start')
  let field
  for (let round = 1; round <= 5; round++) {
    await page.waitForSelector('#lobby:not([hidden]) .seat.me')
    await shot('cup-grid-' + round, 2350)
    const roster = await page.locator('#lobby .seat strong').allInnerTexts()
    assert.equal(roster.length, 6)
    assert.equal(roster[0], 'Apex Kid')
    if (!field) field = roster
    else assert.deepEqual(roster, field)
    await page.waitForSelector('#race-ui:not([hidden]) #marker')
    await page.waitForFunction(() => Number(document.getElementById('velocity').textContent) > 30)
    await shot('cup-driving-' + round, 3156)
    if (round === 1) {
      await click('pause')
      const timer = await page.innerText('#timer')
      await page.waitForTimeout(583)
      assert.equal(await page.innerText('#timer'), timer)
      await click('close')
      await shot('cup-bend', 2383)
    }
    console.log('Driving round', round, roster.join(', '))
    await page.waitForSelector('#results:not([hidden]) .cup-summary', { timeout: 198000 })
    const progress = await cup()
    assert.equal(progress.rounds.length, round)
    assert.ok(progress.rounds.at(-1)[0] > 0, 'Test player should finish')
    await page.waitForSelector('.flight-skip', { timeout: 5000 })
    await shot('flyover-' + round, 2070)
    if (round === 1) await page.waitForSelector('.flight-skip', { state: 'detached', timeout: 15000 })
    else await clickSkip()
    await shot('cup-round-' + round)
    console.log('Results', round, progress.rounds.at(-1), await page.locator('.cup-summary h2').innerText())
    await click('times')
    await page.waitForSelector('#time-list .me')
    await shot('top-laps-' + round)
    await click('time-race')
    assert.match(await page.locator('#time-list .me').innerText(), /Apex Kid/)
    await shot('top-race-' + round)
    await click('close')
    if (round === 1) {
      await click('leave')
      await page.reload()
      await click('championship')
      await shot('continue')
    }
    if (round < 5) await click('cup-continue')
  }
  assert.deepEqual(errors, [])
  await click('cup-replay')
  await page.waitForSelector('#cup-nickname')
  console.log('Five-round championship, save/continue, pilots, flyovers and all times verified')
} finally {
  await browser.close()
}
async function clickSkip() {
  await page.locator('.flight-skip').click()
}
