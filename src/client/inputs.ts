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
      const btn = e.target.closest<HTMLElement>('[data-drive]')
      if (!btn) return
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, btn.dataset.drive!)
      btn.classList.add('held')
    })
    const up = (e: PointerEvent) => {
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
  clear() {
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
    const brake = Math.max(Number(has('ArrowDown', 'KeyS')), b(6), b(1))
    return {
      steer: clamp(steer, -1, 1),
      brake,
      gas: Math.max(Number(has('ArrowUp', 'KeyW') || (auto && !brake)), b(7), b(0)),
      drift: has('Space') || b(2) > 0.5 || b(5) > 0.5,
      reset: has('KeyR') || b(4) > 0.5,
    }
  }
}
