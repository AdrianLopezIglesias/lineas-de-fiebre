// Each screen as HTML. Icons speak and data-tip explains them; data-do carries the action a button sends,
// data-aim an action that still needs a city from the board, data-open a dialog. main.js listens for them.
import { REGIONS, TOWNS } from './map.js';
import { LEVELS, ROLES, TOOLS, RATES, MAX_PLAYERS, MAX_OUTBREAKS, MAX_CLINICS, MAX_HAND, CUBES, current, whyNot, cardsNeeded, cardsOf,
  handSize, isOver, canLeap, cubesLeft, isSafe, flareOdds, infectionParts } from './game.js';
import { icon } from './icons.js';

export const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const each = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const tip = text => `data-tip="${esc(text)}" aria-label="${esc(text)}"`;

// A button that is only an icon. With why, it is off, and its tooltip says the reason.
function btn(name, text, attrs, { why = '', on, extra = '', cls = '' } = {}) {
  return `<button type="button" class="${cls}" ${attrs} ${tip(why ? `${text}. ${why}` : text)} ${why ? 'aria-disabled="true"' : ''} ${on === undefined ? '' : `aria-pressed="${on}"`}>${icon(name)}${extra}</button>`;
}
const act = (name, text, action, more) => btn(name, text, `data-do="${esc(JSON.stringify(action))}"`, more);
const aim = (name, text, action, more) => btn(name, text, `data-aim="${esc(JSON.stringify(action))}"`, more);
const open = (name, text, dialog, more) => btn(name, text, `data-open="${dialog}"`, more);
const submit = (name, text) => `<button ${tip(text)} class="go">${icon(name)}</button>`;
const stat = (name, text, value, cls = '') => `<span class="stat ${cls}" ${tip(text)}>${icon(name)}${value}</span>`;

const strain = (i, text, value = '') => `<span class="stat" style="color:var(--r${i})" ${tip(text)}>${icon(`strain${i}`)}<b>${value}</b></span>`;
const own = (s, p) => `style="--own:var(--p${s.players.indexOf(p)})"`;
const gameId = () => new URLSearchParams(location.hash.slice(1)).get('g');
const linkOf = p => `${location.href.split('#')[0]}#g=${gameId()}${p ? `&p=${p.id}` : ''}`;
const nameForm = (id, name, text) => `<form id="${id}" class="row"><input id="name" maxlength="16" required aria-label="Tu nombre" placeholder="Nombre" autocomplete="off">${submit(name, text)}</form>`;

export const home = () => `<div class="page"><section class="card main"><h1>Líneas de Fiebre</h1>${nameForm('create', 'play', 'Crear partida')}</section></div>`;

export const join = s => `<div class="page"><section class="card main"><h1>Líneas de Fiebre</h1>
  ${s.phase === 'lobby' && s.players.length < MAX_PLAYERS ? nameForm('join', 'play', 'Unirse a la partida') : `<p>${s.phase === 'lobby' ? 'La partida está completa.' : 'La partida ya empezó.'}</p>`}
  <ul class="list">${s.players.map(p => `<li><a class="player" ${own(s, p)} href="${linkOf(p)}" ${tip(`Seguir como ${p.name}`)}><i class="dot"></i>${esc(p.name)}${icon('play')}</a></li>`).join('')}</ul></section></div>`;

export const missing = () => `<div class="page"><section class="card main"><h1>No se encontró la partida</h1><p><a href="./">Crear una partida</a></p></section></div>`;

const copy = (text, p) => btn('copy', text, `data-copy="${esc(linkOf(p))}"`);
export const topbar = () => open('help', 'Reglas', 'rules') + open('link', 'Enlaces de los jugadores', 'links');

