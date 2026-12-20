// The rules. apply() takes a state and an action and returns the next state, or throws a RuleError to show.
import { REGIONS, TOWNS, NEAR } from './map.js';

export const MAX_PLAYERS = 6;
export const MAX_PANIC = 8;
export const MAX_CLINICS = 6;
export const RATES = [2, 2, 3, 3, 4, 4];

export const LEVELS = {
  calm: { name: 'Calm', days: 40, flares: 3 },
  tense: { name: 'Tense', days: 36, flares: 4 },
  dire: { name: 'Dire', days: 32, flares: 5 },
};

export const ROLES = {
  conductor: { name: 'Conductor', text: 'Rides up to two stops for one action.' },
  nurse: { name: 'Field Nurse', text: 'Treating lowers fever by two.' },
  distiller: { name: 'Distiller', text: 'Makes a vaccine with 4 samples.' },
  postmaster: { name: 'Postmaster', text: 'Trades samples with anyone, at any distance.' },
  mason: { name: 'Mason', text: 'Builds a clinic for one action.' },
  warden: { name: 'Warden', text: 'Fever cannot rise at night in their town or next to it.' },
  botanist: { name: 'Botanist', text: 'Takes up to two samples each turn.' },
  nightowl: { name: 'Night Owl', text: 'Has five actions each turn.' },
};

export const TOOLS = {
  express: { name: 'Express ticket', text: 'Move any player to any town.' },
  lull: { name: 'Lullaby broadcast', text: 'Nothing rises tonight.' },
  relief: { name: 'Relief train', text: 'Lower fever by one in a whole region.' },
  shift: { name: 'Strong coffee', text: 'Two more actions this turn.' },
  tent: { name: 'Canvas clinic', text: 'Open a clinic where you are.' },
};

export class RuleError extends Error {}
const need = (ok, message) => { if (!ok) throw new RuleError(message); };
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const shuffle = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const say = (s, text) => { s.log = [text, ...s.log].slice(0, 12); };

export const samplesNeeded = p => (p.role === 'distiller' ? 4 : 5);
export const isSafe = (s, region) => s.vaccines[region] && TOWNS.every((t, i) => t.region !== region || !s.fever[i]);
export const current = s => s.players[s.turn];
const actionsFor = p => (p.role === 'nightowl' ? 5 : 4);

// Towns one travel action away, for this player.
export function reachable(s, p) {
  const stops = new Set(NEAR[p.town]);
  if (p.role === 'conductor') NEAR[p.town].forEach(t => NEAR[t].forEach(u => stops.add(u)));
  if (s.clinics.includes(p.town)) s.clinics.forEach(t => stops.add(t));
  stops.delete(p.town);
  return [...stops];
}

export const newGame = () => ({ phase: 'lobby', level: 'calm', roleMode: 'random', players: [], log: [] });

function begin(s, rng) {
  const taken = s.roleMode === 'pick' ? s.players.map(p => p.wants).filter(Boolean) : [];
  const free = shuffle(Object.keys(ROLES).filter(r => !taken.includes(r)), rng);
  const { days, flares } = LEVELS[s.level];
  const span = Math.floor(days / (flares + 1));
  Object.assign(s, {
    phase: 'play', turn: 0, day: 1, days, panic: 0, flaresSeen: 0, lull: false, samplesTaken: 0, log: [],
    fever: TOWNS.map(() => 0), clinics: [0], vaccines: REGIONS.map(() => false),
    flareDays: Array.from({ length: flares }, (_, i) => span * i + 3 + Math.floor(rng() * span)),
    deck: shuffle(TOWNS.map((_, i) => i), rng), discard: [],
  });
  REGIONS.forEach((_, region) => {
    const towns = shuffle(TOWNS.map((_, i) => i).filter(i => i && TOWNS[i].region === region), rng);
    [3, 2, 1].forEach((level, i) => { s.fever[towns[i]] = level; });
  });
  for (const p of s.players) {
    p.role = (s.roleMode === 'pick' && p.wants) || free.pop();
    p.town = 0;
    p.samples = REGIONS.map(() => 0);
    p.tools = [pick(Object.keys(TOOLS), rng)];
  }
  s.actions = actionsFor(s.players[0]);
  say(s, 'The first trains leave Crosswell.');
}

