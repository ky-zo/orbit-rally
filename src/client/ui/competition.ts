import { ios } from '../platform.ts'
import { DIFFICULTIES, formatTime } from '../../shared/race.ts'
import { SERIES_SIZE, TRACKS, VEHICLES, mod } from '../../shared/data.ts'
import type { TimeBoard } from '../../shared/records.ts'
import type { Preferences } from '../profile.ts'
import { standings, POINTS, type Cup } from '../championship.ts'
import { driverKey } from '../identity.ts'
import { safe } from './race-ui.ts'
import { icon } from './icons.ts'
import { $, carPic, trackPic, btn, write } from './shell.ts'

const descriptions = [
  'Learn the lines against relaxed opponents.',
  'A quicker pack that brakes for tight corners.',
  'Fast rivals that chase the apex and use drift boosts.',
  'Expert rivals attack every corner. Make each drift count.',
]
function route(round: number, tracks: number[]) {
  return `<div class="cup-route">${tracks
    .map(
      (t, i) => `<div class="${i < round ? 'cleared' : i === round ? 'current' : ''}" title="${TRACKS[t].name}">
  <img src="${trackPic(t)}" alt="${TRACKS[t].name}"><span>${i < round ? icon('check') : i + 1}</span></div>`,
    )
    .join('')}</div>`
}
function standingsList(cup: Cup) {
  return `<div class="cup-board">
  <div class="cup-head"><span>Driver</span><span>Time</span><span>Pts</span><span>Total</span></div>
  ${standings(cup)
    .map(
      ({ profile: p, slot, points, last }, i) => `<div class="seat ${slot === 0 ? 'me' : ''}">
  <span class="seat-no">${i + 1}</span><img class="driver-pic" alt="" src="${carPic(p.model, p.paint)}">
  <strong>${safe(p.name)}</strong>
  <span class="finish-time">${last ? formatTime(cup.rounds.at(-1)![slot]) : 'DNF'}</span><small>${last ? '+' + last : '0'}</small><b>${points}</b></div>`,
    )
    .join('')}</div>`
}

