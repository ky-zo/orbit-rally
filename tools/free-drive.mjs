import { mkdirSync } from 'node:fs'
import { openBrowser } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  const click = async (action) =>
    page
      .locator('[data-action="' + action + '"]:visible')
      .first()
      .click()
  const output = process.env.OUTPUT || 'test-results'
  mkdirSync(output, { recursive: true })
  const shot = async (name) => page.screenshot({ path: output + '/' + name + '.png' })
  await page.goto(process.env.BASE)
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await page.waitForSelector('#series')
  await shot('free-menu')
  await click('free-drive')
  await page.waitForSelector('#gate-label')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(
    () => document.getElementById('gate-label').textContent.includes('Checkpoint 1'),
    null,
    { timeout: 6000 },
  )
  await page.keyboard.down('ArrowLeft')
  await page.waitForTimeout(620)
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(3200)
  await shot('free-roam')
  await page.keyboard.up('ArrowUp')
  await click('recover')
  await page.waitForFunction(() => document.getElementById('feedback').textContent === 'Recovered', null, {
    timeout: 3000,
  })
  await page.waitForTimeout(1200)
  await shot('free-road')
  await click('pause')
  const timer = await page.innerText('#timer')
  await page.waitForTimeout(350)
  assert.equal(await page.innerText('#timer'), timer)
  await click('leave')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('grand-prix')
  await page.waitForTimeout(650)
  await shot('free-mobile')
  await click('free-drive')
  await page.waitForTimeout(1200)
  await shot('free-mobile-road')
  for (const index of [6, 7, 8, 9, 1, 2, 3, 4]) {
    await click('pause')
    await click('leave')
    if (index === 1) await click('originals')
    await page.click('[data-track="' + index + '"]')
    await click('free-drive')
    await page.waitForSelector('#free-best')
    assert.equal(await page.innerText('#gate-label'), 'Start')
    assert.equal(await page.innerText('#timer'), '0:00.000')
  }
  assert.deepEqual(errors, [])
  console.log('Free Drive, gate, recovery, pause, mobile layout passed')
} finally {
  await browser.close()
}
