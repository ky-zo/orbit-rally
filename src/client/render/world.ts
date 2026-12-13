import {
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  Matrix4,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RADIUS, SERIES_SIZE, clamp, mix, smooth, type Driver, type Profile } from '../../shared/data.ts'
import { getCircuit, lateral, type Circuit } from '../../shared/circuit.ts'
import { gridCar, type VehicleState } from '../../shared/race.ts'
import { Batch, disposeObject, finishBuild, V } from './kit.ts'
import { buildFord } from './ford.ts'
import { buildRoad, Landscape } from './land.ts'
import { buildScenery } from './scenery.ts'
import { Sky } from './sky.ts'
import { AirShow } from './air.ts'
import { Kart, RaceEffects } from './effects.ts'
import { Cutaway } from './cutaway.ts'
import { panorama } from './sections.ts'
import { SteadyCamera } from './steady.ts'
import { Trails } from './trails.ts'
import type { Stage } from './set.ts'

const lens = 36
export const previewAngle = [
  [-0.203, -0.285],
  [-0.121, -0.087],
  [-0.315, 0.167],
  [-0.068, -0.107],
  [0.019, 0.014],
  [0.017, -0.07],
  [-0.16, 0.21],
  [-0.05, 0.24],
  [0.017, 0.56],
  [-0.24, 1.43],
]
export function lightScene(scene: Scene, res = 2048) {
  const hemi = new HemisphereLight(0xfffbef, 0xbdceff, 1.506)
  const sun = new DirectionalLight(0xfff2d9, 2.961)
  sun.position.set(-95, 125, 114)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(res)
  Object.assign(sun.shadow.camera, { left: -85, right: 85, bottom: -85, top: 85, near: 20, far: 310 })
  sun.shadow.normalBias = 0.048
  sun.shadow.bias = -0.00021
  sun.shadow.radius = (3.69 * res) / 2048
  const rim = new DirectionalLight(0xa7e5ff, 1.21)
  rim.position.set(4, 1, -3)
  scene.add(hemi, sun, rim)
  return { hemi, sun, rim }
}
export function trackLighting({ hemi, sun, rim }: ReturnType<typeof lightScene>, index: number) {
  const night = index === 5
  hemi.color.set(night ? 0xa2bcff : 0xfffbef)
  hemi.groundColor.set(night ? 0x9078ff : 0xbdceff)
  hemi.intensity = night ? 1.04 : 1.506
  sun.color.set(night ? 0xdcecff : index === 9 ? 0xe3f4ff : index === 6 ? 0xffe4bc : 0xfff2d9)
  sun.intensity = night ? 1.55 : 2.961
  rim.color.set(night ? 0xff58bf : 0xa7e5ff)
  rim.intensity = night ? 1.94 : 1.21
}
export function distanceFor(ratio: number) {
  return RADIUS / Math.sin(Math.atan(ratio * Math.tan((lens * Math.PI) / 360)))
}
function* buildPlanet(index: number) {
  const land = new Landscape(getCircuit(index), { value: 0 })
  const ground = yield* land.build()
  yield
  const road = buildRoad(land.c, land.time)
  yield
  const stage = yield* buildScenery(land)
  return { land, ground, road, stage }
}

