import { ios } from '../platform.ts'
import { Vector3 } from 'three'
import { mapGP, cornerName } from './gp.ts'
import { LAPS, PAINTS, SLOTS, SERIES_SIZE, TRACKS, VEHICLES, clamp, type Driver } from '../../shared/data.ts'
import { DIFFICULTIES, formatTime, ranking, raceLap } from '../../shared/race.ts'
import { type Circuit, lateral, circleDiff } from '../../shared/circuit.ts'
import type { Lobby } from '../../shared/protocol.ts'
import { $, btn, carPic, show, trackPic, write } from './shell.ts'
import { icon } from './icons.ts'
import type { Playback } from '../net.ts'
import type { View } from '../render/world.ts'
import type { AudioBus } from '../audio.ts'

const place = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] || 'th')
export function safe(value: string) {
  const text = document.createElement('div')
  text.textContent = value
  return text.innerHTML
}
const driverPic = (d: Driver) =>
  `<img draggable="false" class="driver-pic" src="${carPic(d.model, d.paint)}" alt="${VEHICLES[d.model].name}">`

export function renderLobby(l: Lobby, id: string, audio: AudioBus, first: boolean, completed: number) {
  if (first) {
    $('lobby').innerHTML = `
      <div class="curtain"></div>
      <div class="overlay-panel"><div class="panel grid-panel">
        ${btn('leave', 'close', 'Leave lobby', 'dismiss')}
        <h2 class="title">${l.cup ? 'Round ' + (completed + 1) + ' / ' + SERIES_SIZE : l.solo ? 'Solo race' : l.code ? 'Friend lobby' : 'Race lobby'}</h2>
        <div class="selected-track">
          <img src="${trackPic(l.track)}" alt=""><div>
          <h3 class="title">${TRACKS[l.track].name}</h3>
          <span>${LAPS} laps · ${DIFFICULTIES[l.level]} bots</span></div>
          ${l.code ? `<button class="copy-code" data-action="copy" title="Copy invite link"><span>Room code<strong>${l.code}</strong></span>${icon('copy')}</button>` : ''}
        </div>
        <div class="lineup"></div>
        <div class="lobby-status"></div>
        <button id="early" class="primary action" data-action="start"><span>${icon('flag')} Start race</span></button>
        <button class="text-button" data-action="leave">Leave lobby</button>
      </div></div>`
  }
  const lineup = $('lobby').querySelector<HTMLElement>('.lineup')!
  const has = Number(lineup.dataset.seats) || 0
  const count = l.roster.filter(Boolean).length
  const humans = l.roster.filter((r) => r && !r.bot).length
  if (count > has && !first) audio.cue('join')
  lineup.dataset.seats = String(count)
  const grid = l.roster
    .map((d, i) =>
      d
        ? `<div class="seat ${d.id === id ? 'me' : ''}"><span class="seat-no">${i + 1}</span>
      ${driverPic(d)}<strong>${safe(d.name)}</strong>
      <span class="role">${d.id === id ? 'You' : d.bot ? 'Bot' : d.id === l.host ? 'Host' : 'Player'}</span>
    </div>`
        : `<div class="seat empty"><span class="seat-no">${i + 1}</span><span>${l.solo ? 'Preparing' : 'Waiting for a driver'}<span class="dots"></span></span></div>`,
    )
    .join('')
  if (lineup.dataset.grid !== grid) {
    lineup.innerHTML = grid
    lineup.dataset.grid = grid
  }
  const hosting = l.host === id
  const label = l.solo
    ? 'Filling the grid'
    : humans === SLOTS
      ? 'Grid full'
      : l.code
        ? hosting
          ? 'Share your room code to invite friends'
          : 'Waiting for the host to start'
        : count === SLOTS
          ? humans === 1
            ? 'Grid ready · 5 bots'
            : humans + ' players · ' + (SLOTS - humans) + ' bots'
          : 'Looking for players'
  $('lobby').querySelector('.lobby-status')!.innerHTML =
    `<span>${label}</span>${l.seconds >= 0 ? `<b>Start in ${Math.max(1, l.seconds)}s</b>` : ''}`
  show('early', hosting)
}