export function lobby(s, me) {
  const host = me === s.players[0], picking = s.roleMode === 'pick', why = host ? '' : 'Solo quien creó la partida lo cambia.';
  const set = (key, value, name, text, extra) => act(name, text, { type: 'setup', [key]: value }, { why, on: s[key] === value, extra });
  return `<div class="page"><section class="card main"><div class="row between"><h1>Sala de espera</h1>${stat('people', 'Jugadores', `${s.players.length}/${MAX_PLAYERS}`)}</div>
    <ul class="list">${s.players.map(p => `<li class="player" ${own(s, p)}><i class="dot"></i><span class="grow">${p === me ? `<b>${esc(p.name)}</b>` : esc(p.name)}</span>
      ${stat(picking && p.wants ? p.wants : 'dice', picking && p.wants ? ROLES[p.wants].name : 'Rol al azar', '')}
      ${copy(`Copiar el enlace de ${p.name}`, p)}${host && p !== me ? act('close', `Quitar a ${p.name}`, { type: 'remove', id: p.id }) : ''}</li>`).join('')}</ul>
    <div class="row between">${btn('link', 'Copiar la invitación', `data-copy="${esc(linkOf())}"`)}
      ${act('play', 'Empezar partida', { type: 'start' }, { why, cls: 'go' })}</div></section>
    <section class="card"><div class="row between"><div class="row">${set('roleMode', 'random', 'dice', 'Roles al azar')}${set('roleMode', 'pick', 'pick', 'Cada uno elige su rol')}</div>
      <div class="row">${Object.entries(LEVELS).map(([v, l], i) => set('level', v, 'flare', `${l.name}: ${l.flares} pandemias`, l.flares)).join('')}</div></div>
      ${picking ? `<div class="roles">${Object.entries(ROLES).map(([id, r]) => {
    const other = s.players.find(p => p !== me && p.wants === id);
    return act(id, `${r.name}. ${r.text}`, { type: 'want', role: me.wants === id ? '' : id }, { why: other ? `Lo eligió ${other.name}.` : '', on: me.wants === id });
  }).join('')}</div>` : ''}</section></div>`;
}

const RULES = [
  ['won', 'Ganan con las cuatro vacunas hechas.'],
  ['lost', `Pierden con ${MAX_OUTBREAKS} epidemias, si faltan cubos de un color o si se acaba el mazo de cartas.`],
  ['end', 'Cada turno: cuatro acciones, dos cartas y la noche.'],
  ['treat', 'Tratar saca un cubo. Con la vacuna, saca todos los de ese color.'],
  ['fly', 'Una carta lleva a su ciudad. La carta de donde estás lleva a cualquiera.'],
  ['clinic', 'Una clínica gasta la carta de la ciudad. Entre clínicas hay trenes directos.'],
  ['trade', 'Se pasa solo la carta de la ciudad donde están los dos.'],
  ['vial', 'Una vacuna gasta cinco cartas del mismo color, en una clínica.'],
  ['card', `La mano tiene hasta ${MAX_HAND} cartas, con los eventos.`],
  ['panic', 'Epidemia: donde ya hay tres cubos y cae otro, cada ciudad vecina recibe uno.'],
  ['flare', 'Pandemia: tres cubos en una ciudad nueva, y las ciudades del descarte vuelven arriba del mazo.'],
  ['check', 'Un color con vacuna y sin cubos no vuelve.'],
];

// What a card in the hand does now, for the piece being moved.
export function cardUse(s, me, card, who = me.id) {
  const piece = s.players.find(p => p.id === who);
  if (isOver(me)) return { action: { type: 'discard', card }, text: 'Descartar' };
  if (card === piece.town) return { action: { type: 'charter', who }, text: 'Volar a cualquier ciudad', aims: true };
  if (piece === me && canLeap(s, me)) return { action: { type: 'charter', card }, text: 'Volar a cualquier ciudad', aims: true };
  return { action: { type: 'fly', card, who }, text: 'Volar hasta ahí' };
}
// The cities where an action that needs one can go.
export const targets = (s, me, action) => TOWNS.map((_, town) => town).filter(town => !whyNot(s, me.id, { ...action, town }));

function trades(s, me) {
  return s.players.filter(o => o !== me).map(o => [o, [[me, o], [o, me]].flatMap(([from, to]) => from.cards.map(card => {
    const action = { type: 'trade', from: from.id, to: to.id, card };
    return whyNot(s, me.id, action) ? null : { action, card, gives: from === me, text: from === me ? `Dar ${TOWNS[card].name} a ${o.name}` : `Recibir ${TOWNS[card].name} de ${o.name}` };
  })).filter(Boolean)]).filter(([, list]) => list.length);
}

