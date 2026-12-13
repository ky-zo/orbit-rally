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
    await page.locator('html[data-rally-ready=yes] #race').waitFor({ timeout: 12000 })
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
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    await page.close()
    console.log(
      'Offline launch and Free Drive passed',
      safeMode ? 'with lighter graphics' : 'with normal graphics',
    )
  }
} finally {
  await browser.close()
}
