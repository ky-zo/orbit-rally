import { available, garage, nextCar } from '../progression.ts'
import { ios } from '../platform.ts'
import { cleanName, mod, TRACKS, VEHICLES } from '../../shared/data.ts'
import { DIFFICULTIES, formatTime } from '../../shared/race.ts'
import type { Profile } from '../../shared/data.ts'
import { icon, type Icon } from './icons.ts'
import { $, btn, trackPic, carPic, write } from './shell.ts'
import type { Preferences } from '../profile.ts'
import { Showroom } from '../render/studio.ts'
import type { AudioBus } from '../audio.ts'

export type Panel = 'welcome' | 'championship' | 'times' | 'garage' | 'friends' | 'help' | 'settings' | 'pause'
const titles = {
  welcome: 'Pick a nickname',
  championship: 'Championship',
  times: 'Top times',
  garage: 'Garage',
  friends: 'Race with friends',
  help: 'How to play',
  settings: 'Settings',
  pause: 'Pit stop',
}
export class Panels {
  current?: Panel
  draft: Profile
  studio?: Showroom
  dialog = $<HTMLDialogElement>('dialog')
  constructor(
    private prefs: Preferences,
    private audio: AudioBus,
    public dismiss: () => void,
  ) {
    this.draft = { ...prefs.driver }
    this.dialog.addEventListener('cancel', (e) => {
      e.preventDefault()
      this.dismiss()
    })
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dismiss()
    })
  }
  close() {
    this.dialog.close()
    this.current = undefined
  }
  open(panel: Panel, local = false) {
    if (this.dialog.open) this.close()
    this.current = panel
    this.dialog.dataset.panel = panel
    write('panel-title', titles[panel])
    document.querySelectorAll<HTMLElement>('.page').forEach((el) => (el.hidden = el.id !== panel))
    const p = this.prefs
    if (panel === 'welcome') {
      $<HTMLImageElement>('welcome-car').src = carPic(p.driver.model, p.driver.paint)
      $<HTMLInputElement>('share-welcome').checked = p.shareTimes
    } else if (panel === 'garage') {
      this.draft = { ...p.driver }
      const name = $<HTMLInputElement>('player-name')
      name.value = this.draft.name
      name.onfocus = () => name.select()
      this.studio ??= new Showroom($<HTMLCanvasElement>('preview-car'))
      this.showModel()
    } else if (panel === 'friends') {
      $('friends').innerHTML = `
        <div class="selected-track"><img src="${trackPic(p.track)}" alt=""><div>
          <h3 class="title">${TRACKS[p.track].name}</h3><span>3 laps · Up to 6 players</span>
        </div></div>
        <button class="primary action" data-action="host"><span>${icon('add')} Create room</span></button>
        <p>Share the room code, then start when everyone’s in. Bots fill any empty spots.</p>
        <form id="join-form">
          <label for="room-code">Have a room code?</label>
          <div class="join-row">
            <input id="room-code" placeholder="ABCDE" autocapitalize="characters" autocomplete="off" minlength="5" maxlength="5" spellcheck="false" required>
            <button class="pill" type="submit">Join ${icon('right')}</button>
          </div>
        </form>`
    } else if (panel === 'help') {
      $('help').innerHTML = `
        <p>Race three laps around a rolling planet. First across the line wins!</p>
        ${
          ios
            ? '<p>Tap or hold the left or right half of the screen to steer. Slide across the middle to switch direction. Swipe down to brake and hold to stop. Hold the brake button to reverse. Tap the camera for a different view, or the recovery arrow to return to the road.</p>'
            : `<div class="key-list">
        ${[
          ['Steer', '← →', 'A D'],
          ['Accelerate', '↑', 'W'],
          ['Brake / reverse', '↓', 'S'],
          ['Drift', 'Space', ''],
          ['Recover', 'R', ''],
          ['Change camera', 'C', ''],
          ['Race menu', 'Esc', ''],
        ]
          .map(
            ([label, a, b]) =>
              `<div><b>${label}</b><div>${a
                .split(' ')
                .map((k) => `<kbd>${k}</kbd>`)
                .join('')}${
                b
                  ? ' or ' +
                    b
                      .split(' ')
                      .map((k) => `<kbd>${k}</kbd>`)
                      .join('')
                  : ''
              }</div></div>`,
          )
          .join('')}
        </div>`
        }
        <p class="tip">${icon('boost')}<span>${ios ? 'Touch the left side and drag left to drift. On the right, drag right. Lift your thumb' : 'Hold drift through a turn. Release'} when the meter turns blue for a speed boost.</span></p>
        <p>Free Drive lets you explore every planet. Cross the start line, then pass each checkpoint in order and finish to clock a lap. Recover returns you to the course.</p>
        ${ios ? '<button class="pill" data-action="practice">Replay driving lesson</button>' : '<p>On touchscreens, auto-accelerate starts on. Tap either side to steer. Drag toward that edge to drift.</p>'}
        <p>Finish races for 100 XP, plus up to 50 XP for a podium. Each timed Free Drive lap earns 25 XP. Unlock cars in the Garage.</p>
        <p>Gamepad controls use the left stick, triggers for gas and brake, and X to drift.</p>
        <button class="primary action" data-action="close"><span>Got it</span></button>`
    } else if (panel === 'settings') {
      const select = (
        key: string,
        label: string,
        options: string[][],
        value: string,
      ) => `<label class="option"><span>${label}</span><select data-pref="${key}">
          ${options.map(([k, v]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`
      const toggle = (key: string, label: string, value: boolean) =>
        `<label class="option"><span>${label}</span><input type="checkbox" data-pref="${key}" role="switch" ${value ? 'checked' : ''}></label>`
      const range = (key: string, label: string, value: number) =>
        `<label class="option"><span>${label}</span><input aria-label="${label}" type="range" min="0" max="100" data-pref="${key}" value="${Math.round(value * 100)}"></label>`
      const best = p.bests[p.track]
      $('settings').innerHTML = `
        <div class="option-set">
          ${select(
            'solo',
            'Opponents',
            [
              ['online', 'Multiplayer'],
              ['solo', 'Bots only'],
            ],
            p.solo ? 'solo' : 'online',
          )}
          ${select(
            'level',
            'Bot difficulty',
            DIFFICULTIES.map((l, i) => [String(i), l]),
            String(p.level),
          )}
          ${select(
            'camera',
            'Camera',
            [
              ['steady', 'Steady'],
              ['closer', 'Close'],
              ['wide', 'Full planet'],
              ['chase', 'Chase'],
            ],
            p.camera,
          )}
          ${select(
            'quality',
            'Graphics',
            [
              ['auto', 'Auto'],
              ['low', 'Performance'],
              ['ultra', 'Ultra · 4K'],
            ],
            p.quality,
          )}
          ${toggle('auto', 'Auto-accelerate', p.auto)}
          ${toggle('motion', 'Extra motion', p.motion)}
          ${toggle('flyover', 'Finish flyover', p.flyover)}
          ${ios ? toggle('haptics', 'Haptic feedback', p.haptics) : toggle('shareTimes', 'Share race times', p.shareTimes)}
          ${toggle('audio', 'Sound', p.audio)}
          ${range('engine', 'My engine', p.engine)}
          ${range('fx', 'Effects', p.fx)}
          ${range('music', 'Music', p.music)}
        </div>
        ${
          ios
            ? '<p>Your nickname and personal bests stay on this iPhone. Online players see a race number.</p><button class="text-button" data-action="privacy">Privacy policy</button>'
            : `<details class="privacy"><summary>Browser ID &amp; rankings</summary>
        <p>With sharing on, your nickname, car and best times appear on this server. A random ID recognizes this browser on this site. Resetting it leaves past records in place.</p>
        <button class="text-button" data-action="reset-id">Reset browser ID</button></details>`
        }
        ${best ? `<div class="best"><span>${TRACKS[p.track].name}</span> Best lap ${formatTime(best.lap)} · Race ${formatTime(best.race)}</div>` : ''}
        <div class="pair">${btn('full', 'full', 'Full screen (F)')}<button class="primary action" data-action="close"><span>Done</span></button></div>`
    } else if (panel === 'pause') {
      write('panel-title', local ? 'Paused' : 'Race menu')
      $('pause').innerHTML = `
        <p>${local ? 'Your race is paused.' : 'The multiplayer race continues while this menu is open.'}</p>
        <button class="primary action" data-action="close"><span>${icon('resume')} Resume</span></button>
        <div class="pair">
          <button class="pill" data-action="sound">${icon(this.audio.enabled ? 'sound' : 'mute')} Sound</button>
          <button class="pill" data-action="camera">${icon('camera')} View</button>
        </div>
        <label class="option engine-level"><span>My engine</span>
          <input type="range" aria-label="My engine" min="0" max="100" data-pref="engine" value="${Math.round(p.engine * 100)}">
        </label>
        <button class="text-button" data-action="leave">${icon('home')} Leave race</button>`
    }
    this.dialog.showModal()
    this.dialog.scrollTop = 0
    this.dialog.querySelector('.panel')!.scrollTop = 0
    if (panel === 'welcome') $('welcome-name').focus()
    if (panel === 'friends' && matchMedia('(pointer:fine)').matches) $('room-code').focus()
  }
  save() {
    if (!available(this.prefs, this.draft.model)) return false
    this.draft.name = cleanName($<HTMLInputElement>('player-name').value)
    this.prefs.driver = { ...this.draft }
    return true
  }
  cycle(direction: number) {
    const index = garage.findIndex((t) => t.model === this.draft.model)
    this.draft.model = garage[mod(index + direction, garage.length)].model
    this.showModel()
    this.audio.rev(this.draft.model)
  }
  showModel(spin = true) {
    const { model, paint } = this.draft
    const car = VEHICLES[model]
    this.studio!.show(model, paint, spin)
    write('model-name', car.name)
    write('model-kind', car.kind)
    const unlocked = available(this.prefs, model)
    const goal = unlocked ? nextCar(this.prefs) : garage.find((t) => t.model === model)
    const xp = this.prefs.xp
    const button = document.querySelector<HTMLButtonElement>('#garage [data-action="save"]')!
    button.disabled = !unlocked
    button.innerHTML = unlocked
      ? `<span>${icon('check')} Ready</span>`
      : `<span>${icon('lock')} ${goal!.xp - xp} XP to go</span>`
    const progress = $('garage-xp')
    progress.innerHTML = goal
      ? `<span>${unlocked ? 'Next' : 'Unlock'} · ${VEHICLES[goal.model].name}</span>
    <b>${xp} / ${goal.xp} XP</b><progress aria-label="Car unlock progress" value="${xp}" max="${goal.xp}"></progress>`
      : `<span>All cars unlocked</span><b>${xp} XP</b>`

    for (const el of document.querySelectorAll<HTMLButtonElement>('.paint')) {
      el.setAttribute('aria-pressed', String(Number(el.dataset.paint) === paint))
    }
    const stats: [Icon, string, number][] = [
      ['flag', 'Top speed', (car.top - 21) / 14],
      ['boost', 'Acceleration', (car.accel - 9) / 10.5],
      ['wheel', 'Handling', ((car.turn - 0.947) / 2) * car.grip],
    ]
    $('stats').innerHTML = stats
      .map(
        ([ico, label, n]) => `<div>
      <span>${icon(ico)} ${label}</span>
      <meter aria-label="${label}" value="${n}" min="0" max="1"></meter></div>`,
      )
      .join('')
  }
}
