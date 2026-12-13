import {
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Quaternion,
  type Group,
} from 'three'
import { FIXED, smooth, type Profile } from '../../shared/data.ts'
import type { Controls } from '../../shared/race.ts'
import { DrivingLesson, practiceRadius as R, halfGate, lessons } from '../lesson.ts'
import { $, write, show } from '../ui/shell.ts'
import { icon } from '../ui/icons.ts'
import { Batch, disposeObject, V, X, Y } from './kit.ts'
import { makeCar } from './cars.ts'
import { lightScene, type View } from './world.ts'
import { checkpoint, practicePlanet } from './practice-planet.ts'

export class Practice {
  lesson: DrivingLesson
  private scene = new Scene()
  private camera = new PerspectiveCamera(34, 1, 1, 350)
  private car: Group
  private gate = checkpoint()
  private lot = practicePlanet()
  private planet = this.lot.root
  private gateSpace = new Quaternion()
  private relative = V(0, 0, 0)
  private normal = V(0, 1, 0)
  private skid = new InstancedMesh(
    new BoxGeometry(0.39, 0.045, 0.61),
    new MeshBasicMaterial({ color: 0x24324a }),
    128,
  )
  private skidIndex = 0
  private mark = new Matrix4()
  private axle = new Matrix4()
  private flames
  private tilt = new Quaternion().setFromAxisAngle(X, Math.PI / 2 + 0.13)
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
    this.scene.background = this.view.scene.background
    this.scene.add(this.view.skyProps.group)
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38 })
    this.sun.position.set(-70, 85, 162)
    this.sun.shadow.camera.updateProjectionMatrix()
    this.car = makeCar(driver.model, driver.paint)
    this.car.position.set(0, R + 0.02, 0).applyQuaternion(this.tilt)
    const glow = new Batch()
    this.skid.count = 0
    this.skid.frustumCulled = false
    for (const side of [-1, 1]) {
      glow.cylinder('#20bfff', [side * 0.86, 0.58, 3.38], 0.02, 0.46, 2.5, [Math.PI / 2, 0, 0])
      glow.cylinder('#ddffff', [side * 0.86, 0.6, 2.99], 0.03, 0.48, 1.62, [Math.PI / 2, 0, 0])
    }
    this.flames = glow.mesh(new MeshBasicMaterial({ vertexColors: true }), false)
    this.car.add(this.flames)
    this.planet.add(this.gate, this.skid)
    this.scene.add(this.car, this.planet)
    this.camera.position.z = 76
    $('race-ui').classList.add('touch')
    $('race-ui').innerHTML = `
      <div id="steering-surface" aria-hidden="true"></div>
      <div id="lesson">
        <div class="practice-name title sticker">Practice planet<small id="lesson-count"></small></div>
        <div class="coach" aria-live="polite">
          <strong class="title" id="lesson-title"></strong>
          <span id="lesson-hint"></span>
        </div>
        <button class="pill" data-action="end-lesson" id="skip-lesson">Skip</button>
        <div id="gesture">${icon('back')}</div>
        <div id="left-guide" class="thumb-guide"><b id="steer-state"></b><span id="steer-guide"></span></div>
        <div id="practice-speed" class="sticker"><span id="practice-kmh"></span> km/h</div>
        <div class="touch-group pedals">
          <button class="pedal brake" data-drive="ArrowDown" aria-label="Brake">${icon('brake')}</button>
          <div class="drift-target">
            <div id="drift-guide" class="thumb-guide"><b id="drift-state"></b><span id="drift-label"></span></div>
            <button class="pedal drift" data-drive="Space">Drift</button>
          </div>
        </div>
        <button class="action primary" data-action="end-lesson" id="lesson-finish" hidden><span>${icon('flag')} Pick a track</span></button>
      </div>`
    // WebKit may suppress a synthetic click just after a held steering gesture.
    for (const id of ['skip-lesson', 'lesson-finish']) {
      const button = $(id)
      button.addEventListener(
        'touchend',
        (e) => {
          const finger = e.changedTouches[0]
          if (!finger) return
          e.preventDefault()
          if (button.contains(document.elementFromPoint(finger.clientX, finger.clientY))) button.click()
        },
        { passive: false },
      )
    }
  }
  draw(now: number, input: Controls) {
    if (this.width !== innerWidth || this.height !== innerHeight) {
      this.width = innerWidth
      this.height = innerHeight
      this.view.resize()
    }
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.08) : 0
    this.last = now
    const l = this.lesson
    // Give the player time to place a second thumb and read the release cue.
    const slow = l.stage === 'drift' && input.steer && (!input.drift || l.driftCue === 'release')
    this.accumulated += dt * (slow ? 0.27 : 1)
    const step = l.step,
      passed = l.passed
    while (this.accumulated >= FIXED) {
      l.tick(input)
      if (l.car.slide) {
        this.axle.makeRotationFromQuaternion(l.pose)
        for (const side of [-1, 1]) {
          this.mark.makeTranslation(1.2 * side, R - 0.01, 1.55).premultiply(this.axle)
          this.skid.setMatrixAt(this.skidIndex++ % 128, this.mark)
        }
        this.skid.count = Math.min(128, this.skidIndex)
        this.skid.instanceMatrix.needsUpdate = true
      }
      this.accumulated -= FIXED
    }
    const finished = l.stage === 'done'
    if (step !== l.step || passed !== l.passed) this.success(finished)
    const car = l.car
    this.facing += (car.yaw - this.facing) * (1 - Math.exp(-dt * 4.6))
    this.car.quaternion.setFromAxisAngle(Y, this.facing - car.yaw).premultiply(this.tilt)
    this.planet.quaternion.copy(l.pose).invert().premultiply(this.car.quaternion)
    this.normal.copy(Y).applyQuaternion(l.pose).multiplyScalar(R)
    if (l.gate) this.gateSpace.copy(l.gate).invert()
    for (const prop of this.lot.props.children) {
      const distance = prop.position.distanceTo(this.normal)
      prop.visible = distance > 4 && distance < 40
      if (!prop.visible) continue
      let size = smooth(4, 9, distance)
      if (l.gate) {
        // Clear the flags and approach even when a drift ends facing the trees.
        const { x, y, z } = this.relative.copy(prop.position).applyQuaternion(this.gateSpace)
        if (y > 0)
          size *= smooth(
            3,
            7,
            Math.hypot(Math.max(0, Math.abs(x) - halfGate), Math.max(0, Math.abs(z - 4) - 4)),
          )
      }
      prop.visible = size > 0
      if (prop.visible) prop.scale.setScalar(size)
    }
    this.flames.visible = car.boost > 0
    this.gate.visible = !!l.gate
    if (l.gate) this.gate.quaternion.copy(l.gate)
    if (this.camera.aspect !== this.width / this.height) {
      this.camera.aspect = this.width / this.height
      this.camera.updateProjectionMatrix()
    }
    this.scene.background = this.view.scene.background
    this.view.skyProps.update(this.camera, this.view.prefs.motion ? now * 0.001 : 0, 0, false)
    this.view.renderer.render(this.scene, this.camera)
    const [title, hint] = l.hint
    write('lesson-title', title)
    write('lesson-hint', hint)
    write('practice-kmh', String(Math.round(Math.abs(car.speed) * 3.6)))
    const lesson = $('lesson')
    if (lesson.dataset.stage !== l.stage) {
      lesson.dataset.stage = l.stage
      write('lesson-count', finished ? 'Complete' : `Step ${l.step + 1} of ${lessons.length - 1}`)
      show('skip-lesson', !finished)
      show('lesson-finish', finished)
    }
    const cue = l.driftCue
    if (lesson.dataset.cue !== cue) lesson.dataset.cue = cue
    if (cue) {
      const release = cue === 'release' || cue.startsWith('lift-')
      const steering = !!input.steer
      const drift = input.drift
      lesson.classList.toggle('steering', steering)
      lesson.classList.toggle('drifting', drift)
      write('steer-state', steering ? '✓' : '1')
      write(
        'steer-guide',
        release ? (steering ? 'Lift thumb' : 'Done') : steering ? 'Keep holding' : 'Hold here',
      )
      write('drift-state', drift ? '✓' : '2')
      write('drift-label', release ? (drift ? 'Lift thumb' : 'Done') : drift ? 'Keep holding' : 'Hold Drift')
      lesson.style.setProperty('--charge', Math.min(100, (car.charge / 0.62) * 100) + '%')
    }
  }
  dispose() {
    this.view.scene.add(this.view.skyProps.group)
    this.skid.dispose()
    this.sun.shadow.dispose()
    disposeObject(this.scene)
    $('race-ui').replaceChildren()
    $('race-ui').classList.remove('touch')
  }
}
