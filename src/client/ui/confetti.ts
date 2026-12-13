import { randomStream } from '../../shared/data.ts'

const colors = ['#ffcf1e', '#f54d77', '#22deff', '#ff7847', '#8a5dfa', '#d8ff82', '#fefefe']

/** Two bursts of tumbling paper. Stop drawing as soon as the results screen closes. */
export function confetti(root: HTMLElement, seed: number) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.className = 'confetti'
  canvas.setAttribute('aria-hidden', 'true')
  const curtain = root.querySelector('.curtain')
  if (curtain) curtain.after(canvas)
  else root.append(canvas)
  const pixel = Math.min(2, window.devicePixelRatio || 1)
  const w = (canvas.width = Math.round(innerWidth * pixel))
  const h = (canvas.height = Math.round(innerHeight * pixel))
  const size = Math.min(w, h) * 0.011
  const random = randomStream(seed)
  const pieces = Array.from({ length: w > h ? 178 : 88 }, (_, i) => ({
    left: i % 2 === 0,
    delay: random() * 0.32,
    vx: (0.092 + 0.49 * random()) * w,
    vy: (1.12 + 0.92 * random()) * h,
    spin: (random() - 0.5) * 17,
    angle: random() * 6.28,
    color: colors[Math.floor(random() * colors.length)],
    radius: size * (0.43 + 0.66 * random()),
  }))
  const start = performance.now()
  function frame(t: number) {
    const elapsed = (t - start) * 0.001
    if (elapsed >= 4 || root.hidden || !canvas.isConnected) {
      canvas.remove()
      return
    }
    ctx!.clearRect(0, 0, w, h)
    for (const p of pieces) {
      const age = elapsed - p.delay
      if (age <= 0) continue
      const distance = p.vx * (1 - Math.exp(-age * 1.25)) * 0.8
      const x = (p.left ? distance : w - distance) + size * 1.53 * Math.cos(p.angle + age * 5)
      const y = h * 0.83 - p.vy * (1 - Math.exp(-age * 1.57)) * 0.637 + h * 0.174 * age * age
      if (y > h + size * 2) continue
      const a = p.angle + age * p.spin
      const cs = Math.cos(a),
        sn = Math.sin(a)
      ctx!.setTransform(cs, sn, -sn, cs, x, y)
      ctx!.fillStyle = p.color
      const width = p.radius * Math.cos(a * 1.125)
      ctx!.fillRect(-width * 0.5, -p.radius, width, 2 * p.radius)
    }
    ctx!.resetTransform()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