// Raises fever in a town. Above 3 it boils over into its neighbours, each town once per chain.
function rise(s, town, boiled = new Set()) {
  if (boiled.has(town) || isSafe(s, TOWNS[town].region)) return;
  if (s.fever[town] < 3) { s.fever[town]++; return; }
  boiled.add(town);
  s.panic++;
  say(s, `${TOWNS[town].name} boiled over. Panic is ${s.panic}.`);
  NEAR[town].forEach(t => rise(s, t, boiled));
}

function night(s, rng) {
  const quiet = new Set();
  s.players.filter(p => p.role === 'warden').forEach(p => [p.town, ...NEAR[p.town]].forEach(t => quiet.add(t)));
  if (s.lull) { say(s, 'A calm night. Nothing rose.'); s.lull = false; return; }
  if (s.flareDays.includes(s.day)) {
    s.flaresSeen++;
    const open = TOWNS.map((_, i) => i).filter(i => !quiet.has(i) && !isSafe(s, TOWNS[i].region));
    const town = pick(open, rng);
    if (town !== undefined) {
      say(s, `Flare in ${TOWNS[town].name}. Nights get worse.`);
      if (s.fever[town] === 3) rise(s, town); else s.fever[town] = 3;
    }
  }
  const risen = [];
  for (let n = RATES[Math.min(s.flaresSeen, RATES.length - 1)]; n > 0; n--) {
    if (!s.deck.length) { s.deck = shuffle(s.discard, rng); s.discard = []; }
    const town = s.deck.pop();
    s.discard.push(town);
    if (quiet.has(town) || isSafe(s, TOWNS[town].region)) continue;
    risen.push(TOWNS[town].name);
    rise(s, town);
  }
  say(s, risen.length ? `Night ${s.day}: fever rose in ${risen.join(', ')}.` : `Night ${s.day}: fever rose nowhere.`);
}

const end = (s, won, text) => { s.phase = 'over'; s.won = won; say(s, text); };

const LOBBY = {
  join(s, _, a) {
    const name = String(a.name || '').trim().slice(0, 16);
    need(name, 'Write your name first.');
    need(s.players.length < MAX_PLAYERS, 'This game is full.');
    need(!s.players.some(p => p.name.toLowerCase() === name.toLowerCase()), 'That name is taken.');
    s.players.push({ id: a.id, name, wants: '' });
  },
  want(s, p, a) {
    need(s.roleMode === 'pick', 'Roles are random in this game.');
    need(!a.role || ROLES[a.role], 'That role does not exist.');
    need(!a.role || !s.players.some(o => o !== p && o.wants === a.role), 'Someone already has that role.');
    p.wants = a.role;
  },
  setup(s, p, a) {
    need(p === s.players[0], 'Only the host changes the setup.');
    if (LEVELS[a.level]) s.level = a.level;
    if (['random', 'pick'].includes(a.roleMode)) s.roleMode = a.roleMode;
  },
  remove(s, p, a) {
    need(p === s.players[0] && a.id !== p.id, 'Only the host removes players.');
    s.players = s.players.filter(o => o.id !== a.id);
  },
  start(s, p, _, rng) {
    need(p === s.players[0], 'Only the host starts the game.');
    begin(s, rng);
  },
};

const spend = (s, n) => { need(s.actions >= n, n > 1 ? `You need ${n} actions.` : 'No actions left.'); s.actions -= n; };