class MiniMap {
  private bg = document.createElement('canvas')
  private context
  private x = 0
  private y = 0
  private mult = 1
  constructor(private c: Circuit) {
    const cv = $<HTMLCanvasElement>('mini')
    cv.width = cv.height = this.bg.width = this.bg.height = 448
    this.context = cv.getContext('2d')!
    const line = this.bg.getContext('2d')!
    const path = (dir: number) =>
      c.samples
        .filter((_, i) => !(i % 6))
        .map((f, i) => {
          const arm = c.forkAt(i * 6 * c.step)
          if (!arm) return this.project(f.n)
          return this.project(lateral(f, dir * (arm.inner + (arm.width - c.gate) * 0.5) * 1.48))
        })
    const points = path(-1)
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const rx = Math.max(...xs) - Math.min(...xs),
      ry = Math.max(...ys) - Math.min(...ys)
    this.mult = 372 / Math.max(rx, ry)
    this.x = 224 - (Math.min(...xs) + rx * 0.5) * this.mult
    this.y = 224 - (Math.min(...ys) + ry * 0.5) * this.mult
    line.beginPath()
    for (const [x, y] of points) line.lineTo(this.x + x * this.mult, this.y + y * this.mult)
    line.closePath()
    if (c.forks.length) {
      line.moveTo(this.x + points[0][0] * this.mult, this.y + points[0][1] * this.mult)
      for (const [x, y] of path(1)) line.lineTo(this.x + x * this.mult, this.y + y * this.mult)
      line.closePath()
    }
    line.lineJoin = 'round'
    line.lineWidth = 27
    line.strokeStyle = '#10264ee8'
    line.stroke()
    line.lineWidth = 13
    line.strokeStyle = '#fdffff'
    line.stroke()
    // Repaint the upper deck last so the lower branch reads as a continuous underpass.
    for (const { over } of c.crossings) {
      line.beginPath()
      for (let d = -17; d <= 17; d += 0.6) {
        const [x, y] = this.project(c.frame(over + d).n)
        line.lineTo(this.x + x * this.mult, this.y + y * this.mult)
      }
      line.lineWidth = 27
      line.strokeStyle = '#10264e'
      line.stroke()
      line.lineWidth = 13
      line.strokeStyle = '#ffe34e'
      line.stroke()
    }
    const [sx, sy] = points[0]
    line.translate(this.x + sx * this.mult, this.y + sy * this.mult)
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++) {
        line.fillStyle = (a + b) % 2 ? '#f8ffff' : '#10264e'
        line.fillRect(a * 9, b * 9, 9, 9)
      }
  }
  project(n: { x: number; y: number; z: number }) {
    if (this.c.index >= SERIES_SIZE) return mapGP(n)
    const scale = Math.acos(clamp(n.y, -1, 1)) / Math.max(0.001, Math.hypot(n.x, n.z))
    return [n.x * scale, n.z * scale]
  }
  paint(r: Playback) {
    const ctx = this.context
    ctx.clearRect(0, 0, 448, 448)
    ctx.drawImage(this.bg, 0, 0)
    const next = this.c.checkpoints[r.cars[r.slot].checkpoint]
    const [gx, gy] = this.project(this.c.frame(next).n)
    ctx.beginPath()
    ctx.arc(this.x + gx * this.mult, this.y + gy * this.mult, 20, 0, Math.PI * 2)
    ctx.fillStyle = '#ffdc19'
    ctx.fill()
    ctx.strokeStyle = '#10264e'
    ctx.lineWidth = 6
    ctx.stroke()
    const slots = r.cars
      .map((_, i) => i)
      .filter((i) => i !== r.slot)
      .concat(r.slot)
    for (const i of slots) {
      const f = this.c.frame(r.cars[i].s),
        arm = this.c.forkAt(r.cars[i].s)
      const [x, y] = this.project(
          r.cars[i].roam
            ? new Vector3().fromArray(r.cars[i].roam!.normal)
            : arm
              ? lateral(f, Math.sign(r.cars[i].x) * (arm.inner + (arm.width - this.c.gate) * 0.5) * 1.48)
              : f.n,
        ),
        me = i === r.slot
      ctx.beginPath()
      ctx.arc(
        clamp(this.x + x * this.mult, 22, 426),
        clamp(this.y + y * this.mult, 22, 426),
        me ? 18.7 : 12.48,
        0,
        Math.PI * 2,
      )
      ctx.fillStyle = PAINTS[r.start.roster[i].paint]
      ctx.strokeStyle = '#10264e'
      ctx.lineWidth = 6.25
      ctx.stroke()
      ctx.fill()
      if (me) {
        ctx.strokeStyle = '#ffef45'
        ctx.lineWidth = 4.75
        ctx.stroke()
      }
    }
  }
}