const towns = (list, draw) => `<div class="towns">${list.map(draw).join('')}</div>`;
const town = t => `<span class="town" data-city="${t}" style="--own:var(--r${TOWNS[t].region})">${TOWNS[t].name}</span>`;
const count = (s, t) => s.fever[t].reduce((a, b) => a + b);
const cubes = (s, t) => `<span class="cubes" ${tip(`Cubos: ${count(s, t)}`)}>${s.fever[t].map((n, r) => `<i style="--own:var(--r${r})"></i>`.repeat(n)).join('')}</span>`;
const percent = odds => `${Math.round(odds * 100)}%`;
const clinicsFor = action => s => `<h2>¿Qué clínica se muda?</h2><div class="towns">${s.clinics.map(from => btn('clinic', TOWNS[from].name, `data-${action.type === 'tool' ? 'aim' : 'do'}="${esc(JSON.stringify({ ...action, from }))}"`, { extra: TOWNS[from].name })).join('')}</div>`;
const DIALOGS = {
  rules: () => `<h2>Reglas</h2><ul class="list">${RULES.map(([name, text]) => `<li class="rule">${icon(name)}${text}</li>`).join('')}</ul>`,
  roles: s => `<h2>Roles</h2><ul class="list">${s.players.map(p => `<li class="rule" ${own(s, p)}>${icon(p.role)}<span><b>${ROLES[p.role].name}.</b> ${ROLES[p.role].text}</span></li>`).join('')}</ul>`,
  log: s => `<h2>Qué pasó</h2><ul class="list">${s.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`,
  links: s => `<h2>Enlaces</h2><ul class="list">${s.phase === 'lobby' ? `<li class="player">${icon('people')}<span class="grow">Invitación</span>${copy('Copiar la invitación')}</li>` : ''}
    ${s.players.map(p => `<li class="player" ${own(s, p)}><i class="dot"></i><span>${esc(p.name)}</span><input readonly aria-label="Enlace de ${esc(p.name)}" value="${esc(linkOf(p))}">${copy(`Copiar el enlace de ${p.name}`, p)}</li>`).join('')}</ul>`,
  trade: (s, me) => `<h2>Intercambiar</h2><ul class="list">${trades(s, me).map(([o, list]) => `<li class="player" ${own(s, o)}><i class="dot"></i><span class="grow">${esc(o.name)}</span>
    </li><li class="row">${list.map(t => act(`strain${TOWNS[t.card].region}`, t.text, t.action, { extra: `${TOWNS[t.card].name} ${t.gives ? '↑' : '↓'}`, cls: `r${TOWNS[t.card].region}` })).join('')}</li>`).join('')}</ul>`,
  express: s => `<h2>${TOOLS.express.name}</h2><div class="row">${s.players.map(p => `<span ${own(s, p)}>${aim(p.role, p.name, { type: 'tool', tool: 'express', who: p.id }, { cls: 'own', extra: esc(p.name) })}</span>`).join('')}</div>`,
  immune: s => `<h2>${TOOLS.immune.name}</h2><div class="towns">${s.discard.map(t => act(`strain${TOWNS[t].region}`, TOWNS[t].name, { type: 'tool', tool: 'immune', town: t }, { cls: `r${TOWNS[t].region}`, extra: TOWNS[t].name })).join('')}</div>`,
  recall: (s, me) => `<h2>Recuperar un evento</h2><div class="row">${s.usedCards.filter(c => TOOLS[c]).map(tool => act(tool, TOOLS[tool].text, { type: 'recall', tool }, { extra: TOOLS[tool].name })).join('')}</div>`,
  moveClinic: clinicsFor({ type: 'build' }),
  moveTent: clinicsFor({ type: 'tool', tool: 'tent' }),
  infection: s => {
    const parts = infectionParts(s), fallen = REGIONS.map((_, i) => s.fallen.filter(t => TOWNS[t].region === i && (s.discard.includes(t) || s.deck.includes(t))));
    const back = t => { const odds = parts.find(p => p.towns.includes(t))?.odds; return odds === undefined ? '' : `<span class="stat soft" ${tip(odds ? 'Volvió al mazo: puede salir esta noche' : 'Volvió al mazo')}>${icon('night')}${odds ? percent(odds) : ''}</span>`; };
    return `<h2>Ciudades infectadas</h2><div class="fallen">${fallen.map((list, i) => `<section style="--own:var(--r${i})"><h3>${icon(`strain${i}`)}${REGIONS[i].name}</h3>
      <ul>${list.sort((a, b) => count(s, b) - count(s, a) || TOWNS[a].name.localeCompare(TOWNS[b].name)).map(t => `<li><span>${TOWNS[t].name}</span>${back(t)}${cubes(s, t)}</li>`).join('')}</ul></section>`).join('')}</div>`;
  },
};
export const dialog = (name, s, me) => `<button type="button" class="shut" data-close ${tip('Cerrar')}>${icon('close')}</button>${DIALOGS[name](s, me)}`;

