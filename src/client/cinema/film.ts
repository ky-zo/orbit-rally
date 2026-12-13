import { PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { clamp, mix, mod, smooth, SERIES_SIZE, TRACKS } from '../../shared/data.ts'
import { circleDiff } from '../../shared/circuit.ts'
import { gridCar } from '../../shared/race.ts'
import { heroPlane } from './plane.ts'
import { AirShow } from '../render/air.ts'
import { disposeObject } from '../render/kit.ts'
import { Sky } from '../render/sky.ts'
import { distanceFor, trackLighting, lightScene, World } from '../render/world.ts'
import { Director, blocking } from './shots.ts'
import { Titles } from './titles.ts'

export const FILM_SECONDS = 32
export const LAP_SECONDS = 6
export interface FilmOptions {
  short?: boolean
  startTrack?: number
  quality?: 'high' | 'mobile'
}

const boundaries = [7, 12, 17, 22, 27]
const lens = 2 * Math.tan(Math.PI / 10)
const cast = [0, 1, 2, 3, 4, 5]
const palette = [0, 2, 1, 5, 3, 4]
/** Cars run along the original road mesh in a staggered tracking formation.
 * Individual lanes take different lines and each jump follows a ballistic arc.
 */
class Convoy {
  readonly cars = cast.map(gridCar)
  constructor(public world: World) {
    const model = [1, 0, 3, 2, 5][world.index] ?? 1
    world.grid(cast.map((i) => ({ model: (model + i) % 6, paint: palette[i], name: '', assist: true })))
  }
  update(t: number, dt: number, height: number) {
    const { c, karts, fx, trails } = this.world
    const { s, speed, other } = blocking(c, t)
    for (let i = 0; i < 6; i++) {
      const car = this.cars[i]
      const lane = i % 2 ? 1 : -1
      // At bumper height, put the blue pair in front of the hero pair to
      // keep the lens clear. The other two cars take the crossing.
      const row = Math.floor(i / 2)
      const offset = c.index === 0 ? 9.6 : c.index === 2 ? -11.42 : -8.45
      const line = row === 2 && other !== undefined ? other : s + row * offset
      car.s = line - (i % 2) * 1.45 + 1.63 * Math.sin((i % 2) * 2.7 + row * 0.16 + t * 1.3)
      car.x = lane * (2.49 + 0.24 * Math.sin(i + t * 1.4)) + Math.sin(i * 0.19 + t * 1.8) * 0.59
      const fork = c.forkAt(car.s)
      if (fork) car.x += lane * (fork.center - c.gate * 0.5)
      car.speed = speed
      const bend = c.curvature(car.s)
      car.steering = clamp(bend * 17, -1, 1)
      car.yaw = car.steering * (c.index === 3 ? 0.34 : 0.144)
      if (fork) car.yaw += Math.atan2(fork.slope * lane, Math.max(0.61, 1 - bend * car.x))
      car.slip = -0.897 * car.yaw * speed
      car.slide = Math.abs(car.steering) > 0.59 && (c.index === 3 || c.index === 2)
      car.charge = car.slide ? 0.82 : 0
      car.air = 0
      car.vy = 0
      car.boost = fork && lane === fork.fork.side && car.s >= fork.fork.boost - 3 ? 1 : 0
      for (const ramp of c.jumps) {
        const d = circleDiff(car.s - ramp, c.length)
        if (d > -17 && d < 21) car.boost = 1
        if (d < 0 || d > 42) continue
        const age = d / speed
        const g = c.index === 4 ? 13 : 24
        const launch = c.index === 4 ? 9.84 : 10.5
        car.air = Math.max(0, c.height(ramp, car.x) - c.height(car.s, car.x) + age * (launch - 0.5 * g * age))
        if (car.air > 0) car.vy = launch - g * age
      }
      karts[i].place(c, car, dt, fx, 1.025)
    }
    fx.update(dt, height)
    trails.update(c, this.cars, dt)
    return s
  }
}

/** The horizon is mounted to a camera crane. Rotating the island into camera space
 * keeps the key light consistent from a full orbit down to bumper height.
 */
export class FlyoverFilm {
  readonly stage = new Scene()
  readonly propScene = new Scene()
  readonly camera = new PerspectiveCamera(36, 16 / 9, 0.34, 1600)
  private director = new Director(this.camera)
  readonly propLens = new PerspectiveCamera(36, 16 / 9, 0.14, 400)
  readonly skies = new Sky()
  readonly air = new AirShow()
  readonly biplane = heroPlane()
  readonly renderer: WebGLRenderer
  readonly titles = new Titles()
  readonly duration: number
  private world?: World
  private convoy?: Convoy
  private previous = -1
  private readonly index: number
  private readonly lights
  constructor(public options: FilmOptions = {}) {
    this.duration = options.short ? LAP_SECONDS : FILM_SECONDS
    this.index = mod(Math.floor(options.startTrack ?? 0), TRACKS.length)
    this.renderer = new WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.lights = lightScene(
      this.stage,
      options.quality === 'high' ? 4096 : options.quality === 'mobile' ? 1024 : 2048,
    )
    lightScene(this.propScene, 512).sun.castShadow = false
    this.propScene.add(this.biplane.plane)
    this.stage.add(this.air.group)
    this.propLens.position.z = 78
    this.camera.position.z = 260
    this.renderer.autoClear = false
  }
  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false)
    this.propLens.aspect = this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.propLens.updateProjectionMatrix()
    this.titles.resize(w, h)
    if (this.world) this.skies.paint(this.renderer, this.stage, this.world.index)
  }
  private use(index: number) {
    if (this.world?.index === index) return
    this.world?.dispose()
    trackLighting(this.lights, index)
    this.world = new World(index)
    this.stage.add(this.world.group)
    this.convoy = new Convoy(this.world)
    this.skies.paint(this.renderer, this.stage, index)
  }
  private finalShot(world: World, t: number) {
    const ar = this.camera.aspect
    const portrait = ar < 1
    this.director.reset()
    const craneUp = smooth(-0.4, 2.61, t)
    const orbit = -1.95 * (1 - craneUp) - 0.1 * t
    world.group.rotation.set(-0.35 + 0.076 * Math.sin(t), orbit, 0.18 + 0.106 * Math.cos(t), 'ZXY')
    const wide = distanceFor(Math.min(0.651, ar * (portrait ? 0.665 : 0.397)))
    this.camera.position.z = mix(123, wide, craneUp)
    const h = lens * this.camera.position.z
    world.group.position.set(
      (portrait ? 0 : 0.188) * h * ar * craneUp,
      h * mix(-0.415, portrait ? -0.179 : -0.012, craneUp),
      0,
    )
  }
  private flight(t: number, last: boolean) {
    const { plane, rotor } = this.biplane
    this.biplane.clock.value = t
    const ar = this.propLens.aspect
    const w = this.propLens.position.z * lens * ar
    const x = last
      ? 1.19 - 0.391 * t
      : 0.066 + 0.097 * (1 - smooth(0.02, 1.36, t)) - 0.247 * t - 0.86 * smooth(1.21, 2.96, t)
    const y = last ? -0.329 + 0.034 * Math.sin(1.64 * t) : 0.023 + 0.116 * Math.sin(1.33 * t - 0.5)
    const near = last ? 0.294 : 0.812 + 0.096 * Math.cos(1.86 * t) - 0.168 * smooth(0.7, 1.95, t)
    plane.position.set(w * x, (y * w) / ar, 0)
    plane.scale.setScalar(near * Math.min(w / 25, w / ar / 13.4))
    plane.rotation.set(
      -0.476 + 0.186 * Math.sin(1.99 * t),
      last ? 0.41 : 1.06 - 0.83 * smooth(0.0, 1.79, t),
      last ? 0.053 : -0.057 + 0.131 * Math.cos(2.08 * t),
      'ZYX',
    )
    rotor.rotation.x = t * 29.12
    this.renderer.clearDepth()
    this.renderer.render(this.propScene, this.propLens)
  }
  render(seconds: number) {
    const time = clamp(seconds, 0, this.duration)
    const dt = clamp(this.previous < 0 ? 1 / 60 : time - this.previous, 0, 0.08)
    this.previous = time
    const short = !!this.options.short
    const chapter = short ? 0 : boundaries.filter((s) => s <= time).length
    const last = chapter === 5
    const t = short ? (time * 5) / 6 : time - (chapter === 0 ? 2 : boundaries[chapter - 1])
    const first = this.index >= SERIES_SIZE ? SERIES_SIZE : 0
    const index = first + ((this.index + chapter) % SERIES_SIZE)
    this.use(index)
    const world = this.world!
    world.animate(time)
    const s = this.convoy!.update(t, dt, this.renderer.domElement.height)
    if (last) this.finalShot(world, t)
    else this.director.direct(world, s, t)
    this.air.update(this.camera, time, index, index !== 0 && index !== 3)
    // Lift the balloon and its companions above the title as the plane exits.
    const raise = last ? 0.166 : 0.154 * smooth(-0.85, 0.04, t) * (1 - smooth(1.48, 2.71, t))
    this.air.group.position.y = raise * lens * (this.camera.position.z + 116)
    this.renderer.clear()
    this.renderer.render(this.stage, this.camera)
    if (!short && (time < 3.4 || last)) this.flight(last ? t : time, last)
    this.titles.draw(time, t, index, chapter, short)
  }
  dispose() {
    this.world?.dispose()
    this.world = this.convoy = undefined
    this.lights.sun.shadow.dispose()
    disposeObject(this.air.group)
    disposeObject(this.biplane.plane)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
