import { onFord } from './render/ford.ts'
import { coverDistance } from './render/sections.ts'
import { VEHICLES, clamp, smooth } from '../shared/data.ts'
import { circleDiff } from '../shared/circuit.ts'
import type { Controls } from '../shared/race.ts'
import type { Playback } from './net.ts'

interface Engine {
  model: number
  gear: number
  speed: number
  shift: number
  cruise: number
  base: OscillatorNode
  overtone: OscillatorNode
  mix: GainNode
  tone: BiquadFilterNode
  pan: StereoPannerNode
}
type Cue =
  'tick' | 'move' | 'ready' | 'back' | 'go' | 'lap' | 'finish' | 'boost' | 'crash' | 'jump' | 'land' | 'join'

export class AudioBus {
  private audio?: AudioContext
  private output?: GainNode
  private paused = false
  private musicGain?: GainNode
  private fx?: GainNode
  private reflections?: GainNode
  private engines: Engine[] = []
  private hiss: {
    sound: AudioBufferSourceNode
    level: GainNode
    filter: BiquadFilterNode
    pan: StereoPannerNode
  }[] = []
  private noise?: AudioBuffer
  private last = 0
  private grit = 0
  private wet = false
  private song = -1
  private step = 0
  private beat = 0
  private prev = { boost: 0, hit: 0, air: 0, lap: 0 }
  enabled = true
  engineVolume = 0.4
  music = 0.19
  volume = 0.65
  constructor(enabled: boolean, music: number, volume: number) {
    this.enabled = enabled
    this.music = music
    this.volume = volume
  }
  unlock() {
    if (!this.enabled || !('AudioContext' in window)) return
    if (this.audio) {
      if (this.audio.state === 'suspended') void this.audio.resume()
      return
    }
    const ac = (this.audio = new AudioContext())
    this.output = ac.createGain()
    this.fx = ac.createGain()
    this.musicGain = ac.createGain()
    this.musicGain.gain.value = this.fx.gain.value = this.output.gain.value = 0
    const compressor = ac.createDynamicsCompressor()
    compressor.threshold.value = -13
    compressor.ratio.value = 5
    // A pair of short early reflections gives enclosed roads a distinct engine sound.
    const wet = (this.reflections = ac.createGain())
    wet.gain.value = 0
    for (const side of [-1, 1]) {
      const echo = ac.createDelay(0.2),
        wall = ac.createBiquadFilter(),
        pan = ac.createStereoPanner()
      echo.delayTime.value = side < 0 ? 0.058 : 0.094
      wall.frequency.value = 1770
      pan.pan.value = side * 0.82
      wet.connect(echo).connect(wall).connect(pan).connect(this.fx)
    }
    this.fx.connect(this.output)
    this.musicGain.connect(this.output)
    // Leave the normal mix untouched. If a loud cue lands on the same beat
    // as a full-volume kick, round just the peak that escaped the compressor.
    const ceiling = ac.createWaveShaper()
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1
      const headroom = Math.abs(x) - 0.72
      return headroom <= 0 ? x : Math.sign(x) * (0.72 + 0.19 * Math.tanh(headroom / 0.19))
    })
    this.output.connect(compressor).connect(ceiling).connect(ac.destination)
    this.sync()
    const noise = (this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  hold(paused: boolean) {
    this.paused = paused
    this.sync()
  }
  sync() {
    const t = this.audio?.currentTime ?? 0
    this.output?.gain.setTargetAtTime(
      this.enabled && !this.paused && document.visibilityState === 'visible' ? 1 : 0,
      t,
      0.053,
    )
    this.musicGain?.gain.setTargetAtTime(this.music * 1.35, t, 0.042)
    this.fx?.gain.setTargetAtTime(this.volume, t, 0.037)
  }
  private note(
    hz: number,
    end: number,
    delay: number,
    len: number,
    strength: number,
    type: OscillatorType = 'sine',
    music = false,
    detune = 0,
  ) {
    const ac = this.audio
    if (!ac || !this.enabled || !this.fx) return
    const source = ac.createOscillator(),
      level = ac.createGain(),
      t = ac.currentTime + delay
    source.type = type
    source.detune.value = detune
    source.frequency.setValueAtTime(hz, t)
    source.frequency.exponentialRampToValueAtTime(end, t + len)
    level.gain.setValueAtTime(0.0001, t)
    level.gain.exponentialRampToValueAtTime(Math.max(0.0005, strength), t + 0.007)
    level.gain.exponentialRampToValueAtTime(0.0001, t + len)
    source.connect(level).connect(music ? this.musicGain! : this.fx)
    source.start(t)
    source.stop(t + len + 0.02)
  }
  private burst(delay: number, len: number, pitch: number, end: number, amp: number, music = false) {
    const ac = this.audio
    if (!ac || !this.noise || !this.fx || !this.enabled) return
    const source = ac.createBufferSource(),
      filter = ac.createBiquadFilter(),
      level = ac.createGain(),
      t = ac.currentTime + delay
    source.buffer = this.noise
    filter.type = 'bandpass'
    filter.Q.value = 1.081
    filter.frequency.setValueAtTime(pitch, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + len)
    level.gain.setValueAtTime(amp, t)
    level.gain.exponentialRampToValueAtTime(0.0001, t + len)
    source
      .connect(filter)
      .connect(level)
      .connect(music ? this.musicGain! : this.fx)
    source.start(t)
    source.stop(t + len + 0.017)
  }
  cue(key: Cue) {
    switch (key) {
      case 'tick':
        this.note(556, 912, 0, 0.079, 0.149, 'triangle')
        this.note(981, 1100, 0.053, 0.118, 0.135)
        break
      case 'move':
        this.note(386, 483, 0, 0.094, 0.16, 'triangle')
        this.note(702, 853, 0.06, 0.175, 0.124)
        this.burst(0, 0.19, 1623, 380, 0.12)
        break
      case 'back':
        this.note(475, 256, 0, 0.126, 0.143, 'triangle')
        break
      case 'join':
        this.note(626, 679, 0, 0.113, 0.13)
        this.note(873, 897, 0.07, 0.139, 0.12)
        break
      case 'ready':
        this.note(482, 482, 0, 0.304, 0.14, 'triangle')
        this.note(962, 962, 0, 0.189, 0.173)
        break
      case 'go':
        this.note(965, 965, 0, 0.716, 0.16, 'triangle')
        this.note(1446, 1446, 0, 0.698, 0.21)
        this.burst(0.114, 0.786, 3100, 140, 0.27)
        break
      case 'lap':
        ;[660, 831, 1008].forEach((hz, i) => this.note(hz, hz, i * 0.077, 0.291, 0.18, 'triangle'))
        break
      case 'finish':
        ;[523, 659, 784, 1047, 784, 1318].forEach((hz, i) => {
          this.note(hz, hz, i * 0.108, 0.512, 0.237, 'triangle')
          this.note(hz * 1.496, hz * 1.496, i * 0.108, 0.48, 0.107)
        })
        for (let j = 0; j < 4; j++) this.burst(j * 0.2, 0.45, 2100, 7700, 0.23)
        break
      case 'boost':
        this.burst(0, 0.727, 516, 4891, 0.235)
        this.note(210, 1200, 0, 0.698, 0.091, 'triangle')
        break
      case 'crash':
        this.note(170, 46, 0, 0.218, 0.308, 'triangle')
        this.burst(0, 0.283, 1024, 186, 0.363)
        this.burst(0.029, 0.107, 5547, 458, 0.256)
        break
      case 'jump':
        this.note(313, 616, 0, 0.293, 0.072)
        this.burst(0, 0.57, 2685, 636, 0.127)
        break
      case 'land':
        this.note(128, 58, 0, 0.183, 0.276, 'sine')
        this.burst(0, 0.306, 717, 123, 0.439)
        break
    }
  }
  rev(model: number) {
    if (this.engineVolume <= 0) return
    const { pitch, wave } = VEHICLES[model]
    this.note(pitch * 0.84, pitch * 2.78, 0, 0.41, this.engineVolume * 0.154, wave)
    this.note(pitch * 1.68, pitch * 5.27, 0, 0.429, this.engineVolume * 0.058, 'triangle')
    this.note(pitch * 2.35, pitch * 0.67, 0.259, 0.425, this.engineVolume * 0.122, wave)
  }
  start(r: Playback) {
    this.stop()
    const ac = this.audio
    if (!ac || !this.fx) return
    this.prev = { air: 0, hit: 0, lap: 0, boost: 0 }
    const now = ac.currentTime
    this.last = now
    this.grit = now
    // Finite harmonic spectra give each engine a distinct exhaust note without
    // the sharp high partials of a raw square or saw oscillator.
    const spectra = [
      [1, 0.55, 0.18, 0.24, 0.08, 0.11],
      [1, 0.28, 0.31, 0.15, 0.16],
      [1, 0.23, 0.44, 0.05, 0.14],
      [1, 0.83, 0.26, 0.14, 0.2, 0.11],
      [1, 0.7, 0.35, 0.58, 0.17, 0.24],
      [1, 0.12, 0.05],
    ]
    for (const [i, driver] of r.start.roster.entries()) {
      const model = driver.model
      const base = ac.createOscillator(),
        overtone = ac.createOscillator(),
        blend = ac.createGain()
      const harmonics = [0, ...spectra[model]]
      base.setPeriodicWave(
        ac.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics)),
      )
      overtone.type = model === 5 ? 'sine' : 'triangle'
      blend.gain.value = model === 5 ? 0.11 : 0.32
      const mix = ac.createGain(),
        tone = ac.createBiquadFilter(),
        pan = ac.createStereoPanner()
      tone.type = 'lowpass'
      tone.Q.value = -4
      mix.gain.value = 0
      base.frequency.value = 49 + 4 * i
      overtone.frequency.value = 26 + 2 * i
      base.connect(tone)
      overtone.connect(blend).connect(tone)
      tone.connect(mix).connect(pan).connect(this.fx)
      pan.connect(this.reflections!)
      base.start()
      overtone.start()
      this.engines.push({ base, overtone, mix, tone, pan, model, speed: 0, gear: 0, shift: 0, cruise: 0 })
    }
    // Tire scrub, separate left/right air currents, road texture,
    // passing cars and the local ambience around each course.
    for (const [i, q] of [2.6, 0.57, 0.68, 1.1, 0.8, 1.7].entries()) {
      const sound = ac.createBufferSource(),
        level = ac.createGain(),
        filter = ac.createBiquadFilter(),
        pan = ac.createStereoPanner()
      sound.buffer = this.noise!
      sound.loop = true
      sound.playbackRate.value = 0.78 + i * 0.095
      level.gain.value = 0
      filter.type = 'bandpass'
      filter.Q.value = q
      sound.connect(filter).connect(level).connect(pan).connect(this.fx)
      pan.connect(this.reflections!)
      sound.start(now, i * 0.317)
      this.hiss.push({ sound, level, filter, pan })
    }
  }
  stop() {
    const t = this.audio?.currentTime ?? 0
    for (const e of this.engines) {
      e.mix.gain.setTargetAtTime(0, t, 0.043)
      e.base.stop(t + 0.287)
      e.overtone.stop(t + 0.287)
    }
    this.engines = []
    this.hiss.forEach((h) => {
      h.level.gain.setTargetAtTime(0, t, 0.027)
      h.sound.stop(t + 0.235)
    })
    this.hiss = []
  }
  update(r: Playback, controls: Controls) {
    const ac = this.audio
    if (!ac || !this.enabled || this.paused) return
    if (!this.engines.length) this.start(r)
    const me = r.cars[r.slot],
      now = ac.currentTime
    const dt = clamp(now - this.last, 0.001, 0.12)
    this.last = now
    const enclosed = me.roam ? 0 : 1 - smooth(-1.8, 4.1, coverDistance(r.c, me.s))
    this.reflections?.gain.setTargetAtTime(enclosed * 0.36, now, 0.048)
    let rush = 0,
      side = 0
    const shifts = [0, 0.23, 0.43, 0.63, 0.82, 1.23]
    this.engines.forEach((e, i) => {
      const v = r.cars[i],
        self = i === r.slot,
        spec = VEHICLES[e.model]
      const speed = Math.abs(v.speed),
        rate = clamp(speed / spec.top, 0, 1.28)
      const gas = self ? controls.gas : clamp(0.56 + (speed - e.speed) * 0.12, 0.06, 1)
      const electric = e.model === 5
      // Hysteresis prevents pitch chatter as speed hovers near a shift point.
      if (!electric && now >= e.shift && !v.air) {
        if (e.gear < 4 && rate > shifts[e.gear + 1]) {
          e.gear++
          e.shift = now + 0.19
        } else if (e.gear > 0 && rate < shifts[e.gear] - 0.061) {
          e.gear--
          e.shift = now + 0.125
        }
      }
      const clutch = 1 - smooth(0, 0.18, e.shift - now)
      const span = shifts[e.gear + 1] - shifts[e.gear]
      const rev = electric ? rate : clamp((rate - shifts[e.gear]) / span, 0, 1)
      const idle = e.gear === 0 ? 0.41 : 0.846 + 0.047 * e.gear
      const rpm =
        idle + rev * (electric ? 0.77 : e.gear === 0 ? 0.895 : 0.43) + 0.118 * gas + (v.air ? 0.11 : 0)
      // Back off the sustained engine once the initial acceleration is over.
      e.speed += (speed - e.speed) * (1 - Math.exp(-dt / 0.31))
      e.cruise +=
        (smooth(0.48, 0.85, rate) * (1 - smooth(0.15, 1.52, Math.abs(speed - e.speed))) - e.cruise) *
        (1 - Math.exp(-dt / 0.67))
      const dx = v.x - me.x,
        dz = circleDiff(v.s - me.s, r.c.length)
      const relative = me.speed - v.speed
      const distance = v.roam || me.roam ? Infinity : Math.hypot(dx, dz)
      const near = 1 / (1 + (distance / 8.8) ** 2)
      const pass = near * smooth(2, 17, Math.abs(relative))
      const doppler = 1 + clamp(relative * 0.009, -0.18, 0.18) * Math.tanh(dz / 4)
      const pan = self
        ? me.x * 0.019
        : clamp((dx + 0.6 * Math.tanh(dz / 5)) / (3.2 + Math.abs(dz) * 0.34), -0.9, 0.9)
      if (!self && !v.finished && pass > rush) {
        rush = pass
        side = pan
      }
      const flutter = 0.008 * Math.sin(now * 13.7 + i) + 0.004 * Math.sin(now * 32.8 + i * 4)
      const hz = (0.78 * spec.pitch + 17) * rpm * doppler * (1 + flutter)
      const trim = electric ? 0.53 : e.model === 1 ? 0.79 : 1
      const volume = self
        ? clamp(this.engineVolume, 0, 1) * (0.055 + 0.045 * gas + 0.035 * rate) * (1 - 0.46 * e.cruise)
        : (0.023 + 0.017 * rate) * near + 0.048 * pass
      e.mix.gain.setTargetAtTime(
        v.finished || me.finished ? 0 : volume * trim * (0.56 + 0.44 * clutch),
        now,
        0.042,
      )
      e.tone.frequency.setTargetAtTime((self ? 252 : 205) + rate * 188 + gas * 199 + pass * 415, now, 0.084)
      e.pan.pan.setTargetAtTime(pan, now, 0.065)
      e.base.frequency.setTargetAtTime(hz, now, e.shift > now ? 0.045 : 0.089)
      e.overtone.frequency.setTargetAtTime(hz * (electric ? 1.502 : 0.503), now, 0.082)
    })
    const slide = clamp(Math.abs(me.slip) * 0.11 + (me.slide ? 0.34 : 0), 0, 1)
    const speed = clamp(Math.abs(me.speed) / 34, 0, 1.22)
    const loose = r.c.index === 3 || r.c.index === 2
    const arm = r.c.forkAt(me.s)
    const verge = arm
      ? Math.min(arm.outer - Math.abs(me.x), Math.abs(me.x) - arm.inner)
      : r.c.gate - Math.abs(me.x)
    const crossing = !me.roam && onFord(r.c, me.s) && me.air < 0.17
    if (crossing && !this.wet && !me.finished && speed > 0.18) {
      const splash = Math.min(1, speed)
      this.burst(0, 0.46, 437, 1650, splash * 0.32)
      this.burst(0.049, 0.65, 2437, 525, splash * 0.23)
      this.burst(0.113, 0.49, 3966, 941, splash * 0.13)
    }
    this.wet = crossing
    const dirt = crossing ? 0 : loose ? 1 : smooth(2.5, 1.3, verge)
    const air = speed ** 1.85 * (me.air ? 1.47 : 1 - 0.47 * enclosed)
    const gust = 0.13 * Math.sin(now * 2.23) + 0.07 * Math.sin(now * 5.26)
    const ground = me.air ? 0 : speed
    // A moving listener passes the stands, exposed decks and forest edges.
    // Keep a little air in the mix even if the driver lifts off for a corner.
    const track = r.c.index
    const atLine = 1 - smooth(4, 47, Math.abs(circleDiff(me.s, r.c.length)))
    const swell = 0.5 + 0.5 * Math.sin(me.s * 0.037 + now * 1.54)
    const edge = smooth(1, 10, r.c.bridgeLift(me.s))
    const ambience = [
      0.062 * atLine,
      0.06 * edge,
      0.025 * swell,
      0.034 * swell,
      0.056 * enclosed,
      0.042 * atLine + 0.02 * swell,
      0.071 * atLine,
      0.043 * atLine + 0.019 * swell,
      0.05 * atLine + 0.063 * enclosed,
      0.037 * atLine + 0.032 * swell,
    ][track]
    const pitch = [
      937 + 344 * swell,
      623,
      1987,
      1208,
      298 + 350 * swell,
      663 + 300 * swell,
      1053 + 380 * swell,
      1614,
      1096 - 687 * enclosed,
      804 + 490 * swell,
    ][track]
    const gains = [
      slide * ground * (loose ? 0.132 : 0.203),
      air * 0.045 * (1 + gust),
      air * 0.045 * (1 - gust),
      crossing ? ground * 0.235 : ground * (0.042 + dirt * 0.112) * (0.92 + 0.09 * Math.sin(now * 21.4)),
      rush * 0.172,
      (ambience + 0.012) * (1 + gust),
    ]
    const freqs = [
      (loose ? 580 : 988) + slide * 537 + Math.sin(16 * now) * 86,
      530 + speed * 394,
      672 + speed * 367,
      crossing ? 1444 : (loose ? 308 : 194) + speed * 148 + Math.sin(now * 14.4) * 83,
      614 + 1388 * rush,
      pitch,
    ]
    const pans = [
      clamp(me.slip * 0.105, -0.67, 0.67),
      -0.71,
      0.71,
      clamp(me.x * 0.071, -1, 1),
      side,
      (swell - 0.5) * 1.3,
    ]
    this.hiss.forEach((h, i) => {
      h.filter.frequency.setTargetAtTime(freqs[i], now, 0.052)
      h.level.gain.setTargetAtTime(me.finished ? 0 : gains[i], now, 0.051)
      h.pan.pan.setTargetAtTime(pans[i], now, 0.059)
    })
    if (!me.finished && ground > 0.21 && dirt > 0.1 && now > this.grit) {
      const f = 624 + Math.random() * 1280
      this.burst(0, 0.037 + Math.random() * 0.048, f, f * 0.38, dirt * ground * (0.059 + 0.083 * slide))
      this.grit = now + (0.046 + Math.random() * 0.126) / ground
    }
    if (me.hit > this.prev.hit + 0.084) this.cue('crash')
    if (me.boost > this.prev.boost + 0.22) this.cue('boost')
    if (me.air > 0.055 && this.prev.air <= 0.055) this.cue('jump')
    if (!me.air && this.prev.air > 0.03) this.cue('land')
    if (me.laps.length > this.prev.lap) this.cue(me.finished ? 'finish' : 'lap')
    this.prev = { hit: me.hit, air: me.air, boost: me.boost, lap: me.laps.length }
  }
  // A rounded pluck with a short sustain for bass and a longer decay for keys.
  private voice(
    hz: number,
    wait: number,
    len: number,
    gain: number,
    pan: number,
    type: 'sine' | 'triangle' = 'sine',
  ) {
    const ac = this.audio!
    const source = ac.createOscillator(),
      level = ac.createGain(),
      position = ac.createStereoPanner()
    const t = ac.currentTime + wait
    position.pan.value = pan
    source.type = type
    source.frequency.value = hz
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(gain, t + 0.011)
    level.gain.exponentialRampToValueAtTime(gain * 0.54, t + len * 0.39)
    level.gain.exponentialRampToValueAtTime(0.0001, t + len)
    source.connect(level).connect(position).connect(this.musicGain!)
    source.start(t)
    source.stop(t + len + 0.003)
  }
  // Scale degrees keep the individual riffs, chords and bass lines in key.
  // Sixteen bars alternate call and response, with different grooves per world.
  musicFrame(track: number, racing: boolean) {
    const ac = this.audio
    if (!ac || this.paused || this.music < 0.005 || !this.enabled || document.visibilityState !== 'visible')
      return
    const song = themes[track]
    const eighth = 30 / (racing ? song.tempo : 109)
    const key = track + (racing ? themes.length : 0)
    if (this.song !== key || this.beat < ac.currentTime - 0.26) {
      this.step = 0
      this.song = key
      this.beat = ac.currentTime + 0.018
    }
    while (this.beat < ac.currentTime + 0.144) {
      const bar = Math.floor(this.step / 8) % 16,
        p = this.step % 8
      const wait = Math.max(0, this.beat - ac.currentTime) + (p % 2) * song.swing
      const degree = song.chords[bar % 8]
      const pitch = (d: number) => song.root * 2 ** ((scale[d % 7] + 12 * Math.floor(d / 7)) / 12)
      const root = pitch(degree)
      const bass = root * (root > 189 ? 0.25 : 0.5)
      const soft = track === 4 || track === 5
      const drive = racing && (track === 1 || track === 6)
      if (p === 0 || p === 3 || p === 5 || (p === 7 && bar % 2)) {
        const hz = p === 3 ? bass * 1.5 : p === 5 ? bass * 2 : bass
        this.voice(hz, wait, eighth * (p === 0 ? 2.91 : 1.54), p === 0 ? 0.265 : 0.183, 0, 'triangle')
      }
      if (p === 1 || p === 4 || (p === 6 && bar % 2 === 0)) {
        for (const [i, d] of [0, 2, 4, 6].entries()) {
          const raw = pitch(degree + d)
          const hz = raw < 255 ? raw * 2 : raw
          this.voice(
            hz,
            wait + i * 0.008,
            eighth * (soft ? 3.85 : 1.83),
            i === 0 ? 0.056 : 0.046,
            (i % 2 ? 1 : -1) * 0.48,
          )
        }
      }
      const motif = song.riff[(p + (bar % 2) * 8) % 16]
      if (motif >= 0 && bar % 4 !== 3) {
        const answer = bar >= 8 && p > 3
        const hz = pitch(degree + motif) * (root > 185 ? 1 : 2) * (answer ? 2 : 1)
        const strength = answer ? 0.091 : 0.129
        const len = eighth * (soft ? 3.6 : 1.89)
        this.voice(hz, wait, len, strength, 0.18, drive ? 'triangle' : 'sine')
        this.voice(hz * (track === 2 ? 3.01 : 2.002), wait, 0.145, strength * 0.32, 0.26)
        if (!drive) this.voice(hz, wait + 1.49 * eighth, len * 0.74, strength * 0.196, -0.49)
      }
      // The kick sweeps quickly then settles, leaving space for the bass.
      if (p === 0 || p === 4 || (drive && p % 2 === 0) || (racing && p === 7 && bar % 2 === 1)) {
        this.note(142, 48, wait, 0.233, 0.44, 'sine', true)
        this.note(66, 46, wait, 0.34, 0.29, 'sine', true)
      }
      if (p === 2 || p === 6) {
        this.note(192, 136, wait, 0.138, 0.196, 'triangle', true)
        this.burst(wait, 0.198, 2694, 945, 0.294, true)
        this.burst(wait + 0.023, 0.141, 4183, 1828, 0.156, true)
      }
      if (racing || p % 2) this.burst(wait, p === 7 ? 0.188 : 0.104, 7780, 4450, p % 2 ? 0.162 : 0.062, true)
      if (racing && bar % 4 === 3 && p >= 6) {
        this.note(p === 6 ? 223 : 168, 92, wait, 0.18, 0.196, 'triangle', true)
        this.burst(wait + eighth / 2, 0.089, 4820, 1844, 0.167, true)
      }
      this.step++
      this.beat += eighth
    }
  }
}