// What the player can do where they stand: the same buttons sit in the panel and beside the piece.
function actions(s, me, onlyReady) {
  const can = (name, text, action, more) => ({ why: whyNot(s, me.id, action), draw: why => act(name, text, action, { why, ...more }) });
  const dialogOf = (name, text, dialog, why) => ({ why, draw: () => open(name, text, dialog, { why }) });
  if (s.step === 'night') return [can('night', 'Pasar la noche', { type: 'night' }, { cls: 'go' })].filter(a => !onlyReady || !a.why).map(a => a.draw(a.why)).join('');
  const ready = REGIONS.map((_, i) => i).filter(i => !s.vaccines[i] && cardsOf(me, i).length >= cardsNeeded(me));
  const sick = s.fever[me.town].flatMap((n, i) => (n ? [i] : []));
  const full = s.clinics.length >= MAX_CLINICS, build = { type: 'build', ...(full && { from: s.clinics.find(t => t !== me.town) }) };
  const used = s.usedCards.find(c => TOOLS[c]);
  return [
    ...(sick.length ? sick : [null]).map(region => can('treat', region === null ? 'Tratar la fiebre' : `Tratar ${REGIONS[region].strain}`, { type: 'treat', ...(region !== null && { region }) }, region === null ? {} : { cls: `r${region}` })),
    full ? dialogOf('clinic', 'Mudar una clínica acá', 'moveClinic', whyNot(s, me.id, build)) : can('clinic', me.role === 'mason' ? 'Construir una clínica, sin gastar carta' : `Construir una clínica: gasta la carta de ${TOWNS[me.town].name}`, build),
    dialogOf('trade', 'Pasar una carta', 'trade', trades(s, me).length ? '' : 'Nadie acá tiene con qué.'),
    ...(ready.length ? ready : [0]).map(i => can('vial', ready.length ? `Hacer la vacuna de ${REGIONS[i].strain}` : 'Hacer una vacuna', { type: 'vaccine', region: i }, ready.length ? { cls: `r${i}` } : {})),
    ...(me.role === 'archivist' ? [dialogOf('archivist', 'Recuperar un evento', 'recall', used ? whyNot(s, me.id, { type: 'recall', tool: used }) : 'Todavía no se usó ningún evento.')] : []),
    can('card', 'Terminar las acciones y sacar dos cartas', { type: 'draw' }, { cls: 'go' }),
  ].filter(a => !onlyReady || !a.why).map(a => a.draw(a.why)).join('');
}
export const menu = (s, me) => (s.phase === 'play' && me === current(s) ? actions(s, me, true) : '');

const counts = p => `<div class="row">${REGIONS.map((r, i) => strain(i, `Cartas de ${r.strain}: ${cardsOf(p, i).map(t => TOWNS[t].name).join(', ') || 'ninguna'}`, cardsOf(p, i).length)).join('')}</div>`;

