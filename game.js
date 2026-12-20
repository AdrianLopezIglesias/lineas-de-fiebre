// The rules. apply() takes a state and an action and returns the next state, or throws a RuleError to show.
import { REGIONS, TOWNS, NEAR } from './map.js';

export const MAX_PLAYERS = 6;
export const MAX_OUTBREAKS = 8;
export const MAX_CLINICS = 6;
export const MAX_HAND = 7;
export const CUBES = 24;
export const RATES = [2, 2, 2, 3, 3, 4, 4];
const FLARE = 'flare';

export const LEVELS = {
  calm: { name: 'Tranquila', flares: 4 },
  tense: { name: 'Tensa', flares: 5 },
  dire: { name: 'Extrema', flares: 6 },
};

export const ROLES = {
  conductor: { name: 'Maquinista', text: 'Mueve a los demás como si fueran él, y lleva a cualquiera hasta donde haya otro jugador.' },
  nurse: { name: 'Sanitarista', text: 'Al tratar, saca todos los cubos de un color. Si ya hay vacuna, los saca con solo estar ahí.' },
  distiller: { name: 'Alquimista', text: 'Hace una vacuna con 4 cartas.' },
  postmaster: { name: 'Correo', text: 'Da cualquiera de sus cartas a quien esté en su ciudad.' },
  mason: { name: 'Albañil', text: 'Construye clínicas sin gastar carta. Una vez por turno, desde una clínica, vuela a cualquier ciudad con cualquier carta.' },
  warden: { name: 'Vigía', text: 'No entran cubos en su ciudad ni en las vecinas.' },
  archivist: { name: 'Archivista', text: 'Con una acción recupera un evento ya usado. Guarda uno, fuera de su mano.' },
  nightowl: { name: 'Insomne', text: 'Tiene cinco acciones por turno.' },
};

export const TOOLS = {
  express: { name: 'Pasaje expreso', text: 'Lleva a un jugador a cualquier ciudad.' },
  lull: { name: 'Canción de cuna', text: 'La próxima noche no se infecta ninguna ciudad.' },
  immune: { name: 'Ciudad inmune', text: 'Saca del juego una carta del descarte de infección.' },
  forecast: { name: 'Pronóstico', text: 'Muestra las próximas seis cartas de infección y las ordena.' },
  tent: { name: 'Clínica de lona', text: 'Abre una clínica en cualquier ciudad.' },
};

export class RuleError extends Error {}
const need = (ok, message) => { if (!ok) throw new RuleError(message); };
const shuffle = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const say = (s, text) => { s.log = [text, ...s.log].slice(0, 20); };

export const cardsNeeded = p => (p.role === 'distiller' ? 4 : 5);
export const cardsOf = (p, region) => p.cards.filter(t => TOWNS[t].region === region);
export const handSize = p => p.cards.length + p.tools.length;
export const isOver = p => handSize(p) > MAX_HAND;
export const cubesLeft = (s, region) => CUBES - s.fever.reduce((n, here) => n + here[region], 0);
export const isSafe = (s, region) => s.vaccines[region] && cubesLeft(s, region) === CUBES;
export const current = s => s.players[s.turn];
export const canLeap = (s, p) => p.role === 'mason' && !s.leaped && s.clinics.includes(p.town);
const actionsFor = p => (p.role === 'nightowl' ? 5 : 4);

// Towns one travel action away for this piece. The dispatcher of trains also takes it to any other piece.
export function reachable(s, who, by = who) {
  const stops = new Set(NEAR[who.town]);
  if (s.clinics.includes(who.town)) s.clinics.forEach(t => stops.add(t));
  if (by.role === 'conductor') s.players.forEach(o => stops.add(o.town));
  stops.delete(who.town);
  return [...stops];
}

export const newGame = () => ({ phase: 'lobby', level: 'calm', roleMode: 'random', players: [], log: [] });
const backToLobby = s => ({ ...newGame(), level: s.level, roleMode: s.roleMode, players: s.players.map(o => ({ id: o.id, name: o.name, wants: '' })) });

// A match started under the older rules cannot go on under these: its players go back to the lobby.
export function grow(old) {
  if (old.phase !== 'lobby' && !old.layers || old.players.some(p => p.wants && !ROLES[p.wants])) return backToLobby(old);
  if (old.phase === 'lobby' || old.films) return old;
  return { ...old, match: 'older', films: [], filmCount: 0, fallen: [...new Set([...old.discard, ...old.deck.slice(old.layers[0])])] };
}