const PLAY = {
  travel(s, p, a) {
    need(reachable(s, p).includes(a.town), 'No train goes there from here.');
    spend(s, 1);
    p.town = a.town;
  },
  treat(s, p) {
    const { name, region } = TOWNS[p.town];
    need(s.fever[p.town], 'There is no fever here.');
    spend(s, 1);
    s.fever[p.town] = s.vaccines[region] ? 0 : Math.max(0, s.fever[p.town] - (p.role === 'nurse' ? 2 : 1));
    say(s, `${p.name} treated ${name}.`);
    if (isSafe(s, region)) say(s, `${REGIONS[region].name} is safe for good.`);
  },
  sample(s, p) {
    const { region } = TOWNS[p.town];
    need(s.fever[p.town], 'There is no fever here to sample.');
    need(!s.vaccines[region], 'This strain already has a vaccine.');
    need(s.samplesTaken < (p.role === 'botanist' ? 2 : 1), 'No more samples this turn.');
    spend(s, 1);
    s.samplesTaken++;
    p.samples[region]++;
    say(s, `${p.name} took a ${REGIONS[region].strain} sample.`);
  },
  build(s, p) {
    need(!s.clinics.includes(p.town), 'There is a clinic here already.');
    need(s.clinics.length < MAX_CLINICS, 'All clinics are built.');
    spend(s, p.role === 'mason' ? 1 : 2);
    s.clinics.push(p.town);
    say(s, `${p.name} built a clinic in ${TOWNS[p.town].name}.`);
  },
  trade(s, p, a) {
    const from = s.players.find(o => o.id === a.from), to = s.players.find(o => o.id === a.to);
    need(from && to && from !== to && (from === p || to === p), 'Choose a trade.');
    const other = from === p ? to : from;
    need(other.town === p.town || [p.role, other.role].includes('postmaster'), 'You must be in the same town.');
    need(from.samples[a.region] > 0, 'That sample is not there to give.');
    spend(s, 1);
    from.samples[a.region]--;
    to.samples[a.region]++;
    say(s, `${from.name} gave ${to.name} a ${REGIONS[a.region].strain} sample.`);
  },
  vaccine(s, p, a, rng) {
    const cost = samplesNeeded(p);
    need(REGIONS[a.region] && !s.vaccines[a.region], 'That vaccine is made already.');
    need(s.clinics.includes(p.town), 'You must be in a clinic.');
    need(p.samples[a.region] >= cost, `You need ${cost} ${REGIONS[a.region].strain} samples.`);
    spend(s, 1);
    p.samples[a.region] -= cost;
    s.vaccines[a.region] = true;
    s.players.forEach(o => o.tools.push(pick(Object.keys(TOOLS), rng)));
    say(s, `${p.name} made the ${REGIONS[a.region].strain} vaccine. Everyone gets a tool.`);
    if (s.vaccines.every(Boolean)) end(s, true, 'All four vaccines are made. You won.');
  },
  tool(s, p, a) {
    const i = p.tools.indexOf(a.tool);
    need(i >= 0, 'You do not have that tool.');
    if (a.tool === 'express') {
      const who = s.players.find(o => o.id === a.who);
      need(who && TOWNS[a.town], 'Choose a player and a town.');
      who.town = a.town;
    } else if (a.tool === 'lull') {
      need(!s.lull, 'Tonight is calm already.');
      s.lull = true;
    } else if (a.tool === 'relief') {
      need(REGIONS[a.region], 'Choose a region.');
      TOWNS.forEach((t, j) => { if (t.region === a.region && s.fever[j]) s.fever[j]--; });
    } else if (a.tool === 'shift') {
      s.actions += 2;
    } else {
      need(!s.clinics.includes(p.town), 'There is a clinic here already.');
      need(s.clinics.length < MAX_CLINICS, 'All clinics are built.');
      s.clinics.push(p.town);
    }
    p.tools.splice(i, 1);
    say(s, `${p.name} used ${TOOLS[a.tool].name}.`);
  },
  endTurn(s, _, __, rng) {
    night(s, rng);
    if (s.panic >= MAX_PANIC) return end(s, false, 'Panic took over the rail lines. You lost.');
    if (s.day >= s.days) return end(s, false, 'The days ran out. You lost.');
    s.day++;
    s.turn = (s.turn + 1) % s.players.length;
    s.actions = actionsFor(current(s));
    s.samplesTaken = 0;
  },
};

export function apply(state, playerId, action, rng = Math.random) {
  const s = structuredClone(state);
  const p = s.players.find(o => o.id === playerId);
  if (action.type === 'again') {
    need(s.phase === 'over' && p && p === s.players[0], 'Only the host starts another game.');
    return { ...newGame(), level: s.level, roleMode: s.roleMode, players: s.players.map(o => ({ id: o.id, name: o.name, wants: '' })) };
  }
  const rules = s.phase === 'lobby' ? LOBBY : s.phase === 'play' ? PLAY : {};
  need(Object.hasOwn(rules, action.type), s.phase === 'over' ? 'The game is over.' : 'That cannot be done now.');
  need(p || action.type === 'join', 'You are not in this game.');
  need(s.phase === 'lobby' || p === current(s), 'It is not your turn.');
  rules[action.type](s, p, action, rng);
  return s;
}

// Why an action is not allowed right now, or '' when it is.
export function whyNot(state, playerId, action) {
  try { apply(state, playerId, action); return ''; } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
}
