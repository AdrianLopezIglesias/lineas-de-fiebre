// The map as SVG: land under the lines, fever as filled thirds of each stop, clinics and players beside it.
import { REGIONS, TOWNS, LINKS } from './map.js';
import { reachable, current } from './game.js';
import { esc } from './views.js';

const R = 15;
const NAMES_AT = [[300, 185], [770, 150], [185, 462], [770, 425]];

const line = (cls, [a, b], style = '') =>
  `<line class="${cls}" ${style} x1="${TOWNS[a].x}" y1="${TOWNS[a].y}" x2="${TOWNS[b].x}" y2="${TOWNS[b].y}"/>`;

const LAND = LINKS.filter(([a, b]) => TOWNS[a].region === TOWNS[b].region)
  .map(l => line('land', l, `stroke="var(--r${TOWNS[l[0]].region})"`)).join('');
const RAILS = LINKS.map(l => line('rail', l)).join('');

function heat(level) {
  if (level === 3) return `<circle class="heat" r="${R - 2}"/>`;
  return Array.from({ length: level }, (_, i) => {
    const at = turn => [Math.sin(turn * 2 * Math.PI) * (R - 2), -Math.cos(turn * 2 * Math.PI) * (R - 2)].map(n => n.toFixed(1)).join(' ');
    return `<path class="heat" d="M0 0L${at(i / 3)}A${R - 2} ${R - 2} 0 0 1 ${at((i + 1) / 3)}Z"/>`;
  }).join('');
}

function stop(s, i, canGo) {
  const t = TOWNS[i], here = s.players.filter(p => p.town === i);
  const pawns = here.map((p, n) => `<g class="pawn ${p === current(s) ? 'now' : ''}" transform="translate(${(n - (here.length - 1) / 2) * 25} -31)">
    <title>${esc(p.name)}</title><rect x="-11.5" y="-11" width="23" height="22" rx="5"/><text y="5">${esc([...p.name].slice(0, 2).join(''))}</text></g>`).join('');
  const clinic = s.clinics.includes(i) ? `<path class="clinic" transform="translate(${R + 11} 0)" d="M-3-8h6v5h5v6h-5v5h-6v-5h-5v-6h5z"/>` : '';
  const label = `${t.name}, fiebre ${s.fever[i]} de 3${clinic ? ', clínica' : ''}`;
  const go = canGo ? `class="reach" role="button" tabindex="0" data-do='${JSON.stringify({ type: 'travel', town: i })}'` : '';
  return `<g transform="translate(${t.x} ${t.y})" ${go} aria-label="${canGo ? 'Viajar a ' : ''}${label}">
    <circle class="stop" r="${R}"/>${heat(s.fever[i])}${clinic}<text y="${R + 16}">${t.name}</text>${pawns}</g>`;
}

export function board(s, me) {
  const go = s.phase === 'play' && me === current(s) && s.actions ? reachable(s, me) : [];
  return `<svg viewBox="10 10 980 640" role="group" aria-label="Mapa">${LAND}${RAILS}
    ${REGIONS.map((r, i) => `<text class="region" x="${NAMES_AT[i][0]}" y="${NAMES_AT[i][1]}">${r.name}</text>`).join('')}
    ${TOWNS.map((_, i) => stop(s, i, go.includes(i))).join('')}</svg>`;
}
