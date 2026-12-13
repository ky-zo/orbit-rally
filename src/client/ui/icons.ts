const symbols = {
  lock: '<rect x="4" y="10" width="16" height="12" rx="3" fill="currentColor" stroke="none"/><path stroke-width="3" d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  sound:
    '<path fill="currentColor" stroke="none" d="M3 8h4l5.4-4.1c1-.8 2.1-.3 2.1 1.1v14c0 1.4-1.1 1.9-2.1 1.1L7 16H3c-1 0-1.5-.7-1.5-1.5v-5C1.5 8.6 2 8 3 8Z"/><path d="M17.5 8.8a4.6 4.6 0 0 1 0 6.4m2.7-9.6a9.5 9.5 0 0 1 0 12.8"/>',
  mute: '<path fill="currentColor" stroke="none" d="M3 8h4l5.4-4.1c1-.8 2.1-.3 2.1 1.1v14c0 1.4-1.1 1.9-2.1 1.1L7 16H3c-1 0-1.5-.7-1.5-1.5v-5C1.5 8.6 2 8 3 8Z"/><path d="m17.3 9.3 5.3 5.4m0-5.4-5.3 5.4"/>',
  gamepad:
    '<path stroke-width="1.6" fill="currentColor" d="M7 5h10c3.3 0 4.1 2.4 5.2 8.4 1.6 8-2.4 7.1-4.2 5.7l-2.9-3H8.9L6 19.1C4.2 20.5.2 21.4 1.8 13.4 2.9 7.4 3.7 5 7 5Z"/><path stroke="#fcffff" stroke-width="2" d="M5 11h5M7.5 8.5v5M15 12.2h.35m2.3-2.8H18"/>',
  settings:
    '<path fill="currentColor" stroke-width="1.1" fill-rule="evenodd" d="m10 1.2-.7 2.5-2 .9-2.4-1.2L2 6.9l1.5 2.2-.5 1.8-2.2 1.3.9 4.3 2.5.2 1.3 1.8-.6 2.2 4.1 1.9 1.7-2 2.2.1 1.7 1.9 4.1-2-.6-2.5 1.3-1.6 2.9-.2.8-4.3-2.4-1.1-.5-2.1 1.5-2.1-2.9-3.3-2.4 1.2-2-.9-.8-2.5Zm2 6.3a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8"/>',
  full: '<path stroke-width="3.2" d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  shrink: '<path stroke-width="3.2" d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  garage:
    '<path fill="currentColor" stroke-width="1.5" fill-rule="evenodd" d="M21.5 6a6.5 6.5 0 0 1-8.6 7.6l-7.8 8a2.4 2.4 0 0 1-3.3-3.4l7.9-7.9A6.5 6.5 0 0 1 18 2.1l-4.2 4.1 1.1 3 2.8 1.1ZM4 18.4a1 1 0 1 0 .01 2.01A1 1 0 0 0 4 18.4"/>',
  friends:
    '<g fill="currentColor" stroke="none"><circle cx="9" cy="7.5" r="4.5"/><path d="M.8 19C1 15.5 4 13.6 9 13.6s8 1.9 8.3 5.4c.2 2-1 2.7-8.3 2.7-7.4 0-8.4-.7-8.2-2.7Zm14.5-7.1A6 6 0 0 0 16 4c6.4-1.4 7.9 8.2 1 8.2Zm3.6 8.6c.8-5-3.6-7-3.6-7s7.8-1 8.3 5.1c.1 1.3-.9 1.9-4.7 1.9Z"/></g>',
  left: '<path stroke-width="4.8" d="m14.8 5-7 7 7 7"/>',
  right: '<path stroke-width="4.8" d="m9.2 5 7 7-7 7"/>',
  back: '<path stroke-width="3.4" d="M21 12H3m7-7-7 7 7 7"/>',
  close: '<path stroke-width="4.3" d="m5 5 14 14M5 19 19 5"/>',
  check: '<path stroke-width="4" d="m4 12 5 5L20 6"/>',
  add: '<path stroke-width="3.4" d="M12 4v16M4 12h16"/>',
  pause: '<path stroke-width="5" d="M7 5v14M17 5v14"/>',
  resume: '<path fill="currentColor" d="M6 4v16l14-8Z"/>',
  home: '<path fill="currentColor" stroke-width="1.8" d="m2 11 10-9 10 9h-2v10h-6v-7h-4v7H4V11Z"/>',
  camera:
    '<path fill-rule="evenodd" fill="currentColor" stroke-width="1.2" d="M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2Zm8 2a5 5 0 1 0 0 10 5 5 0 1 0 0-10"/>',
  reset: '<path stroke-width="3" d="M5 8A8 8 0 1 1 4 15M4 3v6h6"/>',
  copy: '<rect x="8.2" y="8.2" width="12.9" height="13.6" rx="2.7"/><path d="M4.5 15.7H4c-1.4 0-2-1-2-2V4.4C2 3 3 2 4.4 2h9.2a2 2 0 0 1 2 2v.6"/>',
  edit: '<path fill="currentColor" stroke-width="1.7" d="M3 16 15 4l5 5L8 21l-6 1Z"/><path d="m18 2 4 4"/>',
  time: '<circle cx="12" cy="13" r="8.6"/><path d="M10 1.5h4M19 6l1.6-1.6M12 8v5l3.2 2"/>',
  trophy:
    '<path fill="currentColor" stroke-width="1.5" d="M6 3h12v5q0 7-6 7T6 8ZM10 15h4v4h-4zm-3 5h10v1H7Z"/><path d="M6 5H2q0 7 5 7M18 5h4q0 7-5 7"/>',
  flag: '<path d="M3 22V3m0 .7c6.1-5.1 10.2 4.5 18-.4v12.2C13.6 20 9 10.6 3 15.7Z" fill="#fffdf5" stroke-width="2"/><path fill="currentColor" stroke="none" d="M3 3.6q2.5-2 4.5-1V7q-2.2-1-4.5.8Zm4.5 3.5L12 8.6v4l-4.5-1.5ZM12 4.5q2.4.9 4.5.9v4q-2.3 0-4.5-.8Zm4.5 4.9q2.5-.1 4.5-1.8v4.1q-2 1.7-4.5 1.8ZM3 11.9q2.5-1.6 4.5-.8v4q-2.4-.9-4.5.7Zm9 .7q2.2.8 4.5.9v4q-2.2 0-4.5-.9Z"/>',
  boost: '<path fill="currentColor" d="m14 1-11 13h7l-1 9 12-14h-8Z"/>',
  wheel: '<circle cx="12" cy="12" r="9.5"/><path stroke-width="3.6" d="M3 10h18M12 11v9"/>',
  brake:
    '<path stroke-width="2.5" d="M3.5 5q-5 7 0 14M20.5 5q5 7 0 14M12 9v3m0 3v.1"/><circle cx="12" cy="12" r="7"/>',
}
export type Icon = keyof typeof symbols
export function icon(name: Icon) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.35">${symbols[name]}</svg>`
}
