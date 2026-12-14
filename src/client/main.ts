import { awardXP, finishXP, lapXP } from './progression.ts'
import { ios, native, raceHost } from './platform.ts'
import { routePreview, locations } from './ui/gp.ts'
import './ui/base.css'
import './ui/panels.css'
import './ui/race.css'
import './ui/competition.css'
import { playFlyover } from './cinema/flyover.ts'
import { cupPanel, cupResults, selectDifficulty, TopTimes } from './ui/competition.ts'
import { seriesTracks, startCup, finishRound } from './championship.ts'
import { driverKey, forgetDriver } from './identity.ts'
import { SERIES_SIZE, TRACKS, VEHICLES, PAINTS, nickname, mod } from '../shared/data.ts'
import { IDLE, ranking, type Controls } from '../shared/race.ts'
import { validRoom, type Event as NetEvent, type Lobby, type Mode } from '../shared/protocol.ts'
import { readPrefs, persist } from './profile.ts'
import { AudioBus } from './audio.ts'
import { Practice } from './render/practice.ts'
import { Inputs } from './inputs.ts'
import { Connection, Playback } from './net.ts'
import { View, cameraNames, type Quality, type CameraMode } from './render/world.ts'
import { $, carPic, shell, show, write } from './ui/shell.ts'
import { icon } from './ui/icons.ts'
import { Panels } from './ui/panels.ts'
import { confetti } from './ui/confetti.ts'
import { RaceUI, renderLobby, results } from './ui/race-ui.ts'

type Screen = 'menu' | 'waiting' | 'lobby' | 'race-ui' | 'results'

