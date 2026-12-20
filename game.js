// The rules. apply() takes a state and an action and returns the next state, or throws a RuleError to show.
import { REGIONS, TOWNS, NEAR } from './map.js';

export const MAX_PLAYERS = 6;
export const MAX_PANIC = 8;
export const MAX_CLINICS = 6;
export const RATES = [2, 2, 3, 3, 4, 4];

export const LEVELS = {
  calm: { name: 'Tranquila', days: 40, flares: 3 },
  tense: { name: 'Tensa', days: 36, flares: 4 },
  dire: { name: 'Extrema', days: 32, flares: 5 },
};

export const ROLES = {
  conductor: { name: 'Maquinista', text: 'Viaja hasta dos paradas con una acción.' },
  nurse: { name: 'Sanitarista', text: 'Al tratar, baja la fiebre en dos.' },
  distiller: { name: 'Alquimista', text: 'Hace una vacuna con 4 cartas.' },
  postmaster: { name: 'Correo', text: 'Intercambia cartas con cualquiera, a cualquier distancia.' },
  mason: { name: 'Albañil', text: 'Construye una clínica con una acción.' },
  warden: { name: 'Vigía', text: 'De noche la fiebre no sube en su ciudad ni en las vecinas.' },
  botanist: { name: 'Naturalista', text: 'Toma hasta dos cartas por turno.' },
  nightowl: { name: 'Insomne', text: 'Tiene cinco acciones por turno.' },
};