// Both decks are lists that end at their top card. Next to each one, the sizes of its known parts, also bottom to top:
// everybody knows which cards are in a part, and nobody knows their order.
function takeFrom(parts) {
  if (--parts[parts.length - 1] === 0) { parts.pop(); return true; }
  return false;
}
function takeCard(s) {
  const card = s.cards.pop();
  if (card === undefined) return card;
  if (card === FLARE) s.flareOut = true;
  if (takeFrom(s.stacks)) s.flareOut = false;
  return card;
}
const give = (p, card) => (TOOLS[card] ? p.tools : p.cards).push(card);
function dropCard(s, p, card) {
  p.cards = p.cards.filter(t => t !== card);
  s.usedCards.push(card);
}
function reveal(s, town) {
  s.discard.push(town);
  if (!s.fallen.includes(town)) s.fallen.push(town);
}
function drawTown(s) {
  const town = s.deck.pop();
  if (town === undefined) return town;
  takeFrom(s.layers);
  reveal(s, town);
  return town;
}

// How likely the next two cards bring a pandemic: each part of the deck hides exactly one.
export function flareOdds(s) {
  const stacks = [...s.stacks];
  let calm = 1, out = s.flareOut;
  for (let n = 0; n < 2 && stacks.length; n++) {
    if (!out) calm *= 1 - 1 / stacks.at(-1);
    if (takeFrom(stacks)) out = false;
  }
  return 1 - calm;
}

// The infection deck as the table knows it, from the top: which towns are in each part, and how likely each comes tonight.
export function infectionParts(s) {
  let draws = s.lull ? 0 : RATES[s.flaresSeen], top = s.deck.length;
  return [...s.layers].reverse().map(size => {
    const towns = s.deck.slice(top - size, top).sort((a, b) => TOWNS[a].name.localeCompare(TOWNS[b].name)), taken = Math.min(draws, size);
    top -= size;
    draws -= taken;
    return { towns, odds: taken / size };
  });
}

const HANDS = [4, 4, 3, 2, 2, 2];
function begin(s, rng) {
  const taken = s.roleMode === 'pick' ? s.players.map(p => p.wants).filter(Boolean) : [];
  const free = shuffle(Object.keys(ROLES).filter(r => !taken.includes(r)), rng);
  const { flares } = LEVELS[s.level], towns = TOWNS.map((_, i) => i), empty = () => TOWNS.map(() => REGIONS.map(() => 0));
  Object.assign(s, {
    phase: 'play', step: 'act', turn: 0, day: 1, outbreaks: 0, flares, flaresSeen: 0, lull: false, leaped: false, forecast: null, log: [],
    fever: empty(), clinics: [0], vaccines: REGIONS.map(() => false),
    deck: shuffle(towns, rng), layers: [TOWNS.length], discard: [], fallen: [], usedCards: [],
    match: String(Math.floor(rng() * 1e9)), films: [], filmCount: 0,
  });
  film(s);
  for (const level of [3, 3, 3, 2, 2, 2, 1, 1, 1]) { const town = drawTown(s); put(s, town, TOWNS[town].region, level, 'setup'); }
  const cards = shuffle([...towns, ...Object.keys(TOOLS)], rng);
  for (const p of s.players) {
    Object.assign(p, { role: (s.roleMode === 'pick' && p.wants) || free.pop(), town: 0, cards: [], tools: [], kept: '' });
    for (let n = HANDS[s.players.length - 1]; n > 0; n--) give(p, cards.pop());
  }
  // The rest is cut in equal parts with one pandemic in each, and the bigger parts go on top.
  const size = Math.floor(cards.length / flares), extra = cards.length % flares;
  const parts = Array.from({ length: flares }, (_, i) => shuffle([FLARE, ...cards.splice(0, size + (i >= flares - extra ? 1 : 0))], rng));
  Object.assign(s, { cards: parts.flat(), stacks: parts.map(part => part.length), flareOut: false });
  s.actions = actionsFor(s.players[0]);
  say(s, `Salen los primeros trenes de ${TOWNS[0].name}.`);
}

// What happens on the board is written down as films, and every screen plays the ones it has not seen yet.
// A film holds the board as it was, and then each step.
function film(s) {
  s.filmCount++;
  s.films = [...s.films, { n: s.filmCount, before: s.fever.map(here => [...here]), clinics: [...s.clinics], steps: [] }].slice(-12);
}
const show = (s, step) => s.films.at(-1).steps.push(step);

// Sets the cubes of one color in a town.
function put(s, town, region, level, kind) {
  s.fever[town][region] = level;
  show(s, { town, region, level, kind });
  if (cubesLeft(s, region) < 0) end(s, false, `No quedan cubos de ${REGIONS[region].strain}.`);
}

