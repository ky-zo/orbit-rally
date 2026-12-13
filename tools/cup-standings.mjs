import assert from 'node:assert/strict'
import { openBrowser } from './browser.mjs'

// Keep the real lobby and race setup. Supply deterministic finishes to check
// all five result screens without waiting several minutes for each race.
const browser = await openBrowser()
try {
  const page = await browser.newPage()
  const click = (action) => page.locator(`[data-action="${action}"]:visible`).first().click()
  await page.routeWebSocket('**/race-socket', (socket) => {
    const server = socket.connectToServer()
    server.onMessage((message) => {
      const state = JSON.parse(message.toString())
      if (state.type !== 'state') return socket.send(message)
      state.done = true
      state.tick = 6000
      state.cars.forEach((car, i) => {
        car.finished = 60 + i
        car.laps = [20, 20, 20 + i]
      })
      socket.send(JSON.stringify(state))
    })
  })
  await page.goto(process.env.BASE)
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await click('championship')
  const order = [9, 2, 5, 0, 4]
  for (const [i, track] of order.entries())
    await page.locator('.cup-picks select').nth(i).selectOption(String(track))
  await click('cup-start')
  for (let round = 1; round <= 5; round++) {
    await click('start')
    const board = page.locator('#results:visible .cup-board')
    await board.waitFor()
    assert.equal(await board.locator('.seat').count(), 6)
    assert.equal(await board.locator('.me b').innerText(), String(round * 15))
    assert.equal(await page.locator('.flight-skip').count(), 0)
    const xp = await page.evaluate(() => JSON.parse(localStorage.getItem('orbit-rally.v2')).xp)
    assert.equal(xp, round * 150)
    assert.match(await page.locator('.xp-earned').innerText(), /\+150 XP/)
    console.log('Standings and XP verified for round', round)
    if (round === 1) {
      await click('leave')
      await page.reload()
      await click('garage')
      await click('next-car')
      assert.equal(await page.locator('#model-name').textContent(), 'Pocket RS')
      assert.ok(await page.locator('#garage [data-action=save]').isEnabled())
      await click('save')
      await page.reload()
      assert.equal(await page.locator('#menu-car').getAttribute('alt'), 'Pocket RS')
      assert.equal(
        await page.evaluate(() => JSON.parse(localStorage.getItem('orbit-rally.v2')).cup.driver.model),
        0,
      )
      await click('championship')
    }
    if (round < 5) await click('cup-continue')
  }
} finally {
  await browser.close()
}
