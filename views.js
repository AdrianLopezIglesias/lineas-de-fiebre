// Each screen as HTML. Icons speak and data-tip explains them; data-do carries the action a button sends,
// data-open the dialog it opens. main.js listens for both.
import { REGIONS, TOWNS } from './map.js';
import { LEVELS, ROLES, TOOLS, RATES, MAX_PLAYERS, MAX_PANIC, current, whyNot, cardsNeeded, cardsOf } from './game.js';
import { icon } from './icons.js';

export const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const each = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const tip = text => `data-tip="${esc(text)}" aria-label="${esc(text)}"`;

// A button that is only an icon. With why, it is off, and its tooltip says the reason.
function btn(name, text, attrs, { why = '', on, extra = '', cls = '' } = {}) {
  return `<button type="button" class="${cls}" ${attrs} ${tip(why ? `${text}. ${why}` : text)} ${why ? 'aria-disabled="true"' : ''} ${on === undefined ? '' : `aria-pressed="${on}"`}>${icon(name)}${extra}</button>`;
}
const act = (name, text, action, more) => btn(name, text, `data-do="${esc(JSON.stringify(action))}"`, more);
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
      <div class="row">${Object.entries(LEVELS).map(([v, l], i) => set('level', v, 'flare', `${l.name}: ${l.days} días, ${l.flares} brotes`, each(i, () => icon('flare')))).join('')}</div></div>
      ${picking ? `<div class="roles">${Object.entries(ROLES).map(([id, r]) => {
    const other = s.players.find(p => p !== me && p.wants === id);
    return act(id, `${r.name}. ${r.text}`, { type: 'want', role: me.wants === id ? '' : id }, { why: other ? `Lo eligió ${other.name}.` : '', on: me.wants === id });
  }).join('')}</div>` : ''}</section></div>`;
}

const FIRST = [['panic', `Pierden si el pánico llega a ${MAX_PANIC} o se acaban los días.`], ['won', 'Ganan con las cuatro vacunas hechas.']];
const RULES = [
  ...FIRST,
  ['treat', 'Tratar baja la fiebre en uno. Con la vacuna, la limpia toda.'],
  ['card', 'Tomar la carta de tu ciudad, si tiene fiebre. Una por turno. Al terminar el turno sale otra del mazo.'],
  ['fly', 'Gastar una carta para volar a su ciudad.'],
  ['vial', 'Hacer una vacuna: cinco cartas del mismo color, en una clínica.'],
  ['clinic', 'Construir una clínica cuesta dos acciones. Hay trenes directos entre clínicas.'],
  ['trade', 'Intercambiar una carta, en la misma ciudad.'],
  ['night', 'Cada turno termina con una noche: la fiebre sube en algunas ciudades.'],
  ['flare', 'Una ciudad con tres que vuelve a subir se desborda a sus vecinas y suma pánico.'],
  ['check', 'Una región con vacuna y sin fiebre queda a salvo para siempre.'],
];

function trades(s, me) {
  return s.players.filter(o => o !== me).map(o => [o, [[me, o], [o, me]].flatMap(([from, to]) => from.cards.map(card => {
    const action = { type: 'trade', from: from.id, to: to.id, card };
    return whyNot(s, me.id, action) ? null : { action, card, gives: from === me, text: from === me ? `Dar ${TOWNS[card].name} a ${o.name}` : `Recibir ${TOWNS[card].name} de ${o.name}` };
  })).filter(Boolean)]).filter(([, list]) => list.length);
}

const people = s => s.players.map((p, i) => `<label class="player" ${own(s, p)} ${tip(p.name)}><input type="radio" name="who" data-field="who" value="${p.id}" ${i ? '' : 'checked'}><i class="dot"></i>${esc(p.name)}</label>`).join('');
const DIALOGS = {
  rules: () => `<h2>Reglas</h2><ul class="list">${RULES.map(([name, text]) => `<li class="rule">${icon(name)}${text}</li>`).join('')}</ul>`,
  roles: s => `<h2>Roles</h2><ul class="list">${s.players.map(p => `<li class="rule" ${own(s, p)}>${icon(p.role)}<span><b>${ROLES[p.role].name}.</b> ${ROLES[p.role].text}</span></li>`).join('')}</ul>`,
  log: s => `<h2>Qué pasó</h2><ul class="list">${s.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`,
  links: s => `<h2>Enlaces</h2><ul class="list">${s.phase === 'lobby' ? `<li class="player">${icon('people')}<span class="grow">Invitación</span>${copy('Copiar la invitación')}</li>` : ''}
    ${s.players.map(p => `<li class="player" ${own(s, p)}><i class="dot"></i><span>${esc(p.name)}</span><input readonly aria-label="Enlace de ${esc(p.name)}" value="${esc(linkOf(p))}">${copy(`Copiar el enlace de ${p.name}`, p)}</li>`).join('')}</ul>`,
  trade: (s, me) => `<h2>Intercambiar</h2><ul class="list">${trades(s, me).map(([o, list]) => `<li class="player" ${own(s, o)}><i class="dot"></i><span class="grow">${esc(o.name)}</span>
    </li><li class="row">${list.map(t => act(`strain${TOWNS[t.card].region}`, t.text, t.action, { extra: `${TOWNS[t.card].name} ${t.gives ? '↑' : '↓'}`, cls: `r${TOWNS[t.card].region}` })).join('')}</li>`).join('')}</ul>`,
  express: s => `<h2>${TOOLS.express.name}</h2><div data-tool class="row">${people(s)}<select data-field="town" aria-label="Ciudad">${TOWNS.map((t, i) => [t.name, i]).sort((a, b) => a[0].localeCompare(b[0])).map(([n, i]) => `<option value="${i}">${n}</option>`).join('')}</select>
    ${act('express', 'Viajar', { type: 'tool', tool: 'express' }, { cls: 'go' })}</div>`,
  relief: () => `<h2>${TOOLS.relief.name}</h2><div class="row">${REGIONS.map((r, i) => act(`strain${i}`, r.name, { type: 'tool', tool: 'relief', region: i }, { cls: `r${i}`, extra: r.name })).join('')}</div>`,
};
export const dialog = (name, s, me) => `<button type="button" class="shut" data-close ${tip('Cerrar')}>${icon('close')}</button>${DIALOGS[name](s, me)}`;

// What the player can do where they stand: the same buttons sit in the panel and beside the piece.
function actions(s, me, onlyReady) {
  const ready = REGIONS.map((_, i) => i).filter(i => !s.vaccines[i] && cardsOf(me, i).length >= cardsNeeded(me));
  const can = (name, text, action, more) => ({ why: whyNot(s, me.id, action), draw: why => act(name, text, action, { why, ...more }) });
  const swaps = s.phase === 'play' && me === current(s) && trades(s, me).length;
  return [
    can('treat', 'Tratar la fiebre', { type: 'treat' }),
    can('card', 'Tomar la carta de esta ciudad', { type: 'sample' }),
    can('clinic', 'Construir una clínica', { type: 'build' }),
    { why: swaps ? '' : 'Nadie cerca tiene con qué.', draw: why => open('trade', 'Intercambiar cartas', 'trade', { why }) },
    ...(ready.length ? ready : [0]).map(i => can('vial', ready.length ? `Hacer la vacuna de ${REGIONS[i].strain}` : 'Hacer una vacuna', { type: 'vaccine', region: i }, ready.length ? { cls: `r${i}` } : {})),
    can('end', 'Terminar el turno', { type: 'endTurn' }, { cls: 'go' }),
  ].filter(a => !onlyReady || !a.why).map(a => a.draw(a.why)).join('');
}
export const menu = (s, me) => (s.phase === 'play' && me === current(s) ? actions(s, me, true) : '');

const counts = p => `<div class="row">${REGIONS.map((r, i) => strain(i, `Cartas de ${r.strain}: ${cardsOf(p, i).map(t => TOWNS[t].name).join(', ') || 'ninguna'}`, cardsOf(p, i).length)).join('')}</div>`;

// A city card: its region's color and symbol, and the city's name.
const face = t => `${icon(`strain${TOWNS[t].region}`)}<span>${TOWNS[t].name}</span>`;
export const cityCard = t => `<div class="city" style="--own:var(--r${TOWNS[t].region})">${face(t)}</div>`;
function hand(s, me) {
  const cards = [...me.cards].sort((a, b) => TOWNS[a].region - TOWNS[b].region);
  return `<div class="hand">${cards.map(t => {
    const why = whyNot(s, me.id, { type: 'fly', card: t }), text = `${TOWNS[t].name}. ${why || 'Volar hasta ahí gasta la carta.'}`;
    return `<button type="button" class="city" data-city="${t}" data-do='${JSON.stringify({ type: 'fly', card: t })}' ${tip(text)} ${why ? 'aria-disabled="true"' : ''} style="--own:var(--r${TOWNS[t].region})">${face(t)}</button>`;
  }).join('')}</div>`;
}
const pips = (n, of, cls) => `<span class="pips ${cls}">${each(of, i => `<i class="${i < n ? 'on' : ''}"></i>`)}</span>`;
const left = s => `<span class="stat" ${tip('Acciones restantes')}>${pips(s.actions, Math.max(s.actions, 4), 'act')}</span>`;

function status(s) {
  return `<section class="panel status"><div class="row between">
      ${stat('day', 'Día', `<b>${s.day}</b>/${s.days}`)}${stat('night', 'Ciudades que suben cada noche', `<b>${s.lull ? 0 : RATES[s.flaresSeen]}</b>`)}
      ${open('log', 'Qué pasó', 'log')}${open('link', 'Enlaces de los jugadores', 'links')}${open('help', 'Reglas', 'rules')}</div>
    <div class="row between">${stat('panic', `Pánico: ${s.panic} de ${MAX_PANIC}`, pips(s.panic, MAX_PANIC, 'bad'), 'bad')}
      <span class="row">${REGIONS.map((r, i) => `<span class="cure ${s.vaccines[i] ? 'made' : ''}" style="color:var(--r${i})" ${tip(`Vacuna de ${r.strain}: ${s.vaccines[i] ? 'hecha' : 'falta'}`)}>${icon(s.vaccines[i] ? 'check' : `strain${i}`)}</span>`).join('')}</span></div></section>`;
}

function player(s, p) {
  const now = s.phase === 'play' && p === current(s);
  return `<li class="mate ${now ? 'now' : ''}" ${own(s, p)}><span class="hex" ${tip(`${ROLES[p.role].name}. ${ROLES[p.role].text}`)}>${icon(p.role)}</span>
    <div><div class="row between"><b>${esc(p.name)}</b>${now ? left(s) : `<span class="soft">${TOWNS[p.town].name}</span>`}</div>${counts(p)}</div></li>`;
}

export function game(s, me) {
  const mine = s.phase === 'play' && me === current(s);
  const tools = me.tools.map(id => {
    const text = `${TOOLS[id].name}. ${TOOLS[id].text}`, pick = DIALOGS[id];
    const why = !mine ? 'No es tu turno.' : pick ? '' : whyNot(s, me.id, { type: 'tool', tool: id });
    return pick ? open(id, text, id, { why }) : act(id, text, { type: 'tool', tool: id }, { why });
  }).join('');
  const over = s.phase === 'over' && `<section class="panel over ${s.won ? 'won' : 'lost'}">${icon(s.won ? 'won' : 'lost')}<h1>${s.won ? 'Ganaron' : 'Perdieron'}</h1><p>${esc(s.log[0])}</p>
    ${me === s.players[0] ? act('again', 'Jugar otra vez', { type: 'again' }, { cls: 'go' }) : ''}</section>`;
  return `<div class="game"><div id="board"></div>
    <div class="side west"><section class="panel"><ul>${s.players.map(p => player(s, p)).join('')}</ul>${open('help', 'Roles', 'roles', { cls: 'corner' })}</section></div>
    <div class="side east">${status(s)}<p class="news" ${tip('Lo último que pasó')}>${esc(s.log[0])}</p></div>
    ${hand(s, me)}
    ${over || `<section class="panel dock ${mine ? 'now' : ''}" ${own(s, me)}><div class="row between"><span class="stat"><i class="dot"></i><b>${TOWNS[me.town].name}</b></span>${mine ? left(s) : ''}</div>
      <div class="deck">${actions(s, me)}</div>${tools ? `<div class="deck tools">${tools}</div>` : ''}</section>`}</div>`;
}