const guarded = (s, town, region) => isSafe(s, region) || s.players.some(p =>
  (p.role === 'warden' && (p.town === town || NEAR[p.town].includes(town))) || (p.role === 'nurse' && p.town === town && s.vaccines[region]));

// Adds cubes of one color to a town. What goes over three spills one cube into each neighbour, each town once per chain.
function rise(s, town, region, count = 1, kind = 'rise', spilled = new Set()) {
  if (s.phase !== 'play' || spilled.has(town) || guarded(s, town, region)) return;
  const had = s.fever[town][region];
  if (had < 3) put(s, town, region, Math.min(3, had + count), kind);
  if (had + count <= 3 || s.phase !== 'play') return;
  spilled.add(town);
  s.outbreaks++;
  show(s, { town, region, level: 3, kind: 'boil' });
  say(s, `Epidemia en ${TOWNS[town].name}. Van ${s.outbreaks}.`);
  if (s.outbreaks >= MAX_OUTBREAKS) return end(s, false, `Hubo ${MAX_OUTBREAKS} epidemias.`);
  NEAR[town].forEach(t => rise(s, t, region, 1, 'spread', spilled));
}

// A pandemic: more cities each night, three cubes in the bottom city, and every city seen so far back on top of the deck.
function pandemic(s, rng) {
  s.flaresSeen++;
  const town = s.deck.shift();
  if (town !== undefined) {
    if (--s.layers[0] === 0) s.layers.shift();
    reveal(s, town);
    say(s, `Pandemia en ${TOWNS[town].name}. Las ciudades del descarte vuelven arriba del mazo.`);
    // The film names the city even when no cube can fall there.
    const { region } = TOWNS[town], { steps } = s.films.at(-1), at = steps.length, level = s.fever[town][region];
    rise(s, town, region, 3, 'flare');
    if (steps[at]?.kind !== 'flare') steps.splice(at, 0, { town, region, level, kind: 'flare' });
  }
  s.deck.push(...shuffle(s.discard, rng));
  s.layers.push(s.discard.length);
  s.discard = [];
}

