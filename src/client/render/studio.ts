import {
  DirectionalLight,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Group,
} from 'three'
import { disposeObject } from './kit.ts'
import { makeCar } from './cars.ts'

export function studio() {
  const scene = new Scene()
  const camera = new PerspectiveCamera(25.6, 1.68, 0.1, 50)
  const sun = new DirectionalLight('#fff4cf', 2.239)
  sun.position.set(1, 7, -4)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.01, far: 20 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.00026
  sun.shadow.normalBias = 0.009
  sun.shadow.radius = 3
  const fill = new DirectionalLight('#95ceff', 0.873)
  fill.position.set(6, 2, 2)
  const rim = new DirectionalLight('#fff6b7', 2.123)
  rim.position.set(-6, 3, 1)
  scene.add(sun, fill, rim, new HemisphereLight('#fffbf4', '#c5d1ff', 1.22))
  camera.position.set(7.709, 4.388, -6.676)
  camera.lookAt(0, 0.893, 0)
  return { scene, camera }
}

export class Showroom {
  readonly studio = studio()
  readonly renderer
  private car?: Group
  private angle = 0
  private drag?: number
  private spin = 0
  private since = 0
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setSize(926, 551, false)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      this.drag = e.clientX
      this.since = performance.now()
    }
    canvas.onpointermove = (e) => {
      if (this.drag === undefined) return
      this.angle += (e.clientX - this.drag) * 0.019
      this.drag = e.clientX
      this.since = performance.now()
    }
    canvas.onlostpointercapture = () => (this.drag = undefined)
  }
  show(model: number, paint: number, slide = true) {
    if (this.car) disposeObject(this.car)
    this.car = makeCar(model, paint)
    this.studio.scene.add(this.car)
    if (slide) {
      this.spin = -0.75
      this.angle = 0
    }
    this.draw(performance.now(), true)
  }
  draw(now: number, motion: boolean) {
    if (!this.car) return
    this.spin *= 0.89
    if (this.drag === undefined && now - this.since > 3000 && motion) this.angle *= 0.944
    this.car.rotation.y = this.spin + this.angle + (motion ? 0.26 * Math.sin(now * 0.00076) : 0)
    this.renderer.render(this.studio.scene, this.studio.camera)
  }
}
