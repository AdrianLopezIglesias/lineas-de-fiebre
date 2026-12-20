// What happens in the match, played as short films on every screen: nobody has controls until they end.
import { TOWNS } from './map.js';
import { TOOLS } from './game.js';
import { cityCard, esc } from './views.js';
import { icon } from './icons.js';

// The camera slows into its place, so the pieces start EARLY, when it already looks still.
const APPROACH = 600, TRAVEL = 800, EARLY = 120;
// What a shot lasts once the camera is there, or all of it for a card.
const REST = { setup: 1500, rise: 1400, flare: 1400, spread: 1400, boil: 1400, treat: 950, clinic: 1500, card: 1900, pandemic: 2400 };
const el = document.createElement('div');
el.className = 'phase';
el.hidden = true;
document.body.append(el);
let timers = [], finish = null;
const later = (ms, what) => timers.push(setTimeout(what, ms));

export function stopPhase() { finish?.(true); }

const cubes = (n, region) => `<span class="cubes" style="--own:var(--r${region})">${'<i></i>'.repeat(n)}</span>`;
const grabbed = town => `<div class="grab">${cityCard(town)}</div>`;

// The words and the card over the board. A city that gets infected shows its card first, as taken from the deck.
function stage({ kind, town, region, level, card, by, who }, players) {
  const i = players.findIndex(p => p.id === who), name = i < 0 ? '' : `<span class="who" style="--own:var(--p${i})">${esc(players[i].name)}</span>`;
  if (kind === 'card') return `<div class="reveal">${name}<div class="big">${TOOLS[card] ? `<div class="city event">${icon(card)}<span>${TOOLS[card].name}</span></div>` : cityCard(card)}</div></div>`;
  if (kind === 'pandemic') return `<div class="reveal alarm">${name}<div class="big"><div class="city">${icon('flare')}<span>¡PANDEMIA!</span></div></div></div>`;
  const color = kind === 'clinic' ? TOWNS[town].region : region;
  const sign = { boil: '<strong>¡EPIDEMIA!</strong>', flare: '<strong>¡PANDEMIA!</strong>', treat: name + icon('treat'), clinic: name + icon('clinic') + (by === 'card' ? '' : icon(by)) }[kind] ?? '';
  return `<div class="title" style="--own:var(--r${color})">${sign}<b>${icon(`strain${color}`)}${TOWNS[town].name}${kind === 'setup' ? cubes(level, region) : ''}</b></div>
    ${['setup', 'rise', 'flare'].includes(kind) || by === 'card' ? grabbed(town) : ''}`;
}

// Plays films one after another. done(stopped) says if they were cut.
export function playFilms(films, players, board, done) {
  const list = films.flatMap(f => (f.steps.length ? f.steps : [{ kind: 'calm' }]).map((step, i) => ({ ...step, film: i ? null : f })));
  let fever, region = -1;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.body.classList.add('cinema');
  el.hidden = false;
  finish = stopped => {
    timers.forEach(clearTimeout);
    timers = [];
    finish = null;
    el.hidden = true;
    el.innerHTML = '';
    document.body.classList.remove('cinema');
    board.endFilm();
    done(stopped);
  };

  const act = ({ kind, town, region: strain, level, from }) => {
    if (kind === 'boil') return board.burst(town);
    if (kind === 'clinic') return board.land(town, from);
    const had = fever[town][strain];
    fever[town][strain] = level;
    if (level < had) board.lift(town, strain, had, level);
    else board.drop(town, strain, had, level, kind === 'setup' ? 220 : 90);
  };
  const play = i => {
    const shot = list[i];
    if (!shot) return finish();
    if (shot.film) {
      fever = shot.film.before.map(here => [...here]);
      board.beginFilm(shot.film.before, shot.film.clinics);
    }
    const next = () => play(i + 1);
    if (shot.kind === 'calm') {
      el.innerHTML = `<div class="title calm">${icon('lull')}</div>`;
      return later(1500, next);
    }
    el.innerHTML = stage(shot, players);
    if (shot.town === undefined) return later(REST[shot.kind], next);
    const home = TOWNS[shot.town].region, far = home !== region && !['treat', 'clinic'].includes(shot.kind);
    if (far) {
      board.frameRegion(home, APPROACH);
      later(APPROACH, () => board.frameTown(shot.town, TRAVEL));
    } else board.frameTown(shot.town, TRAVEL);
    region = home;
    const arrive = TRAVEL - EARLY + (far ? APPROACH : 0);
    el.style.setProperty('--arrive', `${arrive}ms`);
    later(arrive, () => act(shot));
    later(arrive + REST[shot.kind], next);
  };
  play(0);
}
