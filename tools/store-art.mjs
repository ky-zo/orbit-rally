// Compose landscape App Store artwork from unscaled iPhone simulator captures.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const scenes = [
  ['race', 'SIX CARS', 'ONE PLANET', '#0bc7fa', '#0050ba'],
  ['grand-prix', 'TEN TINY', 'WORLDS', '#b24bef', '#23158a'],
  ['free-drive', 'DRIVE', 'ANYWHERE', '#4457f6', '#14095a'],
  ['championship', 'BUILD', 'YOUR CUP', '#ff783b', '#bc1140'],
  ['garage', 'EARN XP', 'UNLOCK CARS', '#15dab8', '#065a94'],
  ['monaco', 'RACE', 'OFFLINE', '#28c1ff', '#2341b8'],
  ['practice', 'LEARN TO', 'DRIVE', '#fb598b', '#650e91'],
]
const url = async (file, type = 'image/png') =>
  'data:' + type + ';base64,' + (await readFile(file)).toString('base64')
const font = await url(
  'node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2',
  'font/woff2',
)
const logo = await url('public/logo.svg', 'image/svg+xml')
const out = 'store/screenshots'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 2868, height: 1320 } })
  for (const [i, [file, top, bottom, light, dark]] of scenes.entries()) {
    const shot = await url(join(process.argv[2] || '/tmp', 'rally-' + file + '.png'))
    await page.setContent(`<style>
      @font-face{font-family:lilita;src:url(${font})}
      *{box-sizing:border-box}
      body{margin:0;overflow:hidden;background:radial-gradient(ellipse at 58% 20%,${light},${dark} 92%);font-family:lilita}
      .stars{position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 59% 50%,#fff1 0 5deg,transparent 5deg 13deg)}
      .spots{position:absolute;inset:0;background:radial-gradient(#fff5 16%,transparent 17%) 0 0/34px 34px;mask-image:linear-gradient(145deg,black,transparent 30%,transparent 70%,black)}
      .check{position:absolute;inset:auto -100px -44px;height:192px;transform:rotate(-3deg) skewX(-20deg);background:repeating-conic-gradient(#fff 0 25%,#102451 0 50%) 0 0/142px 142px;opacity:.24}
      .device{position:absolute;right:74px;top:186px;width:1990px;padding:24px;background:#080a10;border:5px solid #fafbff;border-radius:155px;transform:rotate(-2deg);box-shadow:0 0 0 7px #142345,0 15px 0 7px #081128,0 58px 86px #02134f8a,inset 0 0 0 5px #7e8593}
      .device img{display:block;width:100%;border-radius:127px}
      .logo{position:absolute;left:150px;top:122px;width:485px;filter:drop-shadow(0 16px #09194463);transform:rotate(-5deg)}
      .title{position:absolute;top:500px;left:48px;width:705px;text-align:center;transform:rotate(-5deg) skewX(-10deg);filter:drop-shadow(0px 16px #112453) drop-shadow(0px 18px #0a1c4d59)}
      .line{font-size:200px;line-height:.97;color:white;white-space:nowrap;-webkit-text-stroke:36px #112453;paint-order:stroke fill}
      .line:last-child{color:#ffe335}
      .dash{position:absolute;left:180px;top:1010px;display:flex;gap:20px;transform:rotate(-5deg) skew(-24deg)}
      i{width:96px;height:27px;background:white;border-radius:5px}
      i:nth-child(1){opacity:.3}i:nth-child(2){opacity:.6}i:last-child{background:#ffdb19}
    </style><div class="stars"></div><div class="spots"></div><div class="check"></div>
    <img class="logo" src="${logo}"><div class="title"><div class="line">${top}</div><div class="line">${bottom}</div></div>
    <div class="dash"><i></i><i></i><i></i><i></i></div><div class="device"><img src="${shot}"></div>`)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, (img) => img.decode()))
      for (const line of document.querySelectorAll('.line')) {
        const range = document.createRange()
        range.selectNodeContents(line)
        const w = range.getBoundingClientRect().width
        line.style.fontSize = Math.min(240, (200 * 680) / w) + 'px'
      }
      const title = document.querySelector('.title')
      title.style.top = 710 - title.offsetHeight / 2 + 'px'
    })
    await page.screenshot({ path: join(out, '0' + (i + 1) + '-' + file + '.jpg'), quality: 96 })
  }
} finally {
  await browser.close()
}