function touchControls(auto: boolean) {
  const arrows = ios
    ? ''
    : `<div class="touch-group steer">
      <button class="pedal" aria-label="Steer left" data-drive="ArrowLeft">${icon('left')}</button>
      <button class="pedal" aria-label="Steer right" data-drive="ArrowRight">${icon('right')}</button></div>`
  return `${arrows}<div class="touch-group pedals">
      <button class="pedal brake" data-drive="ArrowDown" aria-label="Brake">${icon('brake')}</button>
      ${ios ? '' : '<button class="pedal drift" data-drive="Space">Drift</button>'}
      ${auto ? '' : `<button class="pedal throttle" data-drive="ArrowUp">Gas</button>`}
    </div>`
}
export class RaceUI {
  private mini: MiniMap
  private order = ''
  private cue = ''
  private lastNotice = 0
  private lastLap = 0
  private lastMap = 0
  private manualPedals = false
  constructor(
    private r: Playback,
    touch: boolean,
    auto: boolean,
  ) {
    $('race-ui').innerHTML = `
      <div id="steering-surface" aria-hidden="true"></div>
      ${r.start.freeDrive ? '<div class="standing free-best"><span>Best lap</span><b id="free-best"></b></div>' : ''}
      <div class="standing" ${r.start.freeDrive ? 'hidden' : ''}>
        <div class="sticker" id="place"></div>
        <ol id="leaders"></ol>
      </div>
      <div class="timing">
        <div>${icon('flag')}<span class="title">${r.start.freeDrive ? 'Free Drive' : 'Lap'} <b id="lap" ${r.start.freeDrive ? 'hidden' : ''}>1</b>${r.start.freeDrive ? '' : '/' + LAPS}</span></div>
        <span class="running-time">${icon('time')} <span id="timer">0:00.000</span></span>
      </div>
      <div id="next-gate"><i id="bearing">↑</i><span id="gate-label"></span></div>
      <button class="round" id="recover" data-action="recover" title="Recover (R)" aria-label="Recover">${icon('reset')}</button>
      <div class="tools race-tools">
        ${btn('sound', 'sound', 'Sound (M)', 'race-volume')}
        ${btn('camera', 'camera', 'Change camera (C)')}
        ${btn('pause', 'pause', 'Race menu (Esc)')}
      </div>
      <div class="player-marker" id="marker"><span class="title">You</span><i></i>
      <svg aria-hidden="true" class="nose" viewBox="0 0 22 18"><path d="M11 1.6 20 16l-9-3.3L2 16Z" fill="#ffe628" stroke="#112850" stroke-width="2.1" stroke-linejoin="round"/></svg></div>
      <div id="opponents">${r.start.roster
        .map((driver, i) =>
          driver.bot || i === r.slot
            ? ''
            : `<div hidden class="opponent" id="opponent-${i}" style="--paint:${PAINTS[driver.paint]}">${safe(driver.name)}</div>`,
        )
        .join('')}</div>
      <div id="countdown" hidden></div>
      <div id="drive-tip" class="tip-keys"></div>
      <span hidden id="corner"></span>
      <canvas id="mini" aria-label="Race progress by car color"></canvas>
      <div class="speed-meter">
        <div class="speed-value sticker"><span id="velocity">0</span> <small>km/h</small></div>
        <div class="boost-meter">
          ${icon('boost')}<div class="gauge"><div id="energy"></div></div>
        </div>
        <div class="drift-word title" id="feedback"></div>
      </div>
      <div id="touch-inputs" hidden>${touchControls(auto)}</div>
      <div id="laps-notice" hidden></div>`
    if (r.c.index >= SERIES_SIZE) $('corner').dataset.gp = ''
    this.mini = new MiniMap(r.c)
    this.touch(touch, auto)
  }
  touch(on: boolean, auto: boolean) {
    this.manualPedals = on && !auto
    $('race-ui').classList.toggle('touch', on)
    show('touch-inputs', on)
    show('steering-surface', on || ios)
    $('drive-tip').innerHTML = on
      ? ios
        ? auto
          ? 'Tap to steer · Drag outward to drift'
          : 'Hold Gas · Tap either side to steer'
        : auto
          ? 'Auto-accelerate on'
          : 'Hold Gas to accelerate'
      : `<span>${auto ? 'Auto-accelerate on' : '<kbd>↑</kbd> Gas'}</span><span><kbd>←</kbd><kbd>→</kbd> Steer</span><span><kbd>↓</kbd> Brake</span><span><kbd>Space</kbd> Drift</span>`
  }
  update(view: View, audio: AudioBus, now: number, practiceBest?: number) {
    const { cars, slot, clock, start } = this.r
    const v = cars[slot],
      order = ranking(cars)
    const pos = order.indexOf(slot) + 1
    if (this.order !== order.join('')) {
      this.order = order.join('')
      $('place').innerHTML = `${pos}<sup>${place(pos).slice(1)}</sup><small>/${cars.length}</small>`
      $('leaders').innerHTML = order
        .map((i, n) => {
          const d = start.roster[i]
          return `<li class="${i === slot ? 'self' : ''}"><span>${n + 1}</span><i style="--paint:${PAINTS[d.paint]}"></i><b>${i === slot ? 'You' : safe(d.name)}</b></li>`
        })
        .join('')
    }
    if (this.r.c.index >= SERIES_SIZE) {
      const corner = clock > 0 && !v.roam ? cornerName(this.r.c, v.s) : ''
      write('corner', corner)
      show('corner', !!corner)
    }
    if (start.freeDrive) write('free-best', formatTime(practiceBest ?? -1))
    write('lap', String(raceLap(v)))
    const gates = this.r.c.checkpoints
    const target = gates[v.checkpoint]
    const gate =
      v.checkpoint === 0
        ? 'Start'
        : v.checkpoint === gates.length - 1
          ? 'Finish'
          : 'Checkpoint ' + v.checkpoint + '/' + (gates.length - 2)
    const missed = !v.roam && v.s >= v.laps.length * this.r.c.length + target
    write('gate-label', (missed ? 'Missed · ' : '') + gate)
    $('bearing').style.transform = 'rotate(' + view.gateBearing(slot, target) + 'rad)'
    show(
      'recover',
      !!v.roam ||
        missed ||
        v.offRoad > 0 ||
        this.r.start.freeDrive === true ||
        $('race-ui').classList.contains('touch'),
    )
    write('timer', formatTime(Math.max(0, start.freeDrive ? (v.checkpoint ? clock - v.time : 0) : clock)))
    write('velocity', String(Math.round(Math.abs(v.speed) * 6.27)))
    const boosting = v.boost > 0,
      charged = v.charge >= 0.62
    const energy = boosting ? clamp(v.boost / 1.15, 0, 1) : Math.min(1, v.charge / 0.84)
    $('energy').style.transform = 'scaleX(' + energy + ')'
    $('energy').classList.toggle('charged', charged || boosting)
    const fork = this.r.c.forks.find(({ start }) => {
      const d = circleDiff(v.s - start, this.r.c.length)
      return d > -37 && d < 0
    })
    const feedback =
      v.offRoad > 0 && !start.freeDrive
        ? 'Off track'
        : fork
          ? fork.side < 0
            ? 'Boost left'
            : 'Boost right'
          : boosting
            ? 'Boost!'
            : v.air > 0.39
              ? 'Air time!'
              : charged
                ? 'Release!'
                : v.slide
                  ? 'Drift'
                  : v.recovery > 0.5
                    ? 'Recovered'
                    : ''
    write('feedback', feedback)
    let cue = clock < -3 ? '' : clock <= 0 ? String(Math.ceil(-clock)) : clock < 0.811 ? 'Go!' : ''
    if (cue === '0') cue = 'Go!'
    if (start.freeDrive) cue = ''
    if (cue !== this.cue) {
      this.cue = cue
      $('countdown').innerHTML = cue ? `<span class="title sticker">${cue}</span>` : ''
      if (cue) audio.cue(cue === 'Go!' ? 'go' : 'ready')
    }
    show('countdown', !!cue)
    const marker = view.playerScreen(slot)
    const point = clock > 2.6 ? view.driverArrow(slot) : { ...marker, angle: 0 }
    $('marker').style.transform = `translate3d(${point.x}px,${point.y}px,0) rotate(${point.angle}rad)`
    $('marker').classList.toggle('compact', clock > 2.6)
    const placed = [marker]
    for (let i = 0; i < start.roster.length; i++) {
      if (i === slot) continue
      const tag = $('opponent-' + i)
      if (!tag) continue
      const pos = view.playerScreen(i)
      const near = placed.some((p) => Math.abs(pos.x - p.x) < 91 && Math.abs(pos.y - p.y) < 58)
      tag.hidden =
        start.roster[i].bot || !pos.visible || near || pos.y < view.h * 0.16 || pos.y > view.h * 0.896
      if (!tag.hidden) {
        tag.style.transform = `translate3d(${pos.x}px,${pos.y}px,0)`
        placed.push(pos)
      }
    }
    show('drive-tip', (!this.manualPedals && clock < 3.2) || (clock < 17 && Math.abs(v.speed) < 1.1))
    if (now - this.lastMap > 32) {
      this.mini.paint(this.r)
      this.lastMap = now
    }
    if (v.laps.length !== this.lastLap) {
      this.lastLap = v.laps.length
      this.lastNotice = clock + 2.18
    }
    const left = start.freeDrive ? Infinity : (this.r.state?.finishBy ?? 210) - clock
    const notice =
      left <= 15
        ? Math.max(1, Math.ceil(left)) + 's to finish'
        : this.lastLap > 0 && this.lastNotice > clock
          ? 'Lap ' + this.lastLap + ' · ' + formatTime(v.laps.at(-1)!)
          : ''
    show('laps-notice', !!notice)
    write('laps-notice', notice)
  }
}

