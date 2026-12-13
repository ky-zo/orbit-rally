import { PerspectiveCamera, Scene, Color, Fog, type Group } from 'three'
import { FIXED, type Profile } from '../../shared/data.ts'
import type { Controls } from '../../shared/race.ts'
import { DrivingLesson, halfGate, lessons } from '../lesson.ts'
import { $, write, show } from '../ui/shell.ts'
import { icon } from '../ui/icons.ts'
import { Batch, disposeObject } from './kit.ts'
import { makeCar } from './cars.ts'
import { lightScene, type View } from './world.ts'

const yellow = '#ffce12',
  white = '#fff8db',
  navy = '#10244b'
const tile = 80

function parkingLot() {
  const b = new Batch()
  b.box('#586784', [0, -0.11, 0], [tile, 0.22, tile])
  for (const side of [-1, 1]) {
    const x = side * 18
    b.box('#475872', [x, 0.01, 0], [10, 0.01, tile])
    b.box('#1badbf', [x + side * 3.8, 0.02, 0], [2, 0.01, tile])
    for (let i = -40; i < 40; i += 5) {
      b.box(white, [x, 0.035, i], [10, 0.015, 0.15])
      b.box(white, [x + side * 4.8, 0.035, i + 2.5], [0.15, 0.015, 5])
      b.box(yellow, [side * 10, 0.02, i], [0.17, 0.015, 3])
      b.box('#8094aa', [side * 31, 0.025, i], [0.22, 0.02, 2.5])
      if (i % 10 === 0) {
        const cx = side * 11.8
        b.box('#fe4c19', [cx, 0.1, i], [1, 0.18, 1])
        b.cylinder('#ff5616', [cx, 0.72, i], 0.08, 0.43, 1.25)
        b.cylinder(white, [cx, 0.76, i], 0.22, 0.32, 0.3)
      }
    }
    for (let z = -36; z < 40; z += 8) {
      b.box('#8e9db0', [side * 4.4, 0.02, z], [0.13, 0.015, 1.8])
    }
    for (let z = -30; z < 40; z += 20) {
      b.box(white, [side * 1.1, 0.025, z], [0.7, 0.02, 2.9], [0, side * 0.91, 0])
    }
    for (let i = 0; i < 10; i++) {
      b.box(i % 2 ? white : navy, [side * (i + 0.5) * 0.95, 0.024, 4], [0.95, 0.02, 0.95])
      b.box(i % 2 ? navy : white, [side * (i + 0.5) * 0.95, 0.024, 4.95], [0.95, 0.02, 0.95])
    }
  }
  return b.mesh(undefined, false)
}

function checkpoint() {
  const b = new Batch()
  b.box(yellow, [0, 0.09, 0], [2 * halfGate, 0.075, 0.6])
  for (const side of [-1, 1]) {
    const x = side * halfGate
    b.box(navy, [x, 0.34, 0], [1.1, 0.68, 1.1])
    b.box(yellow, [x, 2.5, 0], [0.4, 5, 0.4])
    b.box(yellow, [x + side * 1.3, 4, 0], [2.6, 2.7, 0.22])
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        b.box((i + j) % 2 ? white : navy, [x + side * (0.4 + i * 0.6), 4 + j * 0.6, 0.12], [0.6, 0.6, 0.1])
      }
    for (let z = 1; z < 5; z += 2) b.box(yellow, [side * 0.8, 0.095, z], [0.55, 0.05, 2], [0, side * 0.97, 0])
  }
  return b.mesh()
}

