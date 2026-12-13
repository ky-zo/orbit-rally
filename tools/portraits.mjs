import { openBrowser } from './browser.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'vite'
const server = await createServer({ server: { port: 0, host: '127.0.0.1', open: false } })
await server.listen()
const browser = await openBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 860, height: 550 } })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0] + 'tools/studio.html')
  await page.waitForFunction(() => !!window.THREE)
  mkdirSync('public/previews', { recursive: true })
  await page.exposeFunction('saveImage', (name, url) =>
    writeFileSync('public/previews/' + name + '.webp', Buffer.from(url.split(',')[1], 'base64')),
  )
  await page.evaluate(async (gp) => {
    const T = window.THREE
    const { lightScene, trackLighting, World, distanceFor, previewAngle } =
      await import('/src/client/render/world.ts')
    const { studio } = await import('/src/client/render/studio.ts')
    const { disposeObject } = await import('/src/client/render/kit.ts')
    const { makeCar } = await import('/src/client/render/cars.ts')
    const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    const { scene, camera } = studio()
    r.setSize(544, 324)
    if (!gp)
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 8; j++) {
          const k = makeCar(i, j)
          scene.add(k)
          r.render(scene, camera)
          await window.saveImage('car-' + i + '-' + j, r.domElement.toDataURL('image/webp', 0.939))
          disposeObject(k)
        }
    const sky = new T.Scene(),
      cam = new T.PerspectiveCamera(36, 1, 4, 1100)
    const lights = lightScene(sky, 1024)
    r.setSize(288, 288)
    const { TRACKS, SERIES_SIZE } = await import('/src/shared/data.ts')
    for (let i = gp ? SERIES_SIZE : 0; i < TRACKS.length; i++) {
      trackLighting(lights, i)
      const obj = new World(i)
      cam.position.z = distanceFor(i >= SERIES_SIZE ? 0.787 : 0.838)
      obj.group.rotation.set(...previewAngle[i], obj.c.def.roll, 'ZXY')
      obj.animate(3)
      sky.add(obj.group)
      r.render(sky, cam)
      await window.saveImage('track-' + i, r.domElement.toDataURL('image/webp', 0.956))
      obj.dispose()
    }
  }, process.argv.includes('--gp'))
} finally {
  await browser.close()
  await server.close()
}