// A city card: its region's color and symbol, and the city's name.
const face = t => `${icon(`strain${TOWNS[t].region}`)}<span>${TOWNS[t].name}</span>`;
export const cityCard = t => `<div class="city" style="--own:var(--r${TOWNS[t].region})">${face(t)}</div>`;
function hand(s, me, aiming) {
  const cards = [...me.cards].sort((a, b) => TOWNS[a].region - TOWNS[b].region), mine = me === current(s);
  return `<div class="hand ${isOver(me) ? 'full' : ''}">${cards.map(t => {
    const use = cardUse(s, me, t, mine && aiming?.type === 'travel' ? aiming.who : me.id);
    // Any city will do to know if the flight itself is allowed.
    const why = s.phase === 'over' ? 'La partida terminó.' : whyNot(s, me.id, use.aims ? { ...use.action, town: TOWNS.findIndex((_, i) => s.players.every(p => p.town !== i) && i !== t) } : use.action);
    const json = esc(JSON.stringify(use.action)), on = JSON.stringify(aiming) === JSON.stringify(use.action);
    return `<button type="button" class="city ${on ? 'on' : ''}" data-city="${t}" data-${use.aims ? 'aim' : 'do'}="${json}" ${tip(`${TOWNS[t].name}. ${why || use.text}`)} ${why ? 'aria-disabled="true"' : ''} style="--own:var(--r${TOWNS[t].region})">${face(t)}</button>`;
  }).join('')}</div>`;
}
const pips = (n, of, cls) => `<span class="pips ${cls}">${each(of, i => `<i class="${i < n ? 'on' : ''}"></i>`)}</span>`;
const left = s => `<span class="stat" ${tip('Acciones restantes')}>${pips(s.actions, Math.max(s.actions, 4), 'act')}</span>`;

// The deck of cards as its parts, the next one first. Each part hides one pandemic: the mark goes out once it has come.
function cardDeck(s) {
  const odds = flareOdds(s), text = `Pandemia entre las próximas dos cartas: ${percent(odds)}. Quedan ${s.cards.length} cartas.`;
  return `<div class="gauge" ${tip(text)}>${icon('flare')}<span class="parts">${[...s.stacks].reverse().map((n, i) => `<i class="${i || !s.flareOut ? 'armed' : ''}" style="flex:${n}">${n}</i>`).join('')}</span><b class="${odds >= 0.4 ? 'hot' : ''}">${percent(odds)}</b></div>`;
}

// The cities that may come tonight. Right after a pandemic they are few and known, and their names show.
function tonight(s) {
  const parts = infectionParts(s).filter(p => p.odds), few = parts.filter(p => p.towns.length <= 12);
  return `<div class="row between">${stat('night', `Ciudades que se infectan cada noche. Sube con cada pandemia: ${s.flaresSeen} de ${s.flares}.`, `<span class="rates">${RATES.map((n, i) => `<i class="${i === s.flaresSeen ? 'on' : ''}">${n}</i>`).join('')}</span>`)}
      ${open('cubes', 'Ciudades infectadas', 'infection', { extra: s.fallen.length })}</div>
    ${s.lull ? stat('lull', TOOLS.lull.text, '') : few.map(p => `<div class="towns" ${tip(`Cada una puede salir esta noche: ${percent(p.odds)}`)}><b>${percent(p.odds)}</b>${p.towns.map(town).join('')}</div>`).join('')}`;
}

function strains(s) {
  return `<div class="strains">${REGIONS.map((r, i) => {
    const left = cubesLeft(s, i), state = isSafe(s, i) ? 'erradicada' : s.vaccines[i] ? 'con vacuna' : 'sin vacuna';
    return `<span class="strain" style="--own:var(--r${i})" ${tip(`${r.strain}: ${state}. Quedan ${left} de ${CUBES} cubos.`)}><span class="cure ${s.vaccines[i] ? 'made' : ''}">${icon(isSafe(s, i) ? 'check' : s.vaccines[i] ? 'vial' : `strain${i}`)}</span>
      <i class="stock"><i style="width:${left / CUBES * 100}%"></i></i><b class="${left <= 6 ? 'hot' : ''}">${left}</b></span>`;
  }).join('')}</div>`;
}

const status = s => `<section class="panel status"><div class="row between">${stat('panic', `Epidemias: ${s.outbreaks} de ${MAX_OUTBREAKS}`, pips(s.outbreaks, MAX_OUTBREAKS, 'bad'), 'bad')}
    <span class="row">${open('log', 'Qué pasó', 'log')}${open('link', 'Enlaces de los jugadores', 'links')}${open('help', 'Reglas', 'rules')}</span></div>
    ${strains(s)}${cardDeck(s)}${tonight(s)}</section>`;

