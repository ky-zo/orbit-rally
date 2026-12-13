import './flyover.css'
import { FlyoverFilm, type FilmOptions } from './film.ts'
import { Score, type SoundOptions } from './score.ts'

export interface FlyoverOptions extends FilmOptions, SoundOptions {
  onEnd: () => void
}

/** Standalone playback with its own scene and audio clock. The race stays intact
 * behind this layer and can resume immediately after the flyover. */
export function playFlyover(options: FlyoverOptions): () => void {
  const host = document.createElement('section')
  host.className = 'flight-show'
  host.setAttribute('role', 'dialog')
  host.setAttribute('aria-modal', 'true')
  host.setAttribute('aria-label', 'Orbit Rally flyover')
  const skip = document.createElement('button')
  skip.type = 'button'
  skip.className = 'flight-skip'
  skip.innerHTML =
    'Skip <svg viewBox="0 0 21 18" width="18" height="16" aria-hidden="true"><path fill="currentColor" d="M1 2Q1 0 3 1L14 8Q16 9 14 10L3 17Q1 18 1 16ZM17 1H20V17H17Z"/></svg>'
  const focus = document.activeElement
  document.body.append(host)
  host.append(skip)
  let film: FlyoverFilm | undefined
  let ac: AudioContext | undefined
  let score: Score | undefined
  let disposed = false
  let raf = 0,
    clock = 0,
    last = 0
  const close = () => {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', resize)
    window.removeEventListener('keydown', key, true)
    document.removeEventListener('visibilitychange', visibility)
    host.remove()
    film?.dispose()
    if (ac && ac.state !== 'closed') void ac.close()
    if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true })
    options.onEnd()
  }
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    e.stopPropagation()
    if (['Escape', 'Enter', 'Space'].includes(e.code)) {
      e.preventDefault()
      if (!e.repeat) close()
    }
  }
  const resize = () => {
    const scale = Math.min(
      devicePixelRatio || 1,
      Math.sqrt(
        (options.quality === 'mobile' ? 1400000 : options.quality === 'high' ? 8294400 : 2799360) /
          Math.max(1, innerWidth * innerHeight),
      ),
    )
    film?.resize(Math.max(1, Math.round(innerWidth * scale)), Math.max(1, Math.round(innerHeight * scale)))
  }
  const visibility = () => {
    last = 0
    const hiding = document.hidden
    score?.mute(hiding)
    if (!ac || ac.state === 'closed') return
    if (hiding) void ac.suspend().catch(() => {})
    else void ac.resume().catch(() => {})
  }
  const frame = (now: number) => {
    if (disposed || !film) return
    if (!document.hidden) {
      if (last) clock += Math.max(0, (now - last) * 0.001)
      last = now
      if (clock >= film.duration) {
        close()
        return
      }
      score?.schedule(clock + 0.892)
      film.render(clock)
    }
    raf = requestAnimationFrame(frame)
  }
  window.addEventListener('keydown', key, true)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', visibility)
  skip.addEventListener('click', close)
  skip.focus({ preventScroll: true })
  const start = async () => {
    try {
      if (options.sound !== false && 'AudioContext' in window) {
        try {
          ac = new AudioContext()
        } catch {
          /* Silent playback is still available. */
        }
      }
      const quality = options.quality ?? (matchMedia('(pointer: coarse)').matches ? 'mobile' : undefined)
      film = new FlyoverFilm({ ...options, quality })
      host.prepend(film.renderer.domElement, film.titles.canvas)
      resize()
      await film.titles.ready().catch(() => {})
      if (disposed) return
      film.render(0)
      if (ac) {
        score = new Score(ac, ac.currentTime + 0.04, options)
        if (document.hidden) visibility()
        else void ac.resume().catch(() => {})
      }
      host.classList.add('ready')
      raf = requestAnimationFrame(frame)
    } catch (err) {
      console.warn('Unable to start flyover', err)
      queueMicrotask(close)
    }
  }
  void start()
  return close
}