function night(s) {
  film(s);
  if (s.lull) { say(s, 'Noche en calma.'); s.lull = false; return; }
  const seen = [];
  for (let n = RATES[s.flaresSeen]; n > 0 && s.phase === 'play'; n--) {
    const town = drawTown(s);
    if (town === undefined) break;
    seen.push(TOWNS[town].name);
    rise(s, town, TOWNS[town].region);
  }
  if (s.phase === 'play') say(s, `Noche ${s.day}: ${seen.join(', ')}.`);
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

const spend = s => { need(s.actions > 0, 'No te quedan acciones.'); s.actions--; };

// Where a player's piece goes, or someone else's when the dispatcher of trains moves it.
function mover(s, p, a) {
  const who = s.players.find(o => o.id === (a.who ?? p.id));
  need(who && (who === p || p.role === 'conductor'), 'Solo el Maquinista mueve a los demás.');
  return who;
}
function arrive(who, town) {
  need(TOWNS[town], 'Esa ciudad no existe.');
  need(town !== who.town, 'Ya está en esa ciudad.');
  who.town = town;
}
// by: what paid for the clinic, the city's card, the builder or an event.
function open(s, p, town, from, by) {
  need(TOWNS[town], 'Esa ciudad no existe.');
  need(!s.clinics.includes(town), 'Ya hay una clínica ahí.');
  if (s.clinics.length >= MAX_CLINICS) {
    need(s.clinics.includes(from), 'Ya están las seis clínicas: elegí cuál se muda.');
  } else from = undefined;
  film(s);
  s.clinics = [...s.clinics.filter(t => t !== from), town];
  show(s, { kind: 'clinic', town, from, by, who: p.id });
}

const PLAY = {
  travel(s, p, a) {
    const who = mover(s, p, a);
    need(reachable(s, who, p).includes(a.town), 'Ningún tren va hasta ahí desde acá.');
    spend(s);
    arrive(who, a.town);
  },
  fly(s, p, a) {
    const who = mover(s, p, a);
    need(p.cards.includes(a.card), 'No tenés esa carta.');
    spend(s);
    arrive(who, a.card);
    dropCard(s, p, a.card);
    say(s, `${who.name} voló a ${TOWNS[a.card].name}.`);
  },
  // To any city, with the card of the city the piece leaves. The builder may use any card once a turn, from a clinic.
  charter(s, p, a) {
    const who = mover(s, p, a), card = a.card ?? who.town;
    need(p.cards.includes(card), 'Necesitás la carta de esa ciudad.');
    if (card !== who.town) {
      need(who === p && canLeap(s, p), 'Con esa carta solo se vuela a su ciudad.');
      s.leaped = true;
    }
    spend(s);
    arrive(who, a.town);
    dropCard(s, p, card);
    say(s, `${who.name} voló a ${TOWNS[a.town].name}.`);
  },
  treat(s, p, a) {
    const here = s.fever[p.town], region = a.region ?? here.findIndex(Boolean);
    need(here[region], 'Acá no hay fiebre.');
    spend(s);
    film(s);
    here[region] = s.vaccines[region] || p.role === 'nurse' ? 0 : here[region] - 1;
    show(s, { town: p.town, region, level: here[region], kind: 'treat', who: p.id });
    say(s, `${p.name} trató ${TOWNS[p.town].name}.`);
    if (isSafe(s, region)) say(s, `${REGIONS[region].strain}: erradicada.`);
  },
  build(s, p, a) {
    if (p.role !== 'mason') need(p.cards.includes(p.town), 'Necesitás la carta de esta ciudad.');
    open(s, p, p.town, a.from, p.role === 'mason' ? 'mason' : 'card');
    spend(s);
    if (p.role !== 'mason') dropCard(s, p, p.town);
    say(s, `${p.name} construyó una clínica en ${TOWNS[p.town].name}.`);
  },
  trade(s, p, a) {
    const from = s.players.find(o => o.id === a.from), to = s.players.find(o => o.id === a.to);
    need(from && to && from !== to && (from === p || to === p), 'Elegí un intercambio.');
    need(from.town === to.town, 'Tienen que estar en la misma ciudad.');
    need(from.cards.includes(a.card), 'Esa carta ya no está.');
    need(a.card === from.town || from.role === 'postmaster', 'Solo se pasa la carta de la ciudad donde están.');
    spend(s);
    from.cards = from.cards.filter(t => t !== a.card);
    to.cards.push(a.card);
    say(s, `${from.name} le dio a ${to.name} la carta de ${TOWNS[a.card].name}.`);
  },
  vaccine(s, p, a) {
    const cost = cardsNeeded(p), cards = cardsOf(p, a.region);
    need(REGIONS[a.region] && !s.vaccines[a.region], 'Esa vacuna ya está hecha.');
    need(s.clinics.includes(p.town), 'Tenés que estar en una clínica.');
    need(cards.length >= cost, `Necesitás ${cost} cartas de ${REGIONS[a.region].strain}.`);
    spend(s);
    cards.slice(0, cost).forEach(card => dropCard(s, p, card));
    s.vaccines[a.region] = true;
    say(s, `${p.name} hizo la vacuna de ${REGIONS[a.region].strain}.`);
    if (s.vaccines.every(Boolean)) end(s, true, 'Las cuatro vacunas están hechas.');
  },
  recall(s, p, a) {
    need(p.role === 'archivist', 'Solo el Archivista recupera eventos.');
    need(!p.kept, 'Ya guarda un evento.');
    need(TOOLS[a.tool] && s.usedCards.includes(a.tool), 'Ese evento no está en el descarte.');
    spend(s);
    s.usedCards = s.usedCards.filter(c => c !== a.tool);
    p.kept = a.tool;
    say(s, `${p.name} recuperó ${TOOLS[a.tool].name}.`);
  },
  // The turn's two cards. The night follows by itself, unless someone has to discard or the player can still change it.
  draw(s, p, _, rng) {
    need(s.step === 'act', 'Ya sacaste tus cartas.');
    s.step = 'night';
    s.actions = 0;
    const got = [];
    film(s);
    for (let n = 0; n < 2 && s.phase === 'play'; n++) {
      const card = takeCard(s);
      if (card === undefined) return end(s, false, 'Se acabó el mazo de cartas.');
      show(s, { kind: card === FLARE ? 'pandemic' : 'card', card, who: p.id });
      if (card === FLARE) pandemic(s, rng);
      else { give(p, card); got.push(TOOLS[card]?.name ?? TOWNS[card].name); }
    }
    if (got.length) say(s, `${p.name} sacó ${got.join(' y ')}.`);
  },
  night(s) {
    need(s.step === 'night', 'Primero se sacan las cartas.');
    night(s);
    if (s.phase !== 'play') return;
    s.day++;
    s.turn = (s.turn + 1) % s.players.length;
    s.step = 'act';
    s.leaped = false;
    s.actions = actionsFor(current(s));
  },
};

// What any player may do at any moment, also out of turn.
const ANYTIME = {
  discard(s, p, a) {
    need(isOver(p), 'No hace falta descartar.');
    need(p.cards.includes(a.card), 'No tenés esa carta.');
    dropCard(s, p, a.card);
    say(s, `${p.name} descartó ${TOWNS[a.card].name}.`);
  },
  tool(s, p, a) {
    const kept = p.kept === a.tool;
    need(TOOLS[a.tool] && (kept || p.tools.includes(a.tool)), 'No tenés ese evento.');
    if (a.tool === 'express') {
      const who = s.players.find(o => o.id === a.who);
      need(who, 'Elegí un jugador.');
      arrive(who, a.town);
    } else if (a.tool === 'lull') {
      need(!s.lull, 'La próxima noche ya está en calma.');
      s.lull = true;
    } else if (a.tool === 'immune') {
      need(s.discard.includes(a.town), 'Esa carta no está en el descarte.');
      s.discard = s.discard.filter(t => t !== a.town);
    } else if (a.tool === 'forecast') {
      s.forecast = { who: p.id, cards: s.deck.slice(-6).reverse() };
    } else open(s, p, a.town, a.from, 'tent');
    // An event kept by the archivist leaves the game once used.
    if (kept) p.kept = '';
    else { p.tools = p.tools.filter(t => t !== a.tool); s.usedCards.push(a.tool); }
    say(s, `${p.name} usó ${TOOLS[a.tool].name}.`);
  },
};

// The forecast: the next six cards of the infection deck, put in a new order by whoever played it.
const FORECAST = {
  raise(s, p, a) {
    const { cards } = s.forecast;
    need(a.at > 0 && a.at < cards.length, 'Esa carta no puede subir más.');
    [cards[a.at - 1], cards[a.at]] = [cards[a.at], cards[a.at - 1]];
  },
  arrange(s) {
    const { cards } = s.forecast, n = cards.length;
    s.deck.splice(-n, n, ...[...cards].reverse());
    for (let i = 0; i < n; i++) takeFrom(s.layers);
    s.layers.push(...cards.map(() => 1));
    s.forecast = null;
  },
};

function rulesOfPlay(s, p, type) {
  if (s.forecast) {
    need(p.id === s.forecast.who, `${s.players.find(o => o.id === s.forecast.who).name} está ordenando el pronóstico.`);
    return FORECAST;
  }
  if (Object.hasOwn(ANYTIME, type)) return ANYTIME;
  const over = s.players.find(isOver);
  need(!over, `${over === p ? 'Tenés' : `${over?.name} tiene`} que descartar.`);
  need(p === current(s), 'No es tu turno.');
  return PLAY;
}

// Whether this player holds an event that would make a difference tonight.
function canChangeNight(s, p) {
  if (s.lull) return false;
  const guards = s.players.some(o => o.role === 'warden' || (o.role === 'nurse' && s.vaccines.some(Boolean)));
  const useful = { lull: true, forecast: true, immune: s.discard.length > 0, express: guards };
  return [...p.tools, p.kept].some(tool => useful[tool]);
}

export function apply(state, playerId, action, rng = Math.random) {
  const s = structuredClone(state);
  const p = s.players.find(o => o.id === playerId);
  if (action.type === 'again') {
    need(s.phase === 'over' && p && p === s.players[0], 'Solo quien creó la partida empieza otra.');
    return backToLobby(s);
  }
  need(s.phase !== 'over', 'La partida terminó.');
  need(p || action.type === 'join', 'No estás en esta partida.');
  const rules = s.phase === 'lobby' ? LOBBY : rulesOfPlay(s, p, action.type);
  need(Object.hasOwn(rules, action.type), 'Eso no se puede hacer ahora.');
  rules[action.type](s, p, action, rng);
  if (s.phase === 'play' && s.step === 'night' && !s.forecast && !s.players.some(isOver) && !canChangeNight(s, current(s))) PLAY.night(s);
  // Where the nurse stands, a color with a vaccine goes away by itself.
  if (s.fever) for (const o of s.players.filter(x => x.role === 'nurse')) {
    const here = s.fever[o.town], gone = [...REGIONS.keys()].filter(region => s.vaccines[region] && here[region]);
    if (gone.length) film(s);
    for (const region of gone) { here[region] = 0; show(s, { town: o.town, region, level: 0, kind: 'treat', who: o.id }); }
  }
  return s;
}

// Why an action is not allowed right now, or '' when it is.
export function whyNot(state, playerId, action) {
  try { apply(state, playerId, action); return ''; } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
}
