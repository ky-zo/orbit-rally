// Run after ios/prepare.sh. The real packaged page must boot and race without a server.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { openBrowser } from './browser.mjs'

const browser = await openBrowser()
try {
  for (const safeMode of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 852, height: 393 },
      isMobile: true,
      hasTouch: true,
    })
    const errors = [],
      requests = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => {
      if (request.resourceType() !== 'document' && !request.url().startsWith('data:'))
        requests.push(request.url())
    })
    await page.addInitScript((safe) => {
      window.rallySafeMode = safe
      window.webkit = {
        messageHandlers: {
          rally: {
            postMessage: (value) => {
              if (value === 'ready') document.documentElement.dataset.rallyReady = 'yes'
            },
          },
        },
      }
    }, safeMode)
    const html = await readFile('ios/Web/index.html', 'utf8')
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'document'
        ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
        : route.abort(),
    )
    await page.goto('https://orbit-rally.vercel.app/')
    const client = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints })
    const left = { x: 96, y: 175, id: 1 }
    const right = { x: 730, y: 105, id: 1 }
    const stage = (name) =>
      page.locator('#lesson[data-stage="' + name + '"]').waitFor({ state: 'attached', timeout: 8000 })
    await page.locator('html[data-rally-ready=yes] #skip-lesson').waitFor({ timeout: 12000 })
    await stage('left')
    if (!safeMode) {
      await touch('touchStart', left)
      await stage('right')
      await touch('touchMove', right)
      await stage('brake')
      await touch('touchMove', { ...right, y: 240 })
      await stage('drift')
      await touch('touchEnd')
      const cue = (name) =>
        page.locator('#lesson[data-cue="' + name + '"]').waitFor({ state: 'attached', timeout: 6000 })
      await cue('steer')
      const box = await page.locator('#lesson .drift').boundingBox()
      await touch('touchStart', left)
      await cue('add-drift')
      await touch('touchStart', left, { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 })
      await cue('hold')
      await cue('release')
      assert.equal(await page.locator('#lesson-title').textContent(), 'Lift both thumbs!')
      await touch('touchEnd')
      await stage('gates')
      await page.getByText('Tap left to aim between the flags').waitFor({ timeout: 6000 })
      await touch('touchStart', left)
      await page.waitForTimeout(140)
      await touch('touchEnd')
      await stage('done')
      await page.locator('#lesson-finish').tap()
    } else {
      await page.locator('#skip-lesson').tap()
    }
    await page.locator('#race').waitFor()
    await page.reload()
    await page.locator('html[data-rally-ready=yes] #race').waitFor({ timeout: 8000 })
    await page.locator('[data-action=help]:visible').tap()
    await page.locator('[data-action=practice]').tap()
    await stage('left')
    await page.locator('#skip-lesson').tap()
    assert.ok(await page.locator('img.brand').evaluate((img) => img.naturalWidth > 0))
    await page.locator('[data-action="free-drive"]:visible').tap()
    await page.locator('#race-ui').waitFor({ timeout: 6000 })
    await page.waitForFunction(
      () =>
        document.querySelector('#race-ui').innerText.includes('KM/H') ||
        document.querySelector('#race-ui').innerText.toLowerCase().includes('free drive'),
      null,
      { timeout: 5000 },
    )
    const surface = page.locator('#steering-surface')
    assert.equal(await page.locator('[data-drive^="ArrowL"], [data-drive="ArrowRight"]').count(), 0)
    const turn = async () => (await surface.getAttribute('data-turn')) || ''
    await touch('touchStart', left)
    assert.equal(await turn(), 'left')
    await touch('touchMove', right)
    assert.equal(await turn(), 'right')
    await touch('touchEnd')
    assert.equal(await turn(), '')
    await touch('touchStart', right)
    await touch('touchStart', right, { ...left, id: 2 })
    assert.equal(await turn(), 'left')
    await touch('touchEnd', { ...left, id: 2 })
    assert.equal(await turn(), 'right')
    await touch('touchCancel')
    assert.equal(await turn(), '')
    for (const pedal of ['.brake', '.drift']) {
      const button = page.locator('#touch-inputs ' + pedal)
      const box = await button.boundingBox()
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 }
      await touch('touchStart', left)
      await touch('touchStart', left, point)
      assert.match(await button.getAttribute('class'), /held/)
      assert.equal(await turn(), 'left')
      await touch('touchEnd')
      assert.equal(await turn(), '')
      assert.doesNotMatch(await button.getAttribute('class'), /held/)
    }
    await touch('touchStart', left)
    await touch('touchMove', { ...left, y: 270 })
    assert.match(await surface.getAttribute('class'), /braking/)
    assert.equal(await turn(), '')
    await touch('touchStart', { ...left, y: 270 }, { ...right, id: 2 })
    assert.equal(await turn(), 'right')
    await touch('touchEnd')
    assert.doesNotMatch(await surface.getAttribute('class'), /braking/)
    await page.locator('#race-ui [data-action="pause"]').tap()
    await page.locator('dialog[open]').waitFor({ timeout: 3000 })
    assert.equal(await turn(), '')
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    await page.close()
    console.log(
      'Offline launch, practice planet, Free Drive and touch steering passed',
      safeMode ? 'with lighter graphics' : 'with normal graphics',
    )
  }
} finally {
  await browser.close()
}