export function results(r: Playback, first: boolean, record: boolean, reward = '') {
  const order = ranking(r.cars)
  const v = r.cars[r.slot]
  if (first) {
    const n = order.indexOf(r.slot) + 1
    $('results').innerHTML = `
      <div class="curtain"></div>
      <div class="overlay-panel"><div class="panel finish-panel">
        <h2 class="title">${!v.finished ? 'Time’s up' : n === 1 ? 'Victory!' : place(n) + ' place'}</h2>
        <p>${TRACKS[r.start.track].name} · ${v.laps.length} of ${LAPS} laps${reward ? `<span class="xp-earned">${safe(reward)}</span>` : ''}</p>
        <div class="time-info">
        <span>Race time <strong>${formatTime(v.finished || -1)}</strong></span>
        <span>Fastest lap <strong>${formatTime(Math.min(...v.laps))}</strong></span>
        </div>
        ${record ? `<div class="record">${icon('trophy')} New personal best</div>` : ''}
        <div class="lineup"></div>
        <div class="postlinks"><button data-action="times">${icon('time')} Top times</button><button data-action="film">${icon('resume')} Watch film</button></div>
        <div class="pair">
          <button class="pill" data-action="leave">${icon('home')} Tracks</button>
          <button class="primary action" data-action="again"><span>Race again</span></button>
        </div>
      </div></div>`
  }
  const board = $('results').querySelector<HTMLElement>('.lineup')!
  const rows = order
    .map((i, j) => {
      const d = r.start.roster[i]
      const driver = r.cars[i]
      const finished = driver.finished
        ? formatTime(driver.finished)
        : r.state?.done
          ? 'DNF'
          : 'Lap ' + raceLap(driver)
      return `<div class="seat ${i === r.slot ? 'me' : ''}"><span class="seat-no">${j + 1}</span>${driverPic(d)}
      <strong>${i === r.slot ? 'You' : safe(d.name)}</strong><span>${finished}</span></div>`
    })
    .join('')
  if (board.dataset.grid !== rows) {
    board.innerHTML = rows
    board.dataset.grid = rows
  }
}
