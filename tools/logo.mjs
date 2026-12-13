import opentype from 'opentype.js'
import { writeFileSync } from 'node:fs'

const font = opentype.loadSync('node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff')
const word = (text, x, bottom, width, height) => {
  const p = font.getPath(text, 0, 0, 120, { kerning: true, letterSpacing: -0.024 })
  const box = p.getBoundingBox()
  const sx = width / (box.x2 - box.x1),
    sy = height / (box.y2 - box.y1)
  return `<path transform="translate(${x} ${bottom}) skewX(-11) scale(${sx} ${sy}) translate(${-box.x1} ${-box.y2})" d="${p.toPathData(1)}"/>`
}
const navy = '#102850'
const flag = Array.from({ length: 5 * 7 }, (_, i) => {
  const x = i % 7,
    y = Math.floor(i / 7)
  const pt = (a, b) => a * 12.4 + ' ' + (b * 11.1 + Math.sin(a * 0.78) * 8.5 - 1.05 * a)
  return `<path fill="${(x + y) % 2 ? navy : '#fbffff'}" stroke="${(x + y) % 2 ? navy : '#fbffff'}" stroke-width=".8" d="M${pt(x, y)} L${pt(x + 1, y)} L${pt(x + 1, y + 1)} L${pt(x, y + 1)}Z"/>`
}).join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 2 437 266" role="img" aria-label="Orbit Rally">
<defs>
<linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
<stop stop-color="#fffef7" offset="0"/><stop stop-color="#fffef7" offset=".62"/><stop stop-color="#dfedff" offset=".63"/><stop stop-color="#b7dcff" offset="1"/></linearGradient>
<linearGradient id="lemon" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff879" offset="0"/><stop stop-color="#ffdf18" offset=".57"/><stop stop-color="#ffbf12" offset=".58"/><stop stop-color="#ff9811" offset="1"/></linearGradient>
<g id="first">${word('ORBIT', 65, 114, 287, 88)}</g>
<g id="second">${word('RALLY', 65, 204, 315, 94)}</g>
<g id="words"><use xlink:href="#first"/><use xlink:href="#second"/></g>
<path id="star" d="M0 -18 Q2 -3 15 0 Q2 3 0 18 Q-2 3 -15 0 Q-2 -3 0 -18Z"/>
</defs>
<g transform="translate(0 19) rotate(-6 214 119)" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate(340 16) rotate(19)">
<path d="M0 0 Q21 14 43 1 T88 -13 L88 45 Q66 37 44 54 T0 55Z" fill="${navy}" stroke="${navy}" stroke-width="10"/>
${flag}
</g>
<g stroke="${navy}" stroke-width="8" fill="#f9ffff">
<path d="M85 65H16L77 82Z"/><path d="M88 90H39L85 106Z"/>
<path d="M97 126H11L101 152Z" fill="#ffdd13"/><path d="M90 160H30L82 181Z" fill="#ffb11b"/>
</g>
<g stroke="${navy}" fill="${navy}"><use transform="translate(-5 10)" xlink:href="#words" stroke-width="24"/>
<use xlink:href="#words" stroke-width="23"/></g>
<use xlink:href="#first" transform="translate(-3 6)" fill="#3593dd" stroke="#3593dd" stroke-width="5"/>
<use xlink:href="#first" fill="url(#metal)" stroke="#ffffff" stroke-width="2.9"/>
<use xlink:href="#second" stroke="${navy}" stroke-width="18" fill="${navy}"/>
<use xlink:href="#second" transform="translate(-3 7)" fill="#eb591e" stroke="#e95616" stroke-width="5"/>
<use xlink:href="#second" fill="url(#lemon)" stroke="#fff360" stroke-width="2.6"/>
<path d="M78 61 C21 72 23 111 92 87 Q133 73 156 46 Q133 86 79 102 C10 121 8 74 78 61Z" fill="#199be3" stroke="${navy}" stroke-width="5"/>
<path d="M77 65 C28 76 32 102 91 87 Q121 79 148 56 Q112 91 72 96 C27 103 15 77 77 65Z" fill="#80f8fe"/>
<circle cx="51" cy="95" r="13" fill="#ffbb00" stroke="${navy}" stroke-width="5"/>
<circle cx="48" cy="91" r="4" fill="#fff99b"/>
<use xlink:href="#star" transform="translate(200 30) scale(.88)" fill="#fff"/>
<use xlink:href="#star" transform="translate(360 132) scale(.864)" fill="#fff"/>
<use xlink:href="#star" transform="translate(397 177) scale(1.07)" fill="#ffe431" stroke="${navy}" stroke-width="4"/>
</g></svg>`
writeFileSync('public/logo.svg', svg)
writeFileSync(
  'public/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 94 94"><g transform="rotate(-26 47 47)"><circle cx="47" cy="47" r="36" fill="#122555"/><circle cx="47" cy="47" r="29" fill="#ffbc16"/><circle cx="47" cy="47" r="14" fill="#122555"/><path d="M14 34C-32 46 29 71 80 51 Q100 41 80 34" fill="none" stroke="#122555" stroke-width="15"/><path d="M14 34C-32 46 29 71 80 51 Q100 41 80 34" fill="none" stroke="#f2feff" stroke-width="6"/></g></svg>`,
)