function player(s, p, me, aiming) {
  const now = s.phase === 'play' && p === current(s), size = handSize(p);
  const events = [...p.tools, ...(p.kept ? [p.kept] : [])].map(id => `<span class="stat" ${tip(`${TOOLS[id].name}. ${TOOLS[id].text}`)}>${icon(id)}</span>`).join('');
  const lead = s.step === 'act' && me === current(s) && me.role === 'conductor' && p !== me && s.phase === 'play';
  return `<li class="mate ${now ? 'now' : ''}" ${own(s, p)}><span class="hex" ${tip(`${ROLES[p.role].name}. ${ROLES[p.role].text}`)}>${icon(p.role)}</span>
    <div><div class="row between"><b><kbd>${s.players.indexOf(p) + 1}</kbd>${esc(p.name)}</b>${now && s.step === 'act' ? left(s) : ''}${lead ? aim('conductor', `Mover a ${p.name}`, { type: 'travel', who: p.id }, { on: aiming?.type === 'travel' && aiming.who === p.id, why: s.actions ? '' : 'No te quedan acciones.' }) : ''}</div>
    <div class="row between"><span class="soft">${TOWNS[p.town].name}</span><span class="row">${events}<span class="stat ${size > MAX_HAND ? 'bad' : 'soft'}" ${tip(`Cartas en la mano: ${size} de ${MAX_HAND}`)}>${icon('card')}${size}</span></span></div>
    ${counts(p)}</div></li>`;
}

// The six cards of the forecast, the next one first. Everybody sees them; whoever played it sets the order.
function forecast(s, me) {
  const mine = s.forecast.who === me.id;
  return `<section class="panel ask"><h2>${icon('forecast')}${TOOLS.forecast.name}</h2><ol>${s.forecast.cards.map((t, i) => `<li>${town(t)}${mine && i ? act('up', `${TOWNS[t].name} sale antes`, { type: 'raise', at: i }) : ''}</li>`).join('')}</ol>
    ${mine ? act('check', 'Dejar este orden', { type: 'arrange' }, { cls: 'go' }) : ''}</section>`;
}

export function game(s, me, aiming) {
  const mine = s.phase === 'play' && me === current(s);
  const tools = [...me.tools, ...(me.kept ? [me.kept] : [])].map(id => {
    const text = `${TOOLS[id].name}. ${TOOLS[id].text}`, action = { type: 'tool', tool: id };
    if (id === 'tent' && s.clinics.length < MAX_CLINICS) return aim(id, text, action, { on: aiming?.tool === id });
    if (id === 'tent') return open(id, text, 'moveTent');
    if (id === 'immune') return open(id, text, id, { why: s.discard.length ? '' : 'El descarte está vacío.' });
    return id === 'express' ? open(id, text, id, { on: aiming?.tool === id }) : act(id, text, action, { why: whyNot(s, me.id, action) });
  }).join('');
  const over = s.phase === 'over' && `<section class="panel over ${s.won ? 'won' : 'lost'}">${icon(s.won ? 'won' : 'lost')}<h1>${s.won ? 'Ganaron' : 'Perdieron'}</h1><p>${esc(s.log[0])}</p>
    ${me === s.players[0] ? act('again', 'Jugar otra vez', { type: 'again' }, { cls: 'go' }) : ''}</section>`;
  const spare = handSize(me) - MAX_HAND;
  return `<div class="game"><div id="board"></div>
    <div class="side west"><section class="panel"><ul>${s.players.map(p => player(s, p, me, aiming)).join('')}</ul>${open('help', 'Roles', 'roles', { cls: 'corner' })}</section></div>
    <div class="side east">${status(s)}<p class="news" ${tip('Lo último que pasó')}>${esc(s.log[0])}</p></div>
    ${s.forecast ? forecast(s, me) : spare > 0 ? `<section class="panel ask"><h2>${icon('card')}Descartá ${spare}</h2></section>`
    : aiming ? `<section class="panel ask"><h2>${icon(aiming.tool ?? (aiming.type === 'charter' ? 'fly' : 'conductor'))}Elegí una ciudad</h2>${btn('close', 'Cancelar', 'data-aim="null"')}</section>` : ''}
    ${hand(s, me, aiming)}
    ${over || `<section class="panel dock ${mine ? 'now' : ''}" ${own(s, me)}><div class="row between"><span class="stat"><i class="dot"></i><b>${TOWNS[me.town].name}</b></span>${mine && s.step === 'act' ? left(s) : ''}</div>
      <div class="deck">${actions(s, me)}</div>${tools ? `<div class="deck tools">${tools}</div>` : ''}</section>`}</div>`;
}
