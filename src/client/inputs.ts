import { clamp } from '../shared/data.ts'
import type { Controls } from '../shared/race.ts'

const keys = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowRight',
  'ArrowLeft',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyR',
])
export class Inputs {
  private pressed = new Set<string>()
  private pointers = new Map<number, string>()
  private turns = new Map<
    number,
    { x: number; y: number; direction: number; braking: boolean; drifting: boolean; crossed: boolean }
  >()
  private brakeUntil = 0
  private braking = false
  private drifting = false
  private turn = 0
  private pendingTap = 0
  private controllerKeys = new Set<number>()
  touch = matchMedia('(pointer: coarse)').matches
  enabled = false
  constructor(
    public action: (key: string) => void,
    public changeToTouch: () => void,
  ) {
    addEventListener('keydown', (e) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (this.enabled && keys.has(e.code)) {
        this.pressed.add(e.code)
        e.preventDefault()
      } else if (!e.repeat) {
        if (e.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(e.code)) return
        if (e.code === 'Escape' && this.enabled) e.preventDefault()
        this.action(e.code)
      }
    })
    addEventListener('keyup', (e) => this.pressed.delete(e.code))
    addEventListener('blur', () => this.clear())
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !this.touch) {
        this.touch = true
        this.changeToTouch()
      }
      if (!this.enabled || !(e.target instanceof Element)) return
      if (e.target.id === 'steering-surface') {
        e.preventDefault()
        e.target.setPointerCapture(e.pointerId)
        this.setTurn(e)
        return
      }
      const btn = e.target.closest<HTMLElement>('[data-drive]')
      if (!btn) return
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, btn.dataset.drive!)
      btn.classList.add('held')
    })
    addEventListener('pointermove', (e) => {
      if (this.turns.has(e.pointerId)) this.setTurn(e)
    })
    const up = (e: PointerEvent) => {
      const finger = this.turns.get(e.pointerId)
      if (finger && this.turns.delete(e.pointerId)) {
        if (finger.braking && e.type !== 'pointerup') this.brakeUntil = 0
        if (e.type !== 'pointerup') this.pendingTap = 0
        this.updateTurn()
      }
      const k = this.pointers.get(e.pointerId)
      if (k) {
        this.pointers.delete(e.pointerId)
        if (![...this.pointers.values()].includes(k))
          document.querySelector('[data-drive="' + k + '"]')?.classList.remove('held')
      }
    }
    addEventListener('lostpointercapture', up)
    addEventListener('pointercancel', up)
    addEventListener('pointerup', up)
  }
  private setTurn(e: PointerEvent) {
    const direction = e.clientX < innerWidth / 2 ? -1 : 1
    const finger = this.turns.get(e.pointerId)
    if (!finger) {
      this.turns.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        direction,
        braking: false,
        drifting: false,
        crossed: false,
      })
    } else {
      if (finger.braking) return
      const dx = e.clientX - finger.x
      const dy = e.clientY - finger.y
      if (finger.direction !== direction) {
        // Sliding across the middle is a steering change, even on a long swipe.
        finger.direction = direction
        finger.crossed = true
        finger.drifting = false
        finger.x = e.clientX
        finger.y = e.clientY
      } else if (finger.drifting) {
        // Keep the drift engaged until lift, even if the thumb moves back a little.
        return
      } else if (dy >= 28 && dy > Math.abs(dx) * 1.2) {
        finger.braking = true
        // Even a short flick gets a useful burst of braking.
        this.brakeUntil = performance.now() + 380
        this.pendingTap = 0
        this.updateTurn()
        return
      } else if (!finger.crossed && direction * dx >= 22 && Math.abs(dx) > Math.abs(dy)) {
        finger.drifting = true
      } else {
        if (e.clientY < finger.y) finger.y = e.clientY
        if (direction * dx < 0) finger.x = e.clientX
        return
      }
    }
    this.updateTurn()
    // A quick tap can start and end between animation frames.
    this.pendingTap = this.turn
  }
  private updateTurn() {
    // A braking finger leaves the other thumb free to steer.
    this.turn = 0
    this.braking = false
    this.drifting = false
    for (const finger of this.turns.values()) {
      if (finger.braking) this.braking = true
      else {
        this.turn = finger.direction
        this.drifting = finger.drifting
      }
    }
    const surface = document.getElementById('steering-surface')
    if (surface) {
      surface.dataset.turn = this.turn < 0 ? 'left' : this.turn > 0 ? 'right' : ''
      surface.classList.toggle('braking', this.braking)
      surface.classList.toggle('drifting', this.drifting)
    }
  }
  clear() {
    this.turns.clear()
    this.brakeUntil = 0
    this.pendingTap = 0
    this.updateTurn()
    this.pressed.clear()
    this.pointers.clear()
    document.querySelectorAll('.held').forEach((x) => x.classList.remove('held'))
  }
  poll(auto: boolean): Controls {
    const pad = navigator.getGamepads?.().find((x) => x?.connected && x.mapping === 'standard')
    const b = (i: number) => pad?.buttons[i]?.value || 0
    const keys = [...this.pointers.values()]
    const has = (a: string, other?: string) =>
      this.pressed.has(a) || keys.includes(a) || !!(other && this.pressed.has(other))
    let steer = Number(has('ArrowRight', 'KeyD')) - Number(has('ArrowLeft', 'KeyA'))
    steer += this.turn || this.pendingTap
    this.pendingTap = 0
    if (pad) {
      const axis = pad.axes[0] || 0
      const analog = (Math.abs(axis) > 0.149 ? (Math.abs(axis) - 0.149) / 0.851 : 0) * Math.sign(axis)
      steer += analog + b(15) - b(14)
      for (const [i, name] of [
        [9, 'Escape'],
        [3, 'KeyC'],
        [0, 'Enter'],
        [14, 'ArrowLeft'],
        [15, 'ArrowRight'],
        [1, 'Cancel'],
      ] as const) {
        if (b(i) > 0.55 && !this.controllerKeys.has(i)) {
          this.controllerKeys.add(i)
          if (!this.enabled || i === 9 || i === 3) this.action(i === 9 && !this.enabled ? 'Cancel' : name)
        } else if (b(i) < 0.28) this.controllerKeys.delete(i)
      }
    }
    if (!pad) this.controllerKeys.clear()
    const stop = this.braking || performance.now() < this.brakeUntil
    const brake = Math.max(Number(stop), Number(has('ArrowDown', 'KeyS')), b(6), b(1))
    return {
      steer: clamp(steer, -1, 1),
      brake,
      ...(stop ? { stop: true } : {}),
      gas: stop ? 0 : Math.max(Number(has('ArrowUp', 'KeyW') || (auto && !brake)), b(7), b(0)),
      drift: this.drifting || has('Space') || b(2) > 0.5 || b(5) > 0.5,
      reset: has('KeyR') || b(4) > 0.5,
    }
  }
}