export class World {
  readonly group = new Group()
  readonly c: Circuit
  readonly stage: Stage
  readonly clock: { value: number }
  readonly cutaway = new Cutaway()
  readonly fx: RaceEffects
  readonly trails: Trails
  readonly gates: Group[] = []
  karts: Kart[] = []
  constructor(
    public index: number,
    { land, ground, road, stage } = finishBuild(buildPlanet(index)),
  ) {
    this.c = land.c
    this.clock = land.time
    this.group.add(ground, road)
    if (index === 3) this.group.add(buildFord(land))
    this.stage = stage
    this.group.add(this.stage.root)
    this.cutaway.attach(road, this.stage.root)
    this.fx = new RaceEffects(this.group)
    this.trails = new Trails(this.group)
  }
  // Only the next gate is lit. Two short posts and paired arrows leave the
  // racing line clear and show which way to cross.
  markGate(index: number) {
    for (const gate of this.gates) if (gate) gate.visible = false
    if (index <= 0 || index >= this.c.checkpoints.length - 1) return
    if (!this.gates[index]) {
      const at = this.c.checkpoints[index]
      const f = this.c.frame(at)
      const batch = new Batch()
      const arm = this.c.forkAt(at)
      for (const sign of [-1, 1]) {
        const x = sign * this.c.checkpointEdge(at)
        batch.at(this.c.position(at, x), lateral(f, x), f.ahead)
        batch.cylinder('#10264e', [0, 1.4, 0], 0.16, 0.23, 2.8)
        batch.cylinder('#ffdf22', [0, 2.15, 0], 0.18, 0.2, 1.8)
        batch.ball('#fffbd4', [0, 3.12, 0], [0.29, 0.29, 0.29])
        batch.box('#ffdf22', [sign * 0.84, 2.54, 0], [1.65, 1.04, 0.12])
        for (let j = 0; j < 3; j++) {
          const shoulder = sign * (this.c.outer(at) + 0.75 + 1.5 * j)
          batch.at(this.c.position(at, shoulder, 0.24), lateral(f, shoulder), f.ahead)
          batch.box('#ffdf22', [0, 0, 0], [1.05, 0.1, 0.39])
        }
        for (let i = 0; i < 2; i++) {
          const offset = sign * ((arm?.inner ?? 0) + ((i + 0.5) * (arm?.width ?? this.c.gate)) / 2)
          const n = lateral(f, offset)
          batch.at(this.c.position(at, offset, 0.12), n, f.ahead)
          for (const side of [-1, 1])
            batch.box('#ffdc19', [side * 0.43, 0, 0], [1.24, 0.08, 0.38], [0, -side * 0.72, 0])
        }
      }
      const gate = (this.gates[index] = new Group())
      gate.add(batch.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
      this.group.add(gate)
    }
    this.gates[index].visible = true
  }
  grid(profiles: Profile[]) {
    for (const [i, p] of profiles.entries()) {
      if (this.karts[i]?.id === p.model && this.karts[i]?.paint === p.paint) continue
      if (this.karts[i]) disposeObject(this.karts[i].root)
      const kart = (this.karts[i] = new Kart(p.model, p.paint))
      this.group.add(kart.root)
    }
    while (this.karts.length > profiles.length) disposeObject(this.karts.pop()!.root)
    this.lineUp()
    this.fx.reset()
    this.trails.reset()
  }
  lineUp() {
    this.karts.forEach((kart, i) => {
      kart.root.visible = true
      kart.place(this.c, gridCar(i), 0, undefined, 1.115)
    })
  }
  preview(p: Profile) {
    const lineup = [p]
    const models = [0, 1, 2, 3, 4, 5].filter((id) => p.model !== id)
    const paints = [0, 1, 2, 3, 4, 5, 6].filter((id) => p.paint !== id)
    models.forEach((model, i) => lineup.push({ ...p, model, paint: paints[i] }))
    this.grid(lineup)
  }
  animate(t: number) {
    this.cutaway.reset()
    this.clock.value = t
    for (const f of this.stage.animated) f(t)
  }
  dispose() {
    this.fx.dispose()
    disposeObject(this.group)
  }
}

export type Quality = 'auto' | 'low' | 'ultra'
export const cameraNames = { steady: 'Steady', closer: 'Close', wide: 'Full planet', chase: 'Chase' } as const
export type CameraMode = keyof typeof cameraNames
export interface ViewPrefs {
  quality: Quality
  camera: CameraMode
  motion: boolean
}

const viewBasis = new Matrix4(),
  face = new Quaternion(),
  turn = new Euler()
const heading = new Vector3(),
  offset = new Vector3()
export class View {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(lens, 1, 4, 1400)
  readonly sky = new Sky()
  readonly skyProps = new AirShow()
  readonly lights
  world: World
  prefs: ViewPrefs
  w = 0
  h = 0
  private steady = new SteadyCamera()
  private pullback = 0
  private angleX = 0
  private angleY = 0
  private sinceMove = 50
  private spin = 0
  private effectTime = 0
  private previous = 0
  private zoom = 1
  private resizing = true
  private frames = 0
  private cost = 0
  private maxDPR = 2.5
  private sizeDirty = false
  private target = new Vector3()
  private activeProfile: Profile
  // Only retain the other series' opening planet. Its group stays off scene.
  private alternate?: World
  private preparing?: ReturnType<typeof buildPlanet>
  private pending?: { index: number; direction: number }
  constructor(
    public canvas: HTMLCanvasElement,
    index: number,
    profile: Profile,
    prefs: ViewPrefs,
  ) {
    this.prefs = prefs
    this.activeProfile = profile
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.lights = lightScene(this.scene, prefs.quality === 'ultra' ? 4096 : 2048)
    trackLighting(this.lights, index)
    this.world = new World(index)
    this.scene.add(this.skyProps.group, this.world.group)
    this.world.preview(profile)
    this.resize()
    window.addEventListener('resize', () => {
      this.resizing = true
    })
    window.visualViewport?.addEventListener('resize', () => {
      this.resizing = true
    })
  }
  resize() {
    this.w = innerWidth
    this.h = innerHeight
    const aspect = this.w / this.h
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    const low = this.prefs.quality === 'low',
      high = this.prefs.quality === 'ultra'
    const max = Math.sqrt((high ? 8294400 : low ? 1500000 : 5600000) / (this.w * this.h))
    const dpr = Math.min(
      max,
      high
        ? Math.max(devicePixelRatio, Math.min(3, 3840 / Math.max(this.w, this.h)))
        : low
          ? 1
          : Math.min(this.maxDPR, devicePixelRatio),
    )
    const sh = high ? 4096 : low ? 1024 : 2048
    const shadow = this.lights.sun.shadow
    if (sh !== shadow.mapSize.x) {
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.setScalar(sh)
      shadow.radius = (3.47 * sh) / 2048
    }
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.w, this.h, false)
    this.sky.paint(this.renderer, this.scene, this.world.index)
    this.resizing = false
    this.sizeDirty = false
  }
  setQuality(q: Quality) {
    this.prefs.quality = q
    this.maxDPR = 2.5
    this.resize()
  }
  private get otherOpening() {
    return this.world.index < SERIES_SIZE ? SERIES_SIZE : 0
  }
  prepareSeries() {
    if (this.alternate) return
    const index = this.otherOpening
    const steps = (this.preparing ??= buildPlanet(index))
    const until = performance.now() + (this.pending ? 10 : 4)
    do {
      const step = steps.next()
      if (step.done) {
        this.preparing = undefined
        this.alternate = new World(index, step.value)
        if (this.pending) this.change(index, this.activeProfile, this.pending.direction)
        else this.alternate.preview(this.activeProfile)
        return
      }
    } while (performance.now() < until)
  }
  releasePreview() {
    this.alternate?.dispose()
    this.alternate = undefined
    this.preparing = undefined
  }
  change(index: number, profile: Profile, direction = 1, menu = false) {
    this.activeProfile = profile
    // An early click updates the menu immediately. Only swap the planet once
    // it's complete, and let a newer selection supersede the pending switch.
    this.pending = undefined
    if (menu && index === this.otherOpening && !this.alternate) {
      this.pending = { index, direction }
      return
    }
    if (index !== this.world.index) {
      const previous = this.world
      if (index < SERIES_SIZE !== previous.index < SERIES_SIZE) {
        const ready = this.alternate?.index === index ? this.alternate : undefined
        const partial = index === this.otherOpening && this.preparing ? finishBuild(this.preparing) : undefined
        if (ready) this.alternate = undefined
        this.releasePreview()
        if (previous.index === 0 || previous.index === SERIES_SIZE) {
          previous.group.removeFromParent()
          this.alternate = previous
        } else previous.dispose()
        this.world = ready ?? new World(index, partial)
      } else {
        previous.dispose()
        this.world = new World(index)
      }
      trackLighting(this.lights, index)
      this.scene.add(this.world.group)
      this.sky.paint(this.renderer, this.scene, index)
      this.spin = direction * 0.68
      this.angleX = this.angleY = 0
    }
    this.world.preview(profile)
  }
  turn(x: number, y: number) {
    this.angleY += (x * 3.98) / Math.min(this.w, this.h)
    this.angleX = clamp(this.angleX + (y * 3.98) / Math.min(this.w, this.h), -1.29, 1.29)
    this.sinceMove = 0
  }
  lobby() {
    if (this.pending) this.change(this.pending.index, this.activeProfile)
    else this.world.preview(this.activeProfile)
    this.angleX = this.angleY = this.spin = 0
  }
  grid(roster: Driver[]) {
    this.releasePreview()
    this.steady.reset()
    this.pullback = 0
    this.world.grid(roster)
  }
  private menuPose(dt: number) {
    const { w, h, world, prefs } = this
    const narrow = w / h < 0.93
    const portrait = w / h < 0.65
    const t = this.effectTime
    this.sinceMove += dt
    this.spin *= Math.exp(-dt * 7)
    if (this.sinceMove > 4.1) {
      this.angleX *= Math.exp(-dt * 2.05)
      this.angleY *= Math.exp(-dt * 2.05)
    }
    const sway = prefs.motion ? smooth(2.3, 3.31, this.sinceMove) : 0
    turn.set(
      previewAngle[world.index][0] + this.angleX + Math.sin(0.384 * t) * 0.039 * sway,
      previewAngle[world.index][1] + this.angleY + Math.sin(0.274 * t) * 0.129 * sway + this.spin,
      world.c.def.roll + Math.sin(0.424 * t) * 0.021 * sway,
      'ZXY',
    )
    const aspect = w / h
    const ratio = portrait
      ? Math.min(0.733 * aspect, 0.399)
      : narrow
        ? Math.min(0.595 * aspect, 0.419)
        : Math.min(h < 545 ? 0.573 : 0.632, 0.627 * aspect)
    const y = portrait ? 0.395 : narrow ? 0.382 : h < 545 ? 0.384 : 0.411
    this.zoom =
      ratio *
      [1, 0.974, 0.957, 0.978, 0.994, 0.934, 0.98, 0.967, 0.945, 0.962][world.index] *
      (1 - Math.abs(this.spin) * 0.235)
    this.camera.position.z = distanceFor(this.zoom)
    const depth = this.camera.position.z
    const py = depth * 2 * Math.tan((lens * Math.PI) / 360) * (0.5 - y) + 0.42 * sway * Math.sin(t * 1.11)
    this.world.group.position.set(0, py, 0)
    this.world.group.quaternion.setFromEuler(turn)
  }
  private follow(v: VehicleState, dt: number, clock: number) {
    const { group, c } = this.world
    const speed = clamp(Math.abs(v.speed) / 33, 0, 1)
    const mode = this.prefs.camera
    const intro = smooth(-3.45, -1.12, clock)
    const surface = v.roam ? new Vector3().fromArray(v.roam.normal) : undefined
    const anchored = this.steady.step(c, v.s, dt, surface)
    if (mode === 'chase' && surface && v.roam) {
      heading.fromArray(v.roam.forward)
      offset.crossVectors(heading, surface).normalize()
      viewBasis.makeBasis(offset, heading, surface)
      face.setFromRotationMatrix(viewBasis).invert()
    } else if (mode === 'chase') {
      const focus = lateral(c.frame(v.s + 10.63), v.x * 0.44)
      heading
        .copy(c.frame(v.s - 6).ahead)
        .add(c.frame(v.s).ahead)
        .add(c.frame(v.s + 6).ahead)
        .add(c.frame(v.s + 12).ahead)
      heading.projectOnPlane(focus).normalize()
      offset.crossVectors(heading, focus).normalize()
      viewBasis.makeBasis(offset, heading, focus)
      face.setFromRotationMatrix(viewBasis).invert()
    } else face.copy(anchored)
    const step = 1 - Math.exp(-dt * (clock < -0.5 ? 3.92 : mode === 'chase' ? 11 : 7.5))
    group.quaternion.slerp(face, step * (0.075 + 0.925 * smooth(-3.45, -2.98, clock)))
    group.position.lerp(this.target.set(0, mode === 'chase' ? 3.07 : 0, 0), step)
    const base = mode === 'wide' ? 0.794 : mode === 'closer' ? 1.52 : mode === 'chase' ? 1.16 : 1.245
    const target = Math.min(base, base * this.camera.aspect * (this.camera.aspect < 0.85 ? 1.49 : 1.276))
    const cue = this.prefs.motion && mode !== 'wide' ? panorama(c, v.s) : 0
    this.pullback = mix(this.pullback, cue, 1 - Math.exp(-dt * 3.84))
    const chasePull = mode === 'chase' && this.prefs.motion ? speed * 0.055 + (v.boost > 0 ? 0.067 : 0) : 0
    const pull = 1 - chasePull - this.pullback * (mode === 'steady' ? 0.173 : 0.123)
    this.zoom = mix(this.zoom, target * pull, (1 - Math.exp(-dt * 4.46)) * (0.105 + 0.895 * intro))
    this.camera.position.z = distanceFor(this.zoom)
  }
  // Project the nose as well as the center. The steady camera allows cars to
  // face any way on screen, so a chevron makes steering unambiguous.
  gateBearing(slot: number, at: number) {
    const { group, karts, c } = this.world
    const normal = karts[slot].root.position.clone().normalize()
    const towards = c.frame(at).n.projectOnPlane(normal).applyQuaternion(group.quaternion)
    return Math.atan2(towards.x, towards.y)
  }
  driverArrow(slot: number) {
    const kart = this.world.karts[slot]
    const h = kart.model.position.y + 1.18
    const center = kart.root.localToWorld(V(0, h, 0)).project(this.camera)
    const tip = kart.root.localToWorld(V(0, h, -4.21)).project(this.camera)
    const angle = Math.atan2((tip.x - center.x) * this.w, (tip.y - center.y) * this.h)
    return { x: (tip.x * 0.5 + 0.5) * this.w, y: (0.5 - tip.y * 0.5) * this.h, angle }
  }
  playerScreen(slot: number) {
    const kart = this.world.karts[slot]
    const pos = kart.root.localToWorld(V(0, 2.58 + kart.model.position.y, 0)).project(this.camera)
    const worldPoint = kart.root.getWorldPosition(new Vector3())
    const normal = worldPoint.clone().sub(this.world.group.position)
    const visible = normal.dot(this.camera.position.clone().sub(worldPoint)) > 0
    return {
      x: (pos.x * 0.5 + 0.5) * this.w,
      y: (0.5 - pos.y * 0.5) * this.h,
      visible: visible && kart.root.visible,
    }
  }
  draw(now: number, race?: { cars: VehicleState[]; slot: number; clock: number }) {
    const elapsed = this.previous ? (now - this.previous) / 1000 : 1 / 60
    const dt = clamp(elapsed, 0.0001, 0.083)
    this.previous = now
    if (this.resizing || this.sizeDirty) this.resize()
    this.effectTime += dt
    const t = this.effectTime
    const { world, camera, scene, renderer } = this
    world.animate(t)
    if (race) {
      this.follow(race.cars[race.slot], dt, race.clock)
      world.karts.forEach((k, i) => {
        const car = race.cars[i]
        k.root.visible = !car.finished || race.slot === i
        if (k.root.visible) k.place(world.c, car, dt, world.fx, 1.036, world.stage.land)
      })
      const me = race.cars[race.slot]
      world.markGate(me.checkpoint)
      const point = world.karts[race.slot].root.localToWorld(this.target.set(0, 1.12 + me.air, 0))
      camera.updateMatrixWorld()
      world.cutaway.aim(
        world.c,
        me.s,
        point.applyMatrix4(camera.matrixWorldInverse),
        world.karts[race.slot].root.position.length() - RADIUS,
        !!me.roam || me.offRoad > 0,
      )
      world.trails.update(world.c, race.cars, dt)
      world.fx.update(dt, this.canvas.height)
    } else {
      world.markGate(-1)
      this.menuPose(dt)
    }
    this.skyProps.update(camera, this.prefs.motion ? t : 0, world.index, !race)
    renderer.render(scene, camera)
    if (elapsed < 0.14 && this.prefs.quality === 'auto' && document.visibilityState === 'visible') {
      this.cost += elapsed
      if (++this.frames > 120) {
        if (this.cost / this.frames > 0.024 && renderer.getPixelRatio() > 0.93) {
          this.maxDPR = Math.max(0.88, renderer.getPixelRatio() * 0.823)
          this.sizeDirty = true
        }
        this.cost = this.frames = 0
      }
    }
  }
}
