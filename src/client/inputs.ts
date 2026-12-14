import { clamp, FIXED, smooth } from '../shared/data.ts'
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
const tickMs = FIXED * 1000

// Give taps a light initial turn. A held button progressively reaches full lock.
// The wheels already ease back to center in driveWheels.
export class ButtonSteering {
  private direction = 0
  private started = 0
  private ended = 0
  private lastPoll = 0

  update(left: boolean, right: boolean, now: number) {
    if (left && right) return this.clear()
    const direction = Number(right) - Number(left)
    if (!direction) {
      // Keep even a press between frames visible to the 60 Hz simulation.
      if (this.ended === Infinity) this.ended = Math.max(now, this.started + 2 * tickMs)
    } else if (direction !== this.direction || this.ended !== Infinity) {
      this.direction = direction
      this.started = now
      this.ended = Infinity
    }
  }

  sample(now: number) {
    // Weight partial frames by the time actually pressed. On fast displays
    // sample at least one physics tick so sub-frame taps aren't skipped.
    const span = clamp(now - this.lastPoll, tickMs, 150)
    this.lastPoll = now
    const start = Math.max(now - span, this.started)
    const end = Math.min(now, this.ended)
    if (end <= start) return 0
    const held = (start + end) / 2 - this.started
    return this.direction * (0.28 + 0.72 * smooth(0, 160, held)) * ((end - start) / span)
  }

  clear() {
    this.direction = this.ended = 0
  }
}

export class Inputs {
  private steering = new ButtonSteering()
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
        this.updateButtons(e.timeStamp)
        e.preventDefault()
      } else if (!e.repeat) {
        if (e.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(e.code)) return
        if (e.code === 'Escape' && this.enabled) e.preventDefault()
        this.action(e.code)
      }
    })
    addEventListener('keyup', (e) => {
      if (this.pressed.delete(e.code)) this.updateButtons(e.timeStamp)
    })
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
      this.updateButtons(e.timeStamp)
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
        this.updateButtons(e.timeStamp)
        if (![...this.pointers.values()].includes(k))
          document.querySelector('[data-drive="' + k + '"]')?.classList.remove('held')
      }
    }
    addEventListener('lostpointercapture', up)
    addEventListener('pointercancel', up)
    addEventListener('pointerup', up)
  }
  private has(code: string, other?: string) {
    if (this.pressed.has(code) || (other && this.pressed.has(other))) return true
    for (const button of this.pointers.values()) if (button === code) return true
    return false
  }
  private updateButtons(now: number) {
    this.steering.update(this.has('ArrowLeft', 'KeyA'), this.has('ArrowRight', 'KeyD'), now)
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
    this.steering.clear()
    this.pressed.clear()
    this.pointers.clear()
    document.querySelectorAll('.held').forEach((x) => x.classList.remove('held'))
  }
  poll(auto: boolean): Controls {
    const pad = navigator.getGamepads?.().find((x) => x?.connected && x.mapping === 'standard')
    const b = (i: number) => pad?.buttons[i]?.value || 0
    const now = performance.now()
    let steer = this.steering.sample(now)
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
    const stop = this.braking || now < this.brakeUntil
    const brake = Math.max(Number(stop), Number(this.has('ArrowDown', 'KeyS')), b(6), b(1))
    return {
      steer: clamp(steer, -1, 1),
      brake,
      ...(stop ? { stop: true } : {}),
      gas: stop ? 0 : Math.max(Number(this.has('ArrowUp', 'KeyW') || (auto && !brake)), b(7), b(0)),
      drift: this.drifting || this.has('Space') || b(2) > 0.5 || b(5) > 0.5,
      reset: this.has('KeyR') || b(4) > 0.5,
    }
  }
}
