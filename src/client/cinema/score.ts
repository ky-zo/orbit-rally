import { clamp, randomStream } from '../../shared/data.ts'
import { FILM_SECONDS, LAP_SECONDS } from './film.ts'

export interface SoundOptions {
  sound?: boolean
  music?: number
  fx?: number
  short?: boolean
}
const pitch = (m: number) => 440 * 2 ** ((m - 69) / 12)

// Original sixteen-bar cue. One beat is half a second. Cuts, jumps and the
// propeller sweep land on the same grid in real time and in the exported movie.
const chords = [
  [41, 57, 60, 64, 67],
  [43, 59, 62, 65, 69],
  [40, 56, 59, 62, 64],
  [45, 55, 60, 64, 67],
  [38, 53, 57, 60, 64],
  [43, 53, 59, 62, 67],
  [36, 55, 59, 62, 64],
  [36, 58, 60, 64, 67],
  [41, 57, 60, 64, 67],
  [43, 59, 62, 65, 69],
  [40, 56, 59, 62, 64],
  [45, 55, 60, 64, 67],
  [38, 53, 57, 60, 64],
  [43, 53, 59, 62, 67],
  [36, 55, 59, 62, 64],
  [36, 55, 60, 64, 69],
]
const phrases = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 60, 64, 67, 69],
  [71, 0, 0, 67, 0, 0, 74, 0, 0, 0, 71, 0, 0, 67, 65, 0],
  [64, 0, 0, 68, 0, 71, 0, 0, 74, 0, 0, 0, 71, 0, 68, 0],
  [69, 0, 0, 72, 0, 0, 76, 0, 0, 0, 72, 0, 69, 0, 67, 0],
  [65, 0, 0, 69, 0, 0, 72, 0, 0, 0, 76, 0, 74, 0, 72, 0],
  [71, 0, 0, 0, 67, 0, 65, 0, 0, 0, 62, 0, 65, 0, 67, 0],
  [64, 0, 0, 67, 0, 0, 72, 0, 0, 0, 76, 0, 74, 0, 72, 0],
  [70, 0, 0, 67, 0, 0, 64, 0, 0, 0, 0, 0, 60, 64, 67, 70],
]
const drums = [0, 6, 8, 11, 14]
const bassLine = [0, 0, 12, 7, 12, 10, 7]
const bassAt = [0, 3, 6, 7, 10, 12, 14]
export class Score {
  private output: GainNode
  private beat = 0
  private noise: AudioBuffer
  private music: GainNode
  private fx: GainNode
  private keys: GainNode
  private duration: number
  private random = randomStream(157)
  constructor(
    private ac: BaseAudioContext,
    private start: number,
    private options: SoundOptions = {},
  ) {
    this.duration = options.short ? LAP_SECONDS : FILM_SECONDS
    const amp = ac.createGain()
    amp.gain.value = 0.85
    amp.gain.setValueAtTime(0.85, start + this.duration - 0.56)
    amp.gain.linearRampToValueAtTime(0, start + this.duration - 0.013)
    const compressor = ac.createDynamicsCompressor()
    compressor.threshold.value = -13
    compressor.ratio.value = 4
    this.output = ac.createGain()
    amp.connect(compressor).connect(this.output).connect(ac.destination)
    this.music = ac.createGain()
    this.music.gain.value = clamp(options.music ?? 0.7, 0, 1)
    this.music.connect(amp)
    this.fx = ac.createGain()
    this.fx.gain.value = clamp(options.fx ?? 0.68, 0, 1)
    this.fx.connect(amp)
    this.keys = ac.createGain()
    this.keys.connect(this.music)
    const echo = ac.createDelay()
    echo.delayTime.value = 0.375
    const feedback = ac.createGain()
    feedback.gain.value = 0.197
    this.keys.connect(echo).connect(feedback).connect(this.music)
    feedback.connect(echo)
    this.noise = ac.createBuffer(1, Math.floor(4 * ac.sampleRate), ac.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = 2 * this.random() - 1
  }
  mute(silent: boolean) {
    this.output.gain.setTargetAtTime(silent ? 0 : 1, this.ac.currentTime, 0.018)
  }
  private tone(
    dest: AudioNode,
    time: number,
    len: number,
    from: number,
    to: number,
    gain: number,
    wave: OscillatorType = 'sine',
    attack = 0.009,
    pan = 0,
  ) {
    const ac = this.ac
    const source = ac.createOscillator()
    source.type = wave
    source.frequency.setValueAtTime(from, time)
    source.frequency.exponentialRampToValueAtTime(to, time + len * 0.744)
    const volume = ac.createGain()
    volume.gain.setValueAtTime(0, time)
    volume.gain.linearRampToValueAtTime(gain, time + attack)
    volume.gain.exponentialRampToValueAtTime(0.00017, time + len)
    source.connect(volume)
    if (pan !== 0) {
      const stereo = ac.createStereoPanner()
      stereo.pan.value = pan
      volume.connect(stereo).connect(dest)
    } else volume.connect(dest)
    source.start(time)
    source.stop(time + len + 0.012)
  }
  private sweep(
    dest: AudioNode,
    time: number,
    len: number,
    f1: number,
    f2: number,
    level: number,
    attack = 0.003,
  ) {
    const ac = this.ac
    const src = ac.createBufferSource()
    src.buffer = this.noise
    const filter = ac.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.87
    filter.frequency.setValueAtTime(f1, time)
    filter.frequency.exponentialRampToValueAtTime(f2, time + len)
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.linearRampToValueAtTime(level, time + attack)
    gain.gain.linearRampToValueAtTime(0.0001, time + len)
    src.connect(filter).connect(gain).connect(dest)
    src.start(time, this.random() * 0.75)
    src.stop(time + len + 0.01)
  }
  private pass(t: number, plane: boolean) {
    const ac = this.ac
    const pan = ac.createStereoPanner()
    const l = plane ? 2.4 : 1.75
    pan.pan.setValueAtTime(plane ? 0.72 : -0.51, t)
    pan.pan.linearRampToValueAtTime(plane ? -0.93 : 0.49, t + l)
    pan.connect(this.fx)
    const motor = ac.createOscillator()
    motor.type = plane ? 'triangle' : 'sawtooth'
    motor.frequency.setValueAtTime(plane ? 83 : 106, t)
    motor.frequency.exponentialRampToValueAtTime(plane ? 122 : 311, t + l * 0.52)
    motor.frequency.exponentialRampToValueAtTime(plane ? 63 : 151, t + l)
    const lp = ac.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = plane ? 410 : 715
    const volume = ac.createGain()
    volume.gain.setValueAtTime(0, t)
    volume.gain.linearRampToValueAtTime(plane ? 0.252 : 0.094, t + l * 0.472)
    volume.gain.linearRampToValueAtTime(0, t + l)
    motor.connect(lp).connect(volume).connect(pan)
    motor.start(t)
    motor.stop(t + l + 0.012)
    if (plane) {
      const tremolo = ac.createOscillator()
      const depth = ac.createGain()
      depth.gain.value = 0.365
      tremolo.frequency.value = 16.8
      tremolo.connect(depth).connect(pan.pan)
      tremolo.start(t)
      tremolo.stop(t + l)
    }
    this.sweep(pan, t, l, 211, 866, plane ? 0.396 : 0.133, l * 0.56)
  }
  private sixteenth(step: number) {
    const bar = Math.floor(step / 16)
    const k = step % 16
    const time = this.start + step * 0.125
    const t = time + (k % 2 ? 0.008 : 0)
    const short = !!this.options.short
    const i = short ? [4, 5, 15][bar] : bar
    const chord = chords[i]
    const final = i === 15
    if (!short && (step === 0 || step === 233)) this.pass(time, true)
    if (!short && [53, 93, 133, 173, 213].includes(step)) {
      this.sweep(this.fx, time, 0.62, 252, 3612, 0.337, 0.312)
      this.tone(this.fx, time + 0.187, 0.286, 263, 1180, 0.149, 'sine', 0.083)
      this.tone(this.fx, time + 0.357, 0.273, 1145, 731, 0.116, 'sine', 0.005)
    }
    if (short ? step === 23 : [35, 75, 115, 155, 195].includes(step)) this.pass(time, false)
    if (i !== 0 && !final) {
      if (drums.includes(k)) {
        this.tone(this.music, t, 0.248, 171, 43, k === 0 ? 0.564 : 0.413, 'sine', 0.003)
        this.tone(this.music, t, 0.075, 745, 62, 0.227, 'triangle', 0.002)
      }
      if (k === 4 || k === 12 || (i === 13 && k >= 13)) {
        this.tone(this.music, t, 0.148, 242, 127, 0.225, 'triangle', 0.004)
        this.sweep(this.music, t, 0.104, 2800, 1105, 0.237)
        this.sweep(this.music, t + 0.015, 0.155, 3870, 1300, 0.118)
      }
      if (k % 2 === 0 || k === 15)
        this.sweep(this.music, t, k === 10 ? 0.17 : 0.062, 9760, 5720, k % 4 === 2 ? 0.131 : 0.073)
      const bass = bassAt.indexOf(k)
      if (bass >= 0) {
        const hz = pitch(chord[0] + (k === 12 ? chord[3] - chord[1] : bassLine[bass]))
        this.tone(this.music, t, 0.281, hz * 1.051, hz, 0.412, 'triangle', 0.008)
        this.tone(this.music, t, 0.361, hz, hz, 0.177, 'sine', 0.006)
      }
    }
    if ([0, 3, 6, 11, 14].includes(k) && (!final || k === 0)) {
      chord.slice(1).forEach((n, j) => {
        const hz = pitch(n)
        this.tone(
          this.music,
          t + 0.007 * j,
          final ? 1.83 : k === 0 ? 0.65 : 0.329,
          hz,
          hz * 0.997,
          0.134,
          'triangle',
          0.007,
          j * 0.32 - 0.45,
        )
        this.tone(
          this.music,
          t + 0.007 * j,
          final ? 0.985 : 0.168,
          hz * 2,
          hz * 2.005,
          0.051,
          'sine',
          0.012,
          j * 0.25 - 0.375,
        )
      })
    }
    const lead = final ? [72, 0, 76, 0, 79, 0, 84, 0, 0, 0, 0, 0, 0, 0, 0, 0][k] : phrases[i % 8][k]
    if (lead) {
      const hz = pitch(lead + (i === 12 || i === 13 ? 12 : 0))
      this.tone(this.keys, t, final ? 1.031 : 0.492, hz * 0.988, hz, 0.255, 'triangle', 0.014)
      this.tone(this.keys, t, final ? 1.402 : 0.399, hz, hz * 1.009, 0.211, 'sine', 0.01, 0.222)
      this.tone(this.keys, t, 0.194, hz * 2.995, hz * 3, 0.077, 'sine', 0.004, -0.25)
    }
  }
  schedule(until: number) {
    while (this.beat < Math.min(until, this.duration) * 8) this.sixteenth(this.beat++)
  }
}