export const TOOLS = {
  express: { name: 'Pasaje expreso', text: 'Lleva a un jugador a cualquier ciudad.' },
  lull: { name: 'Canción de cuna', text: 'Esta noche la fiebre no sube.' },
  relief: { name: 'Tren de ayuda', text: 'Baja la fiebre en uno en toda una región.' },
  shift: { name: 'Mate amargo', text: 'Suma dos acciones a este turno.' },
  tent: { name: 'Clínica de lona', text: 'Abre una clínica en tu ciudad.' },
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

export const cardsNeeded = p => (p.role === 'distiller' ? 4 : 5);
export const cardsOf = (p, region) => p.cards.filter(t => TOWNS[t].region === region);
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

const allTowns = () => TOWNS.map((_, i) => i);

// Brings a game saved by an older version up to date: towns added since, and cards instead of counted samples.
export function grow(old) {
  if (!old.fever) return old;
  const s = { ...old };
  if (s.fever.length < TOWNS.length) {
    const added = allTowns().slice(s.fever.length);
    s.fever = [...s.fever, ...added.map(() => 0)];
    s.discard = [...s.discard, ...added];
  }
  if (!s.cards) {
    s.cards = allTowns();
    s.usedCards = [];
    s.players = s.players.map(({ samples, ...p }) => {
      const cards = samples.flatMap((n, region) => s.cards.filter(t => TOWNS[t].region === region).slice(0, n));
      s.cards = s.cards.filter(t => !cards.includes(t));
      return { ...p, cards };
    });
  }
  return s;
}

function drawCard(s, p, rng) {
  if (!s.cards.length) { s.cards = shuffle(s.usedCards, rng); s.usedCards = []; }
  const card = s.cards.pop();
  if (card !== undefined) p.cards.push(card);
  return card;
}
function dropCards(s, p, cards) {
  p.cards = p.cards.filter(t => !cards.includes(t));
  s.usedCards.push(...cards);
}

function begin(s, rng) {
  const taken = s.roleMode === 'pick' ? s.players.map(p => p.wants).filter(Boolean) : [];
  const free = shuffle(Object.keys(ROLES).filter(r => !taken.includes(r)), rng);
  const { days, flares } = LEVELS[s.level];
  const span = Math.floor(days / (flares + 1));
  Object.assign(s, {
    phase: 'play', turn: 0, day: 1, days, panic: 0, flaresSeen: 0, lull: false, samplesTaken: 0, log: [],
    fever: TOWNS.map(() => 0), clinics: [0], vaccines: REGIONS.map(() => false),
    flareDays: Array.from({ length: flares }, (_, i) => span * i + 3 + Math.floor(rng() * span)),
    deck: shuffle(allTowns(), rng), discard: [], cards: shuffle(allTowns(), rng), usedCards: [],
    night: { key: `start${Math.floor(rng() * 1e9)}`, before: TOWNS.map(() => 0), steps: [] },
  });
  REGIONS.forEach((_, region) => {
    const towns = shuffle(TOWNS.map((_, i) => i).filter(i => i && TOWNS[i].region === region), rng);
    [3, 2, 2, 1].forEach((level, i) => infect(s, towns[i], level, 'setup'));
  });
  for (const p of s.players) {
    p.role = (s.roleMode === 'pick' && p.wants) || free.pop();
    p.town = 0;
    p.cards = [];
    for (let n = s.players.length > 3 ? 2 : 1; n > 0; n--) drawCard(s, p, rng);
    p.tools = [pick(Object.keys(TOOLS), rng)];
  }
  s.actions = actionsFor(s.players[0]);
  say(s, `Salen los primeros trenes de ${TOWNS[0].name}.`);
}

// Sets the fever of a town and writes it down, so every screen can show the night step by step.
function infect(s, town, level, kind = 'rise') {
  s.fever[town] = level;
  s.night.steps.push({ town, level, kind });
}

// Raises fever in a town. Above 3 it boils over into its neighbours, each town once per chain.
function rise(s, town, boiled = new Set()) {
  if (boiled.has(town) || isSafe(s, TOWNS[town].region)) return;
  if (s.fever[town] < 3) { infect(s, town, s.fever[town] + 1, boiled.size ? 'spread' : 'rise'); return; }
  boiled.add(town);
  s.panic++;
  infect(s, town, 3, 'boil');
  say(s, `${TOWNS[town].name} se desbordó. El pánico llegó a ${s.panic}.`);
  NEAR[town].forEach(t => rise(s, t, boiled));
}

function night(s, rng) {
  s.night = { key: `day${s.day}`, before: [...s.fever], steps: [] };
  const quiet = new Set();
  s.players.filter(p => p.role === 'warden').forEach(p => [p.town, ...NEAR[p.town]].forEach(t => quiet.add(t)));
  if (s.lull) { say(s, 'Noche en calma: la fiebre no subió.'); s.lull = false; return; }
  if (s.flareDays.includes(s.day)) {
    s.flaresSeen++;
    const open = TOWNS.map((_, i) => i).filter(i => !quiet.has(i) && !isSafe(s, TOWNS[i].region));
    const town = pick(open, rng);
    if (town !== undefined) {
      say(s, `Brote en ${TOWNS[town].name}. Las noches empeoran.`);
      if (s.fever[town] === 3) rise(s, town); else infect(s, town, 3, 'flare');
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
  say(s, risen.length ? `Noche ${s.day}: subió la fiebre en ${risen.join(', ')}.` : `Noche ${s.day}: la fiebre no subió.`);
}

const end = (s, won, text) => { s.phase = 'over'; s.won = won; say(s, text); };

const LOBBY = {
  join(s, _, a) {
    const name = String(a.name || '').trim().slice(0, 16);
    need(name, 'Escribí tu nombre.');
    need(s.players.length < MAX_PLAYERS, 'La partida está completa.');
    need(!s.players.some(p => p.name.toLowerCase() === name.toLowerCase()), 'Ese nombre ya está en uso.');
    s.players.push({ id: a.id, name, wants: '' });
  },
  want(s, p, a) {
    need(s.roleMode === 'pick', 'En esta partida los roles son al azar.');
    need(!a.role || ROLES[a.role], 'Ese rol no existe.');
    need(!a.role || !s.players.some(o => o !== p && o.wants === a.role), 'Otra persona ya eligió ese rol.');
    p.wants = a.role;
  },
  setup(s, p, a) {
    need(p === s.players[0], 'Solo quien creó la partida cambia la configuración.');
    if (LEVELS[a.level]) s.level = a.level;
    if (['random', 'pick'].includes(a.roleMode)) s.roleMode = a.roleMode;
  },
  remove(s, p, a) {
    need(p === s.players[0] && a.id !== p.id, 'Solo quien creó la partida quita jugadores.');
    s.players = s.players.filter(o => o.id !== a.id);
  },
  start(s, p, _, rng) {
    need(p === s.players[0], 'Solo quien creó la partida la empieza.');
    begin(s, rng);
  },
};

const spend = (s, n) => { need(s.actions >= n, n > 1 ? `Necesitás ${n} acciones.` : 'No te quedan acciones.'); s.actions -= n; };

const PLAY = {
  travel(s, p, a) {
    need(reachable(s, p).includes(a.town), 'Ningún tren va hasta ahí desde acá.');
    spend(s, 1);
    p.town = a.town;
  },
  treat(s, p) {
    const { name, region } = TOWNS[p.town];
    need(s.fever[p.town], 'Acá no hay fiebre.');
    spend(s, 1);
    s.fever[p.town] = s.vaccines[region] ? 0 : Math.max(0, s.fever[p.town] - (p.role === 'nurse' ? 2 : 1));
    say(s, `${p.name} trató ${name}.`);
    if (isSafe(s, region)) say(s, `${REGIONS[region].name}: a salvo para siempre.`);
  },
  sample(s, p) {
    const { region, name } = TOWNS[p.town];
    need(s.fever[p.town], 'Acá no hay fiebre.');
    need(!s.vaccines[region], 'Esta cepa ya tiene vacuna.');
    need(s.samplesTaken < (p.role === 'botanist' ? 2 : 1), 'No podés tomar más cartas en este turno.');
    const holder = s.players.find(o => o.cards.includes(p.town));
    need(!holder, holder === p ? 'Ya tenés esta carta.' : `La carta la tiene ${holder?.name}.`);
    spend(s, 1);
    s.samplesTaken++;
    s.cards = s.cards.filter(t => t !== p.town);
    s.usedCards = s.usedCards.filter(t => t !== p.town);
    p.cards.push(p.town);
    say(s, `${p.name} tomó la carta de ${name}.`);
  },
  fly(s, p, a) {
    need(p.cards.includes(a.card), 'No tenés esa carta.');
    need(a.card !== p.town, 'Ya estás en esa ciudad.');
    spend(s, 1);
    dropCards(s, p, [a.card]);
    p.town = a.card;
    say(s, `${p.name} voló a ${TOWNS[a.card].name}.`);
  },
  build(s, p) {
    need(!s.clinics.includes(p.town), 'Acá ya hay una clínica.');
    need(s.clinics.length < MAX_CLINICS, 'Ya están todas las clínicas construidas.');
    spend(s, p.role === 'mason' ? 1 : 2);
    s.clinics.push(p.town);
    say(s, `${p.name} construyó una clínica en ${TOWNS[p.town].name}.`);
  },
  trade(s, p, a) {
    const from = s.players.find(o => o.id === a.from), to = s.players.find(o => o.id === a.to);
    need(from && to && from !== to && (from === p || to === p), 'Elegí un intercambio.');
    const other = from === p ? to : from;
    need(other.town === p.town || [p.role, other.role].includes('postmaster'), 'Tienen que estar en la misma ciudad.');
    need(from.cards.includes(a.card), 'Esa carta ya no está.');
    spend(s, 1);
    from.cards = from.cards.filter(t => t !== a.card);
    to.cards.push(a.card);
    say(s, `${from.name} le dio a ${to.name} la carta de ${TOWNS[a.card].name}.`);
  },
  vaccine(s, p, a, rng) {
    const cost = cardsNeeded(p), cards = cardsOf(p, a.region);
    need(REGIONS[a.region] && !s.vaccines[a.region], 'Esa vacuna ya está hecha.');
    need(s.clinics.includes(p.town), 'Tenés que estar en una clínica.');
    need(cards.length >= cost, `Necesitás ${cost} cartas de ${REGIONS[a.region].strain}.`);
    spend(s, 1);
    dropCards(s, p, cards.slice(0, cost));
    s.vaccines[a.region] = true;
    s.players.forEach(o => o.tools.push(pick(Object.keys(TOOLS), rng)));
    say(s, `${p.name} hizo la vacuna de ${REGIONS[a.region].strain}. Cada jugador recibe una herramienta.`);
    if (s.vaccines.every(Boolean)) end(s, true, 'Las cuatro vacunas están hechas.');
  },
  tool(s, p, a) {
    const i = p.tools.indexOf(a.tool);
    need(i >= 0, 'No tenés esa herramienta.');
    if (a.tool === 'express') {
      const who = s.players.find(o => o.id === a.who);
      need(who && TOWNS[a.town], 'Elegí un jugador y una ciudad.');
      who.town = a.town;
    } else if (a.tool === 'lull') {
      need(!s.lull, 'Esta noche ya está en calma.');
      s.lull = true;
    } else if (a.tool === 'relief') {
      need(REGIONS[a.region], 'Elegí una región.');
      TOWNS.forEach((t, j) => { if (t.region === a.region && s.fever[j]) s.fever[j]--; });
    } else if (a.tool === 'shift') {
      s.actions += 2;
    } else {
      need(!s.clinics.includes(p.town), 'Acá ya hay una clínica.');
      need(s.clinics.length < MAX_CLINICS, 'Ya están todas las clínicas construidas.');
      s.clinics.push(p.town);
    }
    p.tools.splice(i, 1);
    say(s, `${p.name} usó ${TOOLS[a.tool].name}.`);
  },
  endTurn(s, p, __, rng) {
    const card = drawCard(s, p, rng);
    if (card !== undefined) say(s, `${p.name} sacó la carta de ${TOWNS[card].name}.`);
    night(s, rng);
    if (s.panic >= MAX_PANIC) return end(s, false, 'El pánico tomó las líneas de tren.');
    if (s.day >= s.days) return end(s, false, 'Se acabaron los días.');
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
    need(s.phase === 'over' && p && p === s.players[0], 'Solo quien creó la partida empieza otra.');
    return { ...newGame(), level: s.level, roleMode: s.roleMode, players: s.players.map(o => ({ id: o.id, name: o.name, wants: '' })) };
  }
  const rules = s.phase === 'lobby' ? LOBBY : s.phase === 'play' ? PLAY : {};
  need(Object.hasOwn(rules, action.type), s.phase === 'over' ? 'La partida terminó.' : 'Eso no se puede hacer ahora.');
  need(p || action.type === 'join', 'No estás en esta partida.');
  need(s.phase === 'lobby' || p === current(s), 'No es tu turno.');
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
