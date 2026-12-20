// The infection step, played as a short film: nobody has controls, the camera travels to each city and its cubes fall.
import { REGIONS, TOWNS } from './map.js';
import { icon } from './icons.js';

// The camera slows into its place, so the cubes start EARLY, when it already looks still. REST is what a shot lasts after that.
const APPROACH = 600, TRAVEL = 800, EARLY = 120, REST = 1400;
const el = document.createElement('div');
el.className = 'phase';
el.hidden = true;
document.body.append(el);
let timers = [], finish = null;
const later = (ms, what) => timers.push(setTimeout(what, ms));

export function stopPhase() { finish?.(); }

// What each shot shows: a whole region when the match starts, one city on any other night.
function shots({ before, steps }) {
  const fever = before.map(here => [...here]);
  const fall = list => list.map(({ town, region, level }) => {
    const drop = { town, region, from: fever[town][region], to: level };
    fever[town][region] = level;
    return drop;
  });
  if (steps.length && steps.every(s => s.kind === 'setup')) {
    return REGIONS.map((r, region) => ({ region, name: r.name, falls: fall(steps.filter(s => s.region === region)) })).filter(shot => shot.falls.length);
  }
  return steps.map(step => ({ region: TOWNS[step.town].region, town: step.town, strain: step.region, name: TOWNS[step.town].name, epidemic: step.kind === 'boil', pandemic: step.kind === 'flare', falls: fall([step]) }));
}

const title = ({ epidemic, pandemic, name, region, strain = region }) => `<div class="title" style="--own:var(--r${strain})">
  ${epidemic || pandemic ? `<strong>${epidemic ? '¡EPIDEMIA!' : '¡PANDEMIA!'}</strong>` : ''}<b>${icon(`strain${strain}`)}${name}</b></div>`;

export function playPhase(s, board, done) {
  stopPhase();
  const list = shots(s.night);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.body.classList.add('cinema');
  el.hidden = false;
  board.beginFilm(s.night.before);
  finish = () => {
    timers.forEach(clearTimeout);
    timers = [];
    finish = null;
    el.hidden = true;
    document.body.classList.remove('cinema');
    board.endFilm();
    done();
  };

  let region = -1;
  const play = i => {
    const shot = list[i];
    if (!shot) return finish();
    el.innerHTML = title(shot);
    let arrive = TRAVEL;
    if (shot.town === undefined) board.frameRegion(shot.region, TRAVEL);
    else if (shot.region !== region) {
      board.frameRegion(shot.region, APPROACH);
      later(APPROACH, () => board.frameTown(shot.town, TRAVEL));
      arrive += APPROACH;
    } else board.frameTown(shot.town, TRAVEL);
    region = shot.region;
    later(arrive - EARLY, () => (shot.epidemic ? board.burst(shot.town) : board.drop(shot.falls)));
    later(arrive - EARLY + REST, () => play(i + 1));
  };
  if (list.length) return play(0);
  el.innerHTML = `<div class="title calm">${icon('lull')}</div>`;
  later(1500, () => finish());
}