export class Practice {
  lesson: DrivingLesson
  private scene = new Scene()
  private camera = new PerspectiveCamera(53, 1, 0.5, 130)
  private car: Group
  private gate = checkpoint()
  private tiles = parkingLot()
  private sun = lightScene(this.scene, 1024).sun
  private facing = 0
  private last = 0
  private accumulated = 0
  private width = innerWidth
  private height = innerHeight
  constructor(
    private view: View,
    driver: Profile,
    private success: (finished: boolean) => void,
  ) {
    this.lesson = new DrivingLesson(driver.model)
    this.scene.background = new Color('#99d9ff')
    this.scene.fog = new Fog('#99d9ff', 32, 87)
    Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.car = makeCar(driver.model, driver.paint)
    this.scene.add(this.car, this.gate)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const t = i || j ? this.tiles.clone() : this.tiles
        t.position.set(i * tile, 0, j * tile)
        this.scene.add(t)
      }
    $('race-ui').classList.add('touch')
    $('race-ui').innerHTML = `
      <div id="steering-surface" aria-hidden="true"></div>
      <div id="lesson">
        <div class="practice-name title sticker">Practice lot</div>
        <div class="coach" aria-live="polite">
          <strong class="title" id="lesson-title"></strong>
          <span id="lesson-hint"></span>
          <div id="lesson-steps">${lessons
            .slice(1)
            .map(() => '<i></i>')
            .join('')}</div>
        </div>
        <button class="pill" data-action="end-lesson" id="skip-lesson">Skip</button>
        <div id="gesture">${icon('back')}</div>
        <div id="lesson-charge"><div></div></div>
        <div id="practice-speed" class="sticker"><span id="practice-kmh"></span> km/h</div>
        <div class="touch-group pedals">
          <button class="pedal brake" data-drive="ArrowDown" aria-label="Brake">${icon('brake')}</button>
          <button class="pedal drift" data-drive="Space">Drift</button>
        </div>
        <button class="action primary" data-action="end-lesson" id="lesson-finish" hidden><span>${icon('flag')} Pick a track</span></button>
      </div>`
  }
  draw(now: number, input: Controls) {
    if (this.width !== innerWidth || this.height !== innerHeight) {
      this.width = innerWidth
      this.height = innerHeight
      this.view.resize()
    }
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.08) : 0
    this.last = now
    this.accumulated += dt
    const l = this.lesson
    const step = l.step,
      passed = l.passed
    while (this.accumulated >= FIXED) {
      l.tick(input)
      this.accumulated -= FIXED
    }
    const finished = l.stage === 'done'
    if (step !== l.step || passed !== l.passed) this.success(finished)
    const car = l.car
    const x = car.x - Math.round(car.x / tile) * tile
    const z = -car.s + Math.round(car.s / tile) * tile
    this.car.position.set(x, 0.05, z)
    this.car.rotation.y = -car.yaw
    this.facing += (car.yaw - this.facing) * (1 - Math.exp(-dt * 4.6))
    const a = Math.sin(this.facing),
      b = Math.cos(this.facing)
    this.camera.aspect = this.width / this.height
    this.camera.updateProjectionMatrix()
    this.camera.position.set(x - 11 * a, 22, z + 11 * b)
    this.camera.lookAt(x + 6 * a, 0, z - 6 * b)
    this.sun.position.set(x - 95, 125, z + 114)
    this.sun.target.position.set(x, 0, z)
    this.sun.target.updateMatrixWorld()
    this.gate.visible = !!l.gate
    if (l.gate) {
      this.gate.position.set(x + l.gate.x - car.x, 0, z - l.gate.s + car.s)
      this.gate.rotation.y = -l.gate.yaw
    }
    this.view.renderer.render(this.scene, this.camera)
    const [title, hint] = l.hint
    write('lesson-title', title)
    write('lesson-hint', hint)
    write('practice-kmh', String(Math.round(Math.abs(car.speed) * 3.6)))
    const lesson = $('lesson')
    if (lesson.dataset.stage !== l.stage) {
      lesson.dataset.stage = l.stage
      Array.from($('lesson-steps').children).forEach((el, i) => el.classList.toggle('done', i < l.step))
      show('skip-lesson', !finished)
      show('lesson-finish', finished)
    }
    lesson.classList.toggle('charged', car.charge >= 0.62)
    if (l.stage === 'drift') {
      $('lesson-charge').style.setProperty('--charge', Math.min(100, (car.charge / 0.62) * 100) + '%')
      lesson.classList.toggle('waiting-speed', car.speed <= 10)
    }
  }
  dispose() {
    this.sun.shadow.dispose()
    disposeObject(this.scene)
    $('race-ui').replaceChildren()
    $('race-ui').classList.remove('touch')
  }
}
