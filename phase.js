// The infection phase: replays a night on the board, one city at a time. A click or Escape skips it.
import { TOWNS } from './map.js';
import { icon } from './icons.js';
import { cityCard, esc } from './views.js';

const WAIT = { rise: 1100, flare: 1500, boil: 1300, spread: 450 };
const SIGN = { rise: 'night', flare: 'flare', boil: 'panic', spread: 'night' };
const el = document.createElement('div');
el.className = 'phase';
el.hidden = true;
document.body.append(el);
let timer = null, finish = null;

export function stopPhase() { finish?.(); }
el.addEventListener('click', stopPhase);
document.addEventListener('keydown', e => { if (e.key === 'Escape') stopPhase(); });

export function playPhase(s, board) {
  stopPhase();
  const { before, steps, card, by } = s.night, fever = [...before], start = s.night.key === 'start';
  const who = s.players.find(p => p.id === by);
  const show = [];
  if (card !== undefined && who) show.push({ wait: 1200, draw: () => `<div class="drawn" style="--own:var(--p${s.players.indexOf(who)})"><i class="dot"></i><b>${esc(who.name)}</b>${cityCard(card)}</div>` });
  const hit = [];
  for (const step of steps) {
    show.push({
      wait: start ? 260 : WAIT[step.kind],
      draw: () => {
        fever[step.town] = step.level;
        hit.unshift(step);
        board.infect([...fever], step.town);
        return `<div class="hits">${hit.slice(0, 4).map((h, i) => `<div class="hit ${h.kind} ${i ? '' : 'new'}" style="--own:var(--r${TOWNS[h.town].region})">${cityCard(h.town)}<span>${icon(SIGN[h.kind])}${'<i class="cube"></i>'.repeat(h.level)}</span></div>`).join('')}</div>`;
      },
    });
  }
  if (!steps.length) show.push({ wait: 1200, draw: () => `<div class="calm">${icon('lull')}</div>` });

  board.infect([...fever]);
  el.hidden = false;
  finish = () => {
    clearTimeout(timer);
    finish = null;
    el.hidden = true;
    board.infect(null);
  };
  const next = i => {
    if (i === show.length) return finish();
    el.innerHTML = `<div class="sign">${icon('night')}<b>${start ? '' : s.night.key.slice(3)}</b></div>${show[i].draw()}`;
    timer = setTimeout(next, show[i].wait, i + 1);
  };
  next(0);
}