function entryOptions(level: number) {
  return DIFFICULTIES.map(
    (label, i) => `<button type="button" aria-pressed="${level === i}" data-action="level-${i}">
  <span>${'<i></i>'.repeat(i + 1)}</span>${label}</button>`,
  ).join('')
}
export function selectDifficulty(level: number) {
  for (const [i, el] of document.querySelectorAll('#cup-level button').entries())
    el.setAttribute('aria-pressed', String(i === level))
  write('level-tip', descriptions[level])
}
export function cupPanel(p: Preferences, tracks: number[], restart = false) {
  const cup = p.cup
  const first = p.track >= SERIES_SIZE ? SERIES_SIZE : 0
  const series = first ? 'Grand Prix' : 'Originals'
  const target = $('championship')
  const rounds = cup?.rounds.length ?? 0
  if (cup && !restart && rounds > 0 && rounds < SERIES_SIZE) {
    target.innerHTML = `<div class="cup-meta">${icon('trophy')} ${DIFFICULTIES[cup.level]} · Round ${rounds + 1} of ${SERIES_SIZE}</div>
      ${route(rounds, cup.tracks)}<h3 class="title">Up next · ${TRACKS[cup.tracks[rounds]].name}</h3>
      ${standingsList(cup)}
      <button class="primary action" data-action="cup-continue"><span>${icon('flag')} Continue</span></button>
      <button data-action="cup-new" class="text-button">Start a new championship</button>`
    return
  }
  target.innerHTML = `
    <div class="cup-meta">${icon('trophy')} ${series} · 5 rounds · 3 laps each</div>
    <div class="cup-picks">${tracks
      .map(
        (track, i) => `<label>Round ${i + 1}
      <select>${TRACKS.map((t, j) => `<option value="${j}" ${j === track ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label>`,
      )
      .join('')}</div>
    <div class="cup-driver">
      <img src="${carPic(p.driver.model, p.driver.paint)}" alt="${VEHICLES[p.driver.model].name}">
      <label for="cup-nickname">Nickname<input id="cup-nickname" maxlength="14" autocomplete="nickname" placeholder="Racer"></label>
      <button data-action="cup-garage" class="round" aria-label="Change car" title="Change car">${icon('garage')}</button>
    </div>
    <div class="level-choice"><b>Difficulty</b>
      <div id="cup-level" class="tabs">${entryOptions(p.level)}</div>
      <p id="level-tip">${descriptions[p.level]}</p>
    </div>
    <div class="score-rule">${POINTS.join(' / ')} points by place. Most points wins.</div>
    ${restart ? '<p class="warning">Starting a new cup replaces your saved standings.</p>' : ''}
    <button class="primary action" data-action="cup-start"><span>${icon('flag')} ${restart ? 'Replace cup' : 'Start cup'}</span></button>
    ${restart ? '<button class="text-button" data-action="championship">Back to standings</button>' : ''}`
  target.querySelectorAll<HTMLSelectElement>('.cup-picks select').forEach((el, i) => {
    el.onchange = () => {
      tracks[i] = Number(el.value)
    }
  })
  const input = $<HTMLInputElement>('cup-nickname')
  input.value = p.driver.name
  input.onfocus = () => input.select()
}

export function cupResults(cup: Cup, record: boolean, lap: number, reward = '') {
  const count = cup.rounds.length,
    finished = count === SERIES_SIZE
  const table = standings(cup)
  const winner = table[0]
  const myself = table.find((d) => !d.slot)!
  const time = cup.rounds[count - 1][0]
  const nth = (place: number) => place + (['th', 'st', 'nd', 'rd'][place] || 'th')
  const won = winner.slot === 0
  const label = finished
    ? won
      ? 'Cup champion!'
      : nth(table.indexOf(myself) + 1) + ' overall'
    : time
      ? nth(myself.lastPosition) + ' place'
      : 'Time’s up'
  $('results').innerHTML = `<div class="curtain"></div>
    <div class="overlay-panel cup-overlay"><div class="panel finish-panel cup-summary">
    <div class="cup-meta">${icon('trophy')} ${DIFFICULTIES[cup.level]} · ${finished ? 'Final standings' : 'Round ' + count + ' of ' + SERIES_SIZE}</div>
    <h2 class="title">${label}</h2>
    ${finished ? `<div class="champ"><img src="${carPic(winner.profile.model, winner.profile.paint)}" alt="">${icon('trophy')} ${safe(winner.profile.name)} · ${winner.points} pts</div>` : ''}
    <div class="round-clock">
    <b>${TRACKS[cup.tracks[count - 1]].name}${record ? ' · PB' : ''}</b>
    <span>Race ${time ? formatTime(time) : 'DNF'} · Lap ${formatTime(lap)}</span>
    ${reward ? `<span class="xp-earned">${safe(reward)}</span>` : ''}</div>
    <strong>Championship standings · ${count}/${SERIES_SIZE}</strong>
    ${standingsList(cup)}
    <div class="postlinks"><button data-action="times">${icon('time')} Top times</button><button data-action="film">${icon('resume')} Watch film</button></div>
    ${finished ? '' : `<p>Up next · ${TRACKS[cup.tracks[count]].name}</p>`}
    <div class="pair"><button class="pill" data-action="leave">${icon('home')} ${finished ? 'Tracks' : 'Save & exit'}</button>
      <button class="primary action" data-action="${finished ? 'cup-replay' : 'cup-continue'}"><span>${finished ? 'New cup' : 'Next race'} ${icon('right')}</span></button>
    </div></div></div>`
}

export class TopTimes {
  private track = 0
  private tab: 'lap' | 'race' = 'lap'
  private request?: AbortController
  private board?: TimeBoard
  constructor(private prefs: Preferences) {}
  open(track = this.prefs.track) {
    this.track = track
    this.tab = 'lap'
    this.choose(0)
  }
  close() {
    this.request?.abort()
  }
  choose(direction: number) {
    this.track = mod(this.track + direction, TRACKS.length)
    this.board = undefined
    this.close()
    const controller = (this.request = new AbortController())
    $('times').innerHTML = `
      <div class="time-track">${btn('time-prev', 'left', 'Previous planet')}<img src="${trackPic(this.track)}" alt="">
      <h3 class="title">${TRACKS[this.track].name}</h3>${btn('time-next', 'right', 'Next planet')}</div>
      <div class="tabs">
        <button data-action="time-lap">Best lap</button><button data-action="time-race">3 laps</button>
      </div>
      <div id="time-list" aria-live="polite"></div>
      <div id="own-best"></div>
      <p class="time-policy">${this.prefs.shareTimes ? 'Top 20 on this server · One place per browser' : 'Sharing off · Your new times stay on this device'}</p>`
    if (ios) {
      const best = this.prefs.bests[this.track]
      $('times').innerHTML =
        $('times').querySelector('.time-track')!.outerHTML +
        [
          ['Fastest lap', best?.lap],
          ['Three laps', best?.race],
          ['Free Drive', this.prefs.freeBests[this.track]],
        ]
          .map(
            ([label, time]) =>
              `<div class="best"><span>${label}</span> ${formatTime(Number(time) || -1)}</div>`,
          )
          .join('') +
        '<p class="time-policy">Personal bests on this iPhone</p>'
      return
    }
    this.render()
    const load = async () => {
      const timer = window.setTimeout(() => controller.abort(), 5000)
      try {
        const response = await fetch('/api/times?track=' + this.track, {
          headers: this.prefs.shareTimes ? { 'X-Driver-Key': driverKey() } : {},
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) throw Error()
        const board = (await response.json()) as TimeBoard
        if (!Array.isArray(board.lap) || !Array.isArray(board.race)) throw Error()
        if (controller === this.request) {
          this.board = board
          this.render()
        }
      } catch {
        if (controller === this.request)
          write('time-list', 'Leaderboard unavailable. Reopen Top times to retry.')
      } finally {
        window.clearTimeout(timer)
      }
    }
    void load()
  }
  select(tab: 'lap' | 'race') {
    this.tab = tab
    this.render()
  }
  private render() {
    for (const button of document.querySelectorAll<HTMLButtonElement>('#times .tabs button')) {
      button.setAttribute('aria-pressed', String(button.dataset.action === 'time-' + this.tab))
    }
    const data = this.board?.[this.tab]
    const top = $('time-list')
    top.scrollTop = 0
    const best = this.prefs.bests[this.track]?.[this.tab]
    const mine = data?.find((d) => d.mine)
    $('own-best').innerHTML =
      `<b>${icon('time')} ${mine ? 'Rank ' + mine.rank + ' · ' : ''}My best</b><strong>${formatTime(mine?.[this.tab] ?? best ?? -1)}</strong>`
    if (!data) {
      write('time-list', 'Loading times…')
      return
    }
    if (!data.length) {
      top.innerHTML = `<div class="no-times">${icon('flag')}<h3 class="title">First on the grid?</h3><p>Finish a race on this planet to set the first time.</p></div>`
      return
    }
    top.innerHTML = data
      .map(
        (d) => `<div class="seat ${d.mine ? 'me' : ''}" data-rank="${d.rank}">
      <span class="seat-no">${d.rank}</span><img class="driver-pic" alt="" src="${carPic(d.model, d.paint)}">
      <div><strong>${safe(d.name)}</strong><small>${VEHICLES[d.model].name} · ${DIFFICULTIES[d.botLevel]}</small></div>
      <b>${formatTime(d[this.tab])}</b>
    </div>`,
      )
      .join('')
  }
}