class Game {
  prefs = readPrefs()
  times = new TopTimes(this.prefs)
  private level = this.prefs.level
  private garageForCup = false
  private picks: number[] = []
  private restartCup = false
  private watching = false
  sound = new AudioBus(this.prefs.audio, this.prefs.music, this.prefs.fx)
  connection = new Connection((event) => this.receive(event))
  screen: Screen = 'menu'
  panels: Panels
  input: Inputs
  view: View
  lobby?: Lobby
  race?: Playback
  hud?: RaceUI
  private practice?: Practice
  private toastTimer = 0
  private lastSend = 0
  private sent = { ...IDLE }
  private lastResultsCheck = 0
  private record = false
  private holdReset = 0
  constructor() {
    shell()
    const p = this.prefs
    if (ios && window.rallySafeMode) p.quality = 'low'
    this.sound.engineVolume = p.engine
    if (ios) native('scene')
    this.view = new View($<HTMLCanvasElement>('game'), p.track, p.driver, p)
    this.panels = new Panels(p, this.sound, () => this.dismiss())
    this.input = new Inputs(
      (key) => this.shortcut(key),
      () => {
        this.hud?.touch(true, p.auto)
      },
    )
    this.setupEvents()
    this.refreshMenu()
    this.syncButtons()
    requestAnimationFrame((t) => {
      if (ios) native('frame')
      this.frame(t)
      if (ios) native('ready')
    })
    if (!p.named) this.panels.open('welcome')
    else if (ios && !p.practiced) this.startLesson()
    else this.enter()
  }
  private startLesson() {
    if (this.panels.current) this.dismiss()
    this.setScreen('race-ui')
    this.practice = new Practice(this.view, this.prefs.driver, (finished) => {
      this.sound.cue(finished ? 'finish' : 'ready')
      if (this.prefs.haptics) native(finished ? 'boost' : 'checkpoint')
      if (finished) {
        this.prefs.practiced = true
        persist(this.prefs)
        confetti($('race-ui'), Math.round(performance.now()))
      }
    })
  }
  private enter() {
    const params = new URLSearchParams(location.search)
    const code = params.get('room')?.trim().toUpperCase()
    if (code && validRoom(code)) {
      const index = Number(params.get('track'))
      if (Number.isInteger(index) && index >= 0 && index < TRACKS.length) this.choose(index)
      history.replaceState({}, '', location.pathname)
      this.join('invite', code)
    }
  }
  private setupEvents() {
    const canvas = this.view.canvas
    $('player-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        this.action('save')
      }
    })
    $('championship').addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement && e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        this.action('cup-start')
      }
    })
    canvas.addEventListener('pointerdown', (e) => {
      if (this.screen === 'menu') canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (this.screen === 'menu' && canvas.hasPointerCapture(e.pointerId))
        this.view.turn(e.movementX, e.movementY)
    })
    window.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true })
    window.addEventListener('keydown', () => this.sound.unlock(), { capture: true })
    if (ios)
      window.addEventListener('rally-suspend', () => {
        this.input.clear()
        if (
          this.screen === 'race-ui' &&
          !this.panels.current &&
          (this.lobby?.solo || this.race?.start.freeDrive)
        )
          this.action('pause')
      })
    document.addEventListener('visibilitychange', () => {
      this.sound.sync()
      if (document.hidden) this.input.clear()
    })
    document.addEventListener('fullscreenchange', () => this.syncButtons())
    $('ui').addEventListener('click', (e) => {
      if (!(e.target instanceof Element)) return
      const button = e.target.closest('button')
      if (!button) return
      if (button.dataset.action) this.action(button.dataset.action)
      if (button.dataset.track !== undefined) this.choose(Number(button.dataset.track))
      if (button.dataset.paint !== undefined) {
        this.panels.draft.paint = Number(button.dataset.paint)
        this.sound.cue('tick')
        this.panels.showModel(false)
      }
      if (e.detail > 0) button.blur()
    })
    $('ui').addEventListener('submit', (e) => {
      e.preventDefault()
      if ((e.target as Element).id === 'name-form') {
        const name = this.readName('welcome-name')
        if (!name) return
        this.prefs.driver.name = name
        this.prefs.named = true
        this.prefs.shareTimes = $<HTMLInputElement>('share-welcome').checked
        if (this.prefs.cup?.driver.name === 'Racer') this.prefs.cup.driver.name = name
        persist(this.prefs)
        this.dismiss()
        this.refreshMenu()
        this.sound.cue('ready')
        this.enter()
      }
      if ((e.target as Element).id === 'join-form') {
        const code = $<HTMLInputElement>('room-code').value.trim().toUpperCase()
        if (validRoom(code)) this.join('invite', code)
        else this.toast('Use the five characters on your friend’s screen.')
      }
    })
    $('ui').addEventListener('input', (e) => {
      const el = e.target
      if (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) {
        el.setCustomValidity('')
        if (el.id === 'room-code') el.value = el.value.toUpperCase().replace(/[^A-Z2-9]/g, '')
        if (el.dataset.pref) this.preference(el.dataset.pref, el.value, (el as HTMLInputElement).checked)
      }
    })
  }
  private readName(id: string) {
    const field = $<HTMLInputElement>(id)
    const name = nickname(field.value)
    if (!name) {
      field.setCustomValidity('Enter a nickname to continue.')
      field.focus()
      field.reportValidity()
    }
    return name
  }
  private preference(key: string, value: string, checked: boolean) {
    const p = this.prefs
    switch (key) {
      case 'level':
        p.level = Number(value)
        break
      case 'haptics':
        p.haptics = checked
        break
      case 'shareTimes':
        p.shareTimes = checked
        break
      case 'flyover':
        p.flyover = checked
        break
      case 'quality':
        this.view.setQuality(value as Quality)
        break
      case 'recover':
        this.holdReset = performance.now() + 135
        break
      case 'camera':
        p.camera = value as CameraMode
        break
      case 'solo':
        p.solo = value === 'solo'
        break
      case 'auto':
        p.auto = checked
        break
      case 'motion':
        p.motion = checked
        break
      case 'music':
        p.music = this.sound.music = Number(value) / 100
        break
      case 'engine':
        p.engine = this.sound.engineVolume = Number(value) / 100
        break
      case 'fx':
        p.fx = this.sound.volume = Number(value) / 100
        break
      case 'audio':
        this.setAudio(checked)
        break
    }
    this.sound.sync()
    persist(p)
    this.syncButtons()
  }
  private setScreen(screen: Screen) {
    this.screen = screen
    for (const name of ['menu', 'waiting', 'lobby', 'race-ui', 'results'] as const) show(name, name === screen)
    document.body.classList.toggle('playing', screen === 'race-ui')
    this.input.enabled = screen === 'race-ui'
    this.input.clear()
    this.syncButtons()
  }
  private syncButtons() {
    for (const button of document.querySelectorAll<HTMLElement>('[data-action=sound]')) {
      button.innerHTML =
        icon(this.sound.enabled ? 'sound' : 'mute') + (button.classList.contains('pill') ? ' Sound' : '')
      button.setAttribute('aria-pressed', String(this.sound.enabled))
      button.title = this.sound.enabled ? 'Mute (M)' : 'Unmute (M)'
    }
    for (const button of document.querySelectorAll<HTMLElement>('[data-action=full]')) {
      button.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full')
      button.hidden = !document.fullscreenEnabled
    }
    document.body.classList.toggle('auto', this.prefs.auto)
  }
  private setAudio(enabled: boolean) {
    this.prefs.audio = this.sound.enabled = enabled
    this.sound.unlock()
    this.sound.sync()
    this.syncButtons()
    const toggle = document.querySelector<HTMLInputElement>('[data-pref=audio]')
    if (toggle) toggle.checked = enabled
    persist(this.prefs)
  }
  private dismiss() {
    if (!this.panels.current || !this.prefs.named) return
    if (this.panels.current === 'pause' && (this.lobby?.solo || this.race?.start.freeDrive)) this.race?.resume()
    this.times.close()
    this.panels.close()
    this.input.enabled = this.screen === 'race-ui'
    if (this.lobby?.solo) this.connection.freeze(false)
    this.sound.hold(false)
    this.input.clear()
    this.syncButtons()
  }
  private toast(msg: string) {
    window.clearTimeout(this.toastTimer)
    // Native dialogs are in the browser's top layer, so notices follow the open panel.
    if (this.panels.dialog.open) this.panels.dialog.append($('toast'))
    else $('ui').append($('toast'))
    show('toast')
    write('toast', msg)
    this.toastTimer = window.setTimeout(() => show('toast', false), 3100)
  }
  private refreshMenu() {
    const { driver, track } = this.prefs
    $<HTMLImageElement>('menu-car').src = carPic(driver.model, driver.paint)
    $('menu-car').setAttribute('alt', VEHICLES[driver.model].name)
    write('driver-name', this.prefs.named ? driver.name : 'Nickname')
    $('driver-color').style.background = PAINTS[driver.paint]
    const rounds = this.prefs.cup?.rounds.length ?? 0
    const continuing = rounds > 0 && rounds < SERIES_SIZE
    document.querySelector('.cup-long')!.textContent = continuing ? 'Continue cup' : 'Championship'
    document.querySelector('.cup-short')!.textContent = continuing ? 'R' + (rounds + 1) : 'Cup'
    const gp = track >= SERIES_SIZE
    for (const [i, btn] of document.querySelectorAll('#series button').entries())
      btn.setAttribute('aria-pressed', String(i === Number(gp)))
    show('route-preview', gp)
    write('mobile-venue', gp ? locations[track - SERIES_SIZE] : '')
    if (gp) $('route-preview').innerHTML = routePreview(track)
    write('track-name', TRACKS[track].name)
    $('track-name').classList.toggle('long', TRACKS[track].name.length > 13)
    document.querySelectorAll('.planet').forEach((el, i) => {
      el.setAttribute('aria-pressed', String(i === track))
      el.toggleAttribute('hidden', i >= SERIES_SIZE !== gp)
    })
    $('race').title = this.prefs.solo ? 'Race against bots (Enter)' : 'Join a multiplayer race (Enter)'
    this.syncButtons()
  }
  private choose(index: number) {
    const next = mod(index, TRACKS.length)
    const previous = this.prefs.track
    if (previous === next) {
      this.view.turn(0, 0)
      return
    }
    this.sound.cue('move')
    if (next >= SERIES_SIZE !== previous >= SERIES_SIZE) {
      const active = this.prefs.cup
      this.prefs.cup = this.prefs.otherCup
      this.prefs.otherCup = active
    }
    this.prefs.track = next
    persist(this.prefs)
    this.refreshMenu()
    this.view.change(
      next,
      this.prefs.driver,
      mod(next - previous, TRACKS.length) <= 2 ? 1 : -1,
      this.screen === 'menu',
    )
  }
  private join(mode: Mode, code?: string) {
    this.dismiss()
    this.sound.stop()
    this.sound.cue('move')
    this.lobby = this.race = this.hud = undefined
    this.setScreen('waiting')
    this.view.lobby()
    const { track, driver } = this.prefs
    const cup = mode === 'cup' ? this.prefs.cup : undefined
    const request = {
      type: 'join' as const,
      mode,
      code,
      track: cup ? cup.tracks[cup.rounds.length] : track,
      profile:
        ios && mode !== 'solo' && mode !== 'cup' ? { ...driver, name: 'Racer' } : (cup?.driver ?? driver),
      level: cup?.level ?? this.prefs.level,
      cupSeed: cup?.seed,
      driverKey: this.prefs.shareTimes ? driverKey() : undefined,
    }
    if (mode === 'rematch' && this.connection.online) this.connection.send(request)
    else this.connection.join(request)
  }
  private leave() {
    this.dismiss()
    if (this.lobby?.cup) this.view.change(this.prefs.track, this.prefs.driver)
    this.connection.close()
    this.lobby = this.race = this.hud = undefined
    this.sound.stop()
    this.view.lobby()
    this.setScreen('menu')
    this.refreshMenu()
  }
  private async copy() {
    if (!this.lobby?.code) return
    const url = ios ? new URL('https://' + raceHost + '/') : new URL(location.pathname, location.origin)
    url.searchParams.set('room', this.lobby.code)
    url.searchParams.set('track', String(this.lobby.track))
    if (ios) return native(url.href)
    try {
      await navigator.clipboard.writeText(url.href)
      this.toast('Invite link copied')
    } catch {
      this.toast('Room code ' + this.lobby.code + ' · Share it with friends on this server')
    }
  }
  private receive(event: NetEvent) {
    switch (event.type) {
      case 'error':
        if (this.screen === 'results') {
          this.toast('Connection closed. Your results are saved on this device.')
          return
        }
        this.leave()
        this.toast(event.message)
        break
      case 'lobby': {
        const first = this.screen !== 'lobby'
        this.lobby = event
        if (event.cup && first) this.view.change(event.track, this.prefs.cup!.driver)
        else if (!event.cup && this.prefs.track !== event.track) this.choose(event.track)
        if (first) {
          this.setScreen('lobby')
          if (this.connection.playingLocal && !(ios && (this.prefs.solo || event.cup)))
            this.toast('Server unavailable · Playing with bots')
        }
        renderLobby(event, this.connection.id, this.sound, first, this.prefs.cup?.rounds.length ?? 0)
        break
      }
      case 'race': {
        const r = (this.race = new Playback(event, event.freeDrive ? 'local' : this.connection.id))
        if (r.slot === -1) {
          this.leave()
          this.toast('Your seat was lost. Rejoin the race.')
          return
        }
        this.view.grid(event.roster)
        this.hud = new RaceUI(r, this.input.touch, this.prefs.auto)
        this.lastResultsCheck = 0
        this.lastSend = 0
        this.holdReset = 0
        this.record = false
        show('toast', false)
        this.setScreen('race-ui')
        this.sound.start(r)
        break
      }
      case 'grid':
        if (this.race) {
          this.race.start.roster = event.roster
          this.toast('A bot has taken over for a driver')
        }
        break
      case 'state':
        this.race?.push(event)
        break
    }
  }
  private openCup(restart = false, fromGarage = false) {
    this.restartCup = restart
    if (!fromGarage) {
      this.level = this.prefs.level
      const cup = this.prefs.cup
      this.picks =
        cup && !cup.rounds.length
          ? cup.tracks.slice()
          : seriesTracks(this.prefs.track >= SERIES_SIZE ? SERIES_SIZE : 0)
    }
    cupPanel(this.prefs, this.picks, restart)
    this.panels.open('championship')
  }
  private raceCup() {
    const cup = this.prefs.cup
    if (!cup || cup.rounds.length >= SERIES_SIZE) return
    this.join('cup')
  }
  private film(short = false) {
    if (this.watching) return
    if (this.panels.current) this.dismiss()
    this.watching = true
    this.view.releasePreview()
    this.input.clear()
    this.sound.hold(true)
    const p = this.prefs
    const returning = this.screen === 'results' && short
    const finale = returning && this.race?.start.cup && p.cup?.rounds.length === SERIES_SIZE
    $('ui').inert = true
    playFlyover({
      short: short && !finale,
      startTrack: short && !finale ? (this.race?.c.index ?? p.track) : p.track >= SERIES_SIZE ? SERIES_SIZE : 0,
      quality: p.quality === 'ultra' ? 'high' : p.quality === 'low' ? 'mobile' : undefined,
      sound: p.audio,
      music: p.music,
      fx: p.fx,
      onEnd: () => {
        $('ui').inert = false
        this.watching = false
        this.input.clear()
        this.sound.hold(false)
        if (returning) confetti($('results'), Math.round(performance.now()))
      },
    })
  }
  private action(name: string) {
    const p = this.prefs
    this.sound.unlock()
    this.sound.cue(['close', 'leave'].includes(name) ? 'back' : 'tick')
    if (name === 'cup-start' || name === 'cup-garage') {
      const nickname = this.readName('cup-nickname')
      if (!nickname) return
      p.driver.name = nickname
    }
    if (name.startsWith('level-')) {
      this.level = Number(name.slice(6))
      selectDifficulty(this.level)
      return
    }
    switch (name) {
      case 'nickname':
        this.garageForCup = false
        this.panels.open('garage')
        $('player-name').focus()
        break
      case 'reset-id':
        if (confirm('Create a new browser ID? Old records will remain under the previous ID.')) {
          forgetDriver()
          this.toast('Browser ID reset')
        }
        break
      case 'times':
        this.times.open(this.race?.c.index)
        this.panels.open('times')
        break
      case 'time-race':
        this.times.select('race')
        break
      case 'time-lap':
        this.times.select('lap')
        break
      case 'time-next':
        this.times.choose(1)
        break
      case 'time-prev':
        this.times.choose(-1)
        break
      case 'film':
        this.film()
        break
      case 'championship':
        this.openCup()
        break
      case 'cup-replay':
        this.leave()
        this.openCup()
        break
      case 'cup-new':
        this.openCup(true)
        break
      case 'cup-garage':
        this.garageForCup = true
        this.panels.open('garage')
        break
      case 'practice':
        if (ios && this.screen === 'menu') this.startLesson()
        break
      case 'end-lesson':
        if (!this.practice) return
        this.prefs.practiced = true
        persist(this.prefs)
        this.practice.dispose()
        this.practice = undefined
        this.setScreen('menu')
        break
      case 'cup-start':
        p.level = this.level
        p.cup = startCup(
          p.driver,
          p.level,
          crypto.getRandomValues(new Uint32Array(1))[0],
          p.track >= SERIES_SIZE ? SERIES_SIZE : 0,
          this.picks,
        )
        persist(p)
        this.raceCup()
        break
      case 'cup-continue':
        this.raceCup()
        break
      case 'originals':
        if (p.track >= SERIES_SIZE) this.choose(0)
        break
      case 'grand-prix':
        if (p.track < SERIES_SIZE) this.choose(SERIES_SIZE)
        break
      case 'next':
        this.choose(p.track + 1)
        break
      case 'prev':
        this.choose(p.track - 1)
        break
      case 'garage':
        this.garageForCup = false
        this.panels.open('garage')
        break
      case 'friends':
      case 'help':
      case 'settings':
        this.panels.open(name)
        this.syncButtons()
        break
      case 'close':
        this.dismiss()
        break
      case 'save':
        if (!this.readName('player-name')) return
        if (!this.panels.save()) return
        persist(p)
        this.dismiss()
        this.refreshMenu()
        this.view.change(p.track, p.driver)
        this.sound.rev(p.driver.model)
        if (this.garageForCup) {
          this.garageForCup = false
          const level = this.level
          this.openCup(this.restartCup, true)
          this.level = level
          selectDifficulty(level)
        }
        break
      case 'sound':
        this.setAudio(!this.sound.enabled)
        break
      case 'prev-car':
        this.panels.cycle(-1)
        break
      case 'next-car':
        this.panels.cycle(1)
        break
      case 'full':
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (document.fullscreenEnabled)
          void document.documentElement.requestFullscreen().catch(() => this.toast('Full screen unavailable'))
        break
      case 'free-drive':
        this.view.lobby()
        this.receive({
          type: 'race',
          freeDrive: true,
          track: p.track,
          code: '',
          level: p.level,
          seed: 0,
          cup: false,
          roster: [{ ...p.driver, id: 'local', slot: 0, bot: false }],
        })
        break
      case 'race':
        this.join(p.solo ? 'solo' : 'public')
        break
      case 'again': {
        const friends = this.race?.start.code
        this.join(friends ? (this.connection.online ? 'rematch' : 'host') : p.solo ? 'solo' : 'public')
        break
      }
      case 'host':
        this.join('host')
        break
      case 'privacy':
        if (ios) native('privacy')
        break
      case 'copy':
        void this.copy()
        break
      case 'start':
        this.connection.send({ type: 'start' })
        break
      case 'leave':
        this.leave()
        break
      case 'recover':
        this.holdReset = performance.now() + 135
        break
      case 'camera':
        p.camera = ({ steady: 'closer', closer: 'wide', wide: 'chase', chase: 'steady' } as const)[p.camera]
        this.toast(cameraNames[p.camera] + ' camera')
        persist(p)
        break
      case 'pause':
        this.input.clear()
        this.input.enabled = false
        this.panels.open('pause', this.lobby?.solo || this.race?.start.freeDrive)
        if (this.lobby?.solo || this.race?.start.freeDrive) {
          this.connection.freeze(true)
          this.sound.hold(true)
        }
        this.syncButtons()
        break
    }
  }
  private shortcut(key: string) {
    if (this.watching || !this.prefs.named) return
    if (this.practice) {
      if (key === 'Escape' || key === 'Cancel') this.action('end-lesson')
      return
    }
    if (key === 'KeyM') {
      this.action('sound')
      return
    }
    if (key === 'KeyF' && document.fullscreenEnabled) {
      this.action('full')
      return
    }
    if (this.panels.current) {
      if (key === 'Cancel') this.dismiss()
      else if (this.panels.current === 'garage') {
        if (key === 'ArrowLeft') this.action('prev-car')
        if (key === 'ArrowRight') this.action('next-car')
        if (key === 'Enter') this.action('save')
      }
      return
    }
    if (this.screen === 'menu') {
      if (key === 'ArrowLeft' || key === 'KeyA') this.action('prev')
      if (key === 'ArrowRight' || key === 'KeyD') this.action('next')
      if (key === 'KeyV') this.action('free-drive')
      if (key === 'KeyP') this.action('championship')
      if (key === 'KeyT') this.action('times')
      if (key === 'KeyG') this.action('garage')
      if (key === 'KeyH') this.action('help')
      if (key === 'Enter' || key === 'Space') this.action('race')
      if (/^Digit[0-9]$/.test(key)) this.choose((Number(key.slice(-1)) || 10) - 1)
    } else if (this.screen === 'race-ui') {
      if (key === 'KeyC') this.action('camera')
      if (key === 'Escape') this.action('pause')
    } else {
      if (key === 'Escape' || key === 'Cancel') this.action('leave')
      if (key === 'Enter' && this.screen === 'lobby' && this.lobby?.host === this.connection.id)
        this.action('start')
      if (key === 'Enter' && this.screen === 'results')
        this.action(
          this.race?.start.cup
            ? this.prefs.cup?.rounds.length === SERIES_SIZE
              ? 'cup-replay'
              : 'cup-continue'
            : 'again',
        )
    }
  }
  private sendControls(now: number, controls: Controls) {
    const diff = now - this.lastSend
    if (controls.reset && !this.sent.reset) this.holdReset = now + 135
    const changed =
      controls.brake !== this.sent.brake ||
      controls.stop !== this.sent.stop ||
      controls.gas !== this.sent.gas ||
      controls.reset !== this.sent.reset ||
      controls.drift !== this.sent.drift ||
      (controls.steer === 0 && this.sent.steer !== 0) ||
      Math.abs(controls.steer - this.sent.steer) > 0.018
    if (diff >= 155 || (changed && diff > 12)) {
      this.sent = { ...controls }
      this.lastSend = now
      this.connection.send({ type: 'drive', controls })
    }
  }
  private finish(r: Playback) {
    const v = r.cars[r.slot]
    this.sound.stop()
    this.dismiss()
    const reward = v.finished ? awardXP(this.prefs, finishXP(ranking(r.cars).indexOf(r.slot) + 1)) : ''
    if (v.finished) {
      const best = this.prefs.bests[r.c.index]
      const lap = Math.min(...v.laps)
      this.record = !best || lap < best.lap || v.finished < best.race
      this.prefs.bests[r.c.index] = {
        lap: Math.min(best?.lap ?? Infinity, lap),
        race: Math.min(best?.race ?? Infinity, v.finished),
      }
      persist(this.prefs)
    }
    this.setScreen('results')
    const cup = this.prefs.cup
    if (r.start.cup && cup) {
      if (
        finishRound(
          cup,
          r.c.index,
          r.start.roster,
          r.cars.map((car) => car.finished),
        )
      )
        persist(this.prefs)
      this.lastResultsCheck = -1
      cupResults(cup, this.record, Math.min(...v.laps), reward)
    } else {
      results(r, true, this.record, reward)
      this.lastResultsCheck = performance.now()
    }
    if (v.finished && this.prefs.motion) {
      if (!r.start.cup && this.prefs.flyover) this.film(true)
      else confetti($('results'), Math.round(v.finished * 1000))
    }
  }
  private frame(now: number) {
    if (this.watching) {
      requestAnimationFrame((t) => this.frame(t))
      return
    }
    const r = this.race
    const input = this.input.poll(!!this.practice || this.prefs.auto)
    if (this.holdReset > now) input.reset = true
    const controls = this.input.enabled ? input : IDLE
    const paused = (this.lobby?.solo || r?.start.freeDrive) && this.panels.current === 'pause'
    if (this.practice) {
      this.practice.draw(now, controls)
    } else if (this.screen === 'race-ui' && r && this.hud) {
      if (!paused) {
        if (!r.start.freeDrive) this.sendControls(now, controls)
        const laps = r.cars[r.slot].laps.length
        const before = r.cars[r.slot]
        const gate = before.checkpoint,
          boost = before.boost
        r.sample(now, controls, this.connection.latency)
        if (ios && this.prefs.haptics) {
          const me = r.cars[r.slot]
          if (me.boost > 0 && !boost) native('boost')
          else if (me.checkpoint !== gate) native('checkpoint')
        }
        if (r.start.freeDrive && r.cars[r.slot].laps.length > laps) {
          this.toast(awardXP(this.prefs, lapXP))
          const best = this.prefs.freeBests
          best[r.c.index] = Math.min(best[r.c.index] ?? Infinity, r.cars[r.slot].laps.at(-1)!)
          persist(this.prefs)
        }
        this.view.draw(now, r)
        this.hud.update(this.view, this.sound, now, this.prefs.freeBests[r.c.index])
        this.sound.update(r, controls)
        if (r.cars[r.slot].finished || r.state?.done) this.finish(r)
      }
    } else if (this.screen === 'results' && r) {
      if (this.lastResultsCheck !== -1 && (now - this.lastResultsCheck >= 235 || r.state?.done)) {
        r.sample(now, IDLE, this.connection.latency)
        results(r, false, this.record)
        this.lastResultsCheck = r.state?.done ? -1 : now
      }
    } else {
      if (this.panels.current === 'garage') this.panels.studio?.draw(now, this.prefs.motion)
      this.view.draw(now)
      if (this.screen === 'menu') this.view.prepareSeries()
    }
    this.sound.musicFrame(this.race?.c.index ?? this.prefs.track, this.screen === 'race-ui')
    requestAnimationFrame((t) => this.frame(t))
  }
}

{
  const canvas = $<HTMLCanvasElement>('game')
  const graphics: WebGLContextAttributes = {
    antialias: !(ios && window.rallySafeMode),
    alpha: false,
    powerPreference: ios ? 'default' : 'high-performance',
  }
  if (ios) native('graphics')
  if (canvas.getContext('webgl2', graphics)) new Game()
  else if (ios) native('graphics-error')
  else {
    $('ui').innerHTML =
      '<div class="unsupported"><img src="/logo.svg" alt="Orbit Rally"><h2 class="title">WebGL 2 is unavailable</h2><p>Turn on hardware acceleration or open this game in another browser.</p></div>'
  }
}
