import { chromium } from 'playwright'

/** Prefer the installed Google Chrome. Set BROWSER=chromium for Playwright's bundled browser. */
export function openBrowser() {
  const channel = process.env.BROWSER || 'chrome'
  return chromium.launch({
    channel: channel === 'chromium' ? undefined : channel,
    headless: true,
    args: [
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  })
}
