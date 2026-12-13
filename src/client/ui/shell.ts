import { picture } from '../platform.ts'
import { PAINT_NAMES, PAINTS, TRACKS } from '../../shared/data.ts'
import { icon, type Icon } from './icons.ts'

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const show = (id: string, yes = true) => {
  $(id).hidden = !yes
}
export const write = (id: string, value: string) => {
  const el = $(id)
  if (el.textContent !== value) el.textContent = value
}
export function btn(action: string, glyph: Icon, title: string, extra = '') {
  return `<button class="round ${extra}" data-action="${action}" title="${title}" aria-label="${title}">${icon(glyph)}</button>`
}
export const carPic = (model: number, paint: number) => picture(`/previews/car-${model}-${paint}.webp`)
export const trackPic = (index: number) => picture(`/previews/track-${index}.webp`)
export function shell() {
  $('ui').innerHTML = `
    <section id="menu" aria-label="Race setup">
      <h1><img src="${picture('/logo.svg')}" class="brand" alt="Orbit Rally" draggable="false"></h1>
      <nav class="tools" aria-label="Game options">
        ${btn('sound', 'sound', 'Sound (M)')}
        ${btn('help', 'gamepad', 'How to play (H)')}
        ${btn('settings', 'settings', 'Settings')}
        ${btn('full', 'full', 'Full screen (F)', 'expand')}
      </nav>
      <nav class="features" aria-label="Racing hub">
        <button data-action="friends" class="pill party">${icon('friends')} Friends</button>
        <button data-action="times" class="pill podium">${icon('time')} Top times</button>
      </nav>
      <div class="identity">
        <button class="badge" data-action="nickname"><i id="driver-color"></i><span id="driver-name"></span>${icon('edit')}</button>
        <button class="badge film-button" data-action="film" aria-label="Watch flyover" title="Watch flyover">${icon('resume')} <span>Film</span></button>
      </div>
      <div id="route-preview" hidden></div>
      <div class="chooser">
        <div class="track-row">
          ${btn('prev', 'left', 'Previous track', 'track-arrow')}
          <div><h2 class="title sticker" id="track-name" aria-live="polite"></h2><span id="mobile-venue"></span></div>
          ${btn('next', 'right', 'Next track', 'track-arrow')}
        </div>
        <div id="tracks" aria-label="Select a planet">
          ${TRACKS.map(
            (
              v,
              i,
            ) => `<button class="planet" data-track="${i}" aria-label="${v.name}, ${v.type}" title="${v.name}" aria-pressed="false">
            <img draggable="false" src="${trackPic(i)}" alt=""></button>`,
          ).join('')}
        </div>
        <nav id="series" aria-label="Circuit series">
          <button data-action="originals">${icon('gamepad')} Originals</button>
          <button data-action="grand-prix">${icon('flag')} Grand Prix</button>
        </nav>
      </div>
      <button class="garage-access" data-action="garage" title="Choose your car (G)">
        <img id="menu-car" draggable="false" alt="" src="${carPic(0, 0)}">
        <span class="pill">${icon('garage')} Garage</span>
      </button>
      <div class="racing">
        <button class="free-drive pill" data-action="free-drive" title="Explore this planet (V)">${icon('wheel')} Free Drive</button>
        <button class="championship pill" data-action="championship" title="Championship (P)" aria-label="Championship">${icon('trophy')}<span class="cup-long">Championship</span><span class="cup-short">Cup</span></button>
        <button id="race" data-action="race" class="primary" title="Join a race (Enter)">
          <span>${icon('flag')}Race!</span>
        </button>
      </div>
    </section>
    <section hidden id="waiting" aria-live="polite"><div class="title sticker">Connecting<span class="dots"></span></div>${btn('leave', 'close', 'Cancel')}</section>
    <section hidden id="lobby" aria-label="Race lobby"></section>
    <section id="race-ui" hidden aria-label="Racing"></section>
    <section id="results" hidden aria-label="Race results"></section>
    <dialog id="dialog" aria-labelledby="panel-title">
      <div class="panel">
        ${btn('close', 'close', 'Close', 'dismiss')}
        <h2 id="panel-title" class="title"></h2>
        <div id="pages">
          <section hidden id="welcome" class="page">
            <form id="name-form">
              <div class="driver-decal"><img id="welcome-car" alt=""></div>
              <label for="welcome-name">Nickname</label>
              <input id="welcome-name" aria-label="Nickname" autocomplete="nickname" maxlength="14" placeholder="Your racing name" enterkeyhint="go" spellcheck="false" required>
              <p>Other drivers will see this name. You can change it in the garage.</p>
              <label class="share-choice"><input type="checkbox" id="share-welcome"> Show my times on the leaderboard</label>
              <button type="submit" class="primary action"><span>${icon('flag')} Let’s go!</span></button>
            </form>
          </section>
          <section hidden id="garage" class="page">
            <label class="name-row">
              <span>Nickname</span>
              <input id="player-name" autocomplete="nickname" maxlength="14" placeholder="Racer" aria-label="Nickname">
              ${icon('edit')}
            </label>
            <div class="showcase">
              ${btn('prev-car', 'left', 'Previous car')}
              <canvas id="preview-car" aria-label="Drag to rotate the car"></canvas>
              ${btn('next-car', 'right', 'Next car')}
            </div>
            <h3 id="model-name" class="title"></h3>
            <p id="model-kind"></p>
            <div id="garage-xp" aria-live="polite"></div>
            <div id="colors">
              ${PAINTS.map((p, i) => `<button class="paint" style="--paint:${p}" title="${PAINT_NAMES[i]}" aria-label="${PAINT_NAMES[i]}" data-paint="${i}">${icon('check')}</button>`).join('')}
            </div>
            <div id="stats"></div>
            <button class="primary action" data-action="save"><span>${icon('check')} Ready</span></button>
          </section>
          <section hidden id="championship" class="page"></section>
          <section hidden id="times" class="page"></section>
          <section hidden id="friends" class="page"></section>
          <section hidden id="help" class="page"></section>
          <section hidden id="settings" class="page"></section>
          <section hidden id="pause" class="page"></section>
        </div>
      </div>
    </dialog>
    <div id="toast" role="status" hidden></div>
  `
}