const scale = [0, 2, 4, 5, 7, 9, 11]
const themes = [
  {
    root: 130.81,
    tempo: 132,
    swing: 0.021,
    chords: [0, 2, 3, 4, 5, 1, 3, 4],
    riff: [4, -1, 6, 8, -1, 6, 4, -1, -1, 2, 4, -1, 6, -1, 4, -1],
  },
  {
    root: 146.83,
    tempo: 146,
    swing: 0,
    chords: [5, 3, 0, 4, 5, 3, 1, 4],
    riff: [7, 4, -1, 2, -1, 4, 7, 6, 4, -1, 2, 4, -1, 7, -1, 4],
  },
  {
    root: 164.81,
    tempo: 126,
    swing: 0.037,
    chords: [3, 4, 2, 5, 1, 4, 0, 0],
    riff: [2, -1, 4, 6, -1, 7, -1, 4, -1, 2, 4, -1, 7, 6, 4, -1],
  },
  {
    root: 110,
    tempo: 135,
    swing: 0.044,
    chords: [0, 3, 0, 4, 3, 0, 1, 4],
    riff: [7, -1, 4, -1, 2, 4, -1, 6, 7, -1, -1, 4, 2, -1, 0, -1],
  },
  {
    root: 123.47,
    tempo: 119,
    swing: 0.009,
    chords: [5, 2, 3, 0, 1, 5, 3, 4],
    riff: [4, -1, -1, 8, -1, -1, 7, -1, 6, -1, 4, -1, -1, 2, -1, -1],
  },

  {
    root: 138.59,
    tempo: 128,
    swing: 0.006,
    chords: [5, 5, 3, 1, 2, 2, 3, 4],
    riff: [-1, 2, 4, 7, -1, 6, -1, 4, 2, -1, 4, 6, 4, -1, 2, -1],
  },
  {
    root: 164.81,
    tempo: 149,
    swing: 0.012,
    chords: [0, 4, 1, 5, 3, 0, 3, 4],
    riff: [4, -1, 7, 9, -1, 7, 4, 2, -1, 4, -1, 7, 6, 4, 2, -1],
  },
  {
    root: 130.81,
    tempo: 134,
    swing: 0.04,
    chords: [0, 1, 4, 0, 3, 2, 5, 4],
    riff: [-1, 4, 6, -1, 7, 4, -1, 2, 0, -1, 2, 4, 7, -1, 6, -1],
  },
  {
    root: 116.54,
    tempo: 123,
    swing: 0.046,
    chords: [1, 4, 0, 5, 1, 4, 2, 5],
    riff: [6, -1, 4, 2, -1, 4, -1, 6, -1, 7, 6, -1, 4, 2, -1, 0],
  },
  {
    root: 146.83,
    tempo: 142,
    swing: 0.014,
    chords: [5, 0, 3, 4, 2, 5, 3, 4],
    riff: [0, 2, -1, 4, 6, -1, 7, 9, 7, -1, 6, 4, -1, 2, -1, 4],
  },
]
