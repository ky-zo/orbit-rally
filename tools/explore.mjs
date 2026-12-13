import { openBrowser } from './browser.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.BASE || 'http://127.0.0.1:5187/'
const out = process.env.OUTPUT || 'test-results'
mkdirSync(out, { recursive: true })
const browser = await openBrowser()
const problems = []
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
function events(tab) {
  tab.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 250))
  })
  tab.on('pageerror', (e) => problems.push(e.stack))
  tab.setDefaultTimeout(11000)
}
events(page)
const click = (p, el) =>
  p
    .locator('[data-action="' + el + '"]:visible')
    .first()
    .click()
const shot = (p, n) => p.screenshot({ path: out + '/' + n + '.png' })
async function fps(tab, frames = 60) {
  return tab.evaluate(async (n) => {
    const times = []
    for (let i = 0; i <= n; i++) {
      times.push(await new Promise((resolve) => requestAnimationFrame(resolve)))
    }
    const c = document.getElementById('game')
    return [
      c.width + ' x ' + c.height,
      Math.round((1000 * (times.length - 1)) / (times.at(-1) - times[0])) + ' fps',
    ]
  }, frames)
}
async function bounds(tab, label) {
  const issue = await tab.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll('#menu button,#track-name,.brand,#dialog[open] button,.panel .seat'),
    ]
      .map((node) => ({
        title: node.title || node.innerText || node.tagName,
        box: node.getBoundingClientRect(),
      }))
      .filter((b) => b.box.width && b.box.height)
    let issues = []
    for (const [i, { title, box: a }] of nodes.entries()) {
      if (a.top < -1 || a.bottom > innerHeight + 1 || a.left < -0.1 || a.right > innerWidth + 1)
        issues.push([title, 'out of view'])
      for (const { title: name, box: b } of nodes.slice(i + 1)) {
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left),
          y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (x > 2 && y > 2) issues.push([title, name, 'overlap', Math.round(x), Math.round(y)])
      }
    }
    return issues
  })
  if (issue.length) problems.push(label + ' layout ' + JSON.stringify(issue))
}
try {
  await page.goto(base)
  await page.fill('#welcome-name', 'Scout')
  await page.press('#welcome-name', 'Enter')
  await page.waitForSelector('#race')
  await page.waitForTimeout(950)
  console.log('initial', await fps(page))
  await bounds(page, 'laptop')
  await shot(page, 'laptop')
  await click(page, 'settings')
  await page.selectOption('[data-pref=quality]', 'ultra')
  await click(page, 'close')
  await page.waitForTimeout(600)
  console.log('ultra', await fps(page))
  await page.setViewportSize({ width: 3840, height: 2160 })
  await page.waitForTimeout(1200)
  console.log('4k', await fps(page))
  await shot(page, '4k')
  await page.setViewportSize({ width: 1260, height: 826 })
  await click(page, 'settings')
  await page.selectOption('[data-pref=quality]', 'auto')
  await click(page, 'close')
  for (let i = 1; i < 5; i++) {
    const start = Date.now()
    await page.locator('[data-track="' + i + '"]').click()
    await page.waitForFunction(
      (id) => document.querySelector('[data-track="' + id + '"]').getAttribute('aria-pressed') === 'true',
      i,
    )
    console.log('track', i, 'switch', Date.now() - start, 'ms')
    await page.waitForTimeout(945)
    await shot(page, 'world' + i)
    await bounds(page, 'world ' + i)
    console.log(await fps(page, 32))
  }
  await page.locator('[data-track="2"]').click()
  for (const [width, height] of [
    [360, 720],
    [412, 915],
    [320, 568],
    [768, 1024],
    [1024, 768],
    [820, 390],
    [900, 950],
    [1280, 720],
    [1024, 600],
    [1440, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(239)
    await bounds(page, width + 'x' + height)
    await shot(page, 'size' + width)
  }
  await page.setViewportSize({ width: 1432, height: 823 })
  await page.locator('[data-track="1"]').click()
  await click(page, 'friends')
  await page.waitForTimeout(365)
  await shot(page, 'friends')
  await click(page, 'host')
  await page.waitForSelector('.copy-code')
  const code = await page.locator('.copy-code strong').innerText()
  await page.waitForTimeout(365)
  await shot(page, 'host')
  const guest = await browser.newPage({ viewport: { width: 924, height: 628 } })
  events(guest)
  await guest.goto(base)
  await guest.fill('#welcome-name', 'Jet')
  await guest.press('#welcome-name', 'Enter')
  await click(guest, 'friends')
  await guest.fill('#room-code', code.toLowerCase())
  await guest.locator('#join-form button').click()
  await guest.waitForSelector('#lobby .seat.me')
  assert.equal(await guest.locator('#lobby .selected-track h3').innerText(), 'TURBO HEIGHTS')
  await guest.waitForTimeout(365)
  await shot(guest, 'guest')
  console.log('private room matched', code)
  await click(page, 'start')
  await page.waitForSelector('#countdown:not([hidden])')
  await page.keyboard.down('ArrowUp')
  await guest.keyboard.down('ArrowUp')
  await page.waitForTimeout(4420)
  await shot(page, 'turbogo')
  await page.waitForTimeout(1480)
  await shot(page, 'turboair')
  await page.waitForTimeout(934)
  await shot(page, 'turbocourse')
  await guest.close()
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('bot'))
  await page.keyboard.up('ArrowUp')
  await click(page, 'pause')
  await click(page, 'leave')
  await click(page, 'settings')
  await page.selectOption('[data-pref=solo]', 'solo')
  await page.locator('input[data-pref=auto]').check()
  await click(page, 'close')
  for (let i = 2; i < 5; i++) {
    await page.locator('[data-track="' + i + '"]').click()
    await page.waitForTimeout(638)
    await click(page, 'race')
    await click(page, 'start')
    await page.waitForSelector('#race-ui:not([hidden]) #marker')
    await page.waitForFunction(() => Number(document.getElementById('velocity').innerText) > 34)
    await page.waitForTimeout(2797)
    await shot(page, 'race' + i)
    await click(page, 'pause')
    const time = await page.locator('#timer').innerText()
    await page.waitForTimeout(380)
    assert.equal(await page.locator('#timer').innerText(), time)
    await click(page, 'leave')
  }
  assert.deepEqual(problems, [])
  console.log('Worlds, room codes, takeover and solo pause passed')
} finally {
  if (problems.length) console.error(problems)
  await browser.close()
}
