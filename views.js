// Each screen as HTML. Buttons carry the action they send in data-do; main.js listens for them.
import { REGIONS, TOWNS } from './map.js';
import { LEVELS, ROLES, TOOLS, RATES, MAX_PLAYERS, MAX_PANIC, current, whyNot, reachable, samplesNeeded } from './game.js';
import { PAWN_COLORS } from './board.js';

export const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === chosen ? 'selected' : ''}>${esc(t)}</option>`).join('');
const strain = i => `<span class="strain" style="background:var(--r${i})"></span>${REGIONS[i].strain}`;
const act = (text, action, why = '', pressed) =>
  `<button data-do="${esc(JSON.stringify(action))}" ${why ? `disabled title="${esc(why)}"` : ''} ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${text}</button>`;

export const home = () => `<div class="page"><section class="card main"><h1>Frenen la fiebre en equipo</h1>
  <p>Un juego cooperativo para hasta ${MAX_PLAYERS} amigos. Viajen en tren, traten los pueblos y hagan cuatro vacunas antes de que gane el pánico.</p>
  <form id="create" class="row"><input id="name" maxlength="16" required aria-label="Tu nombre" placeholder="Tu nombre" autocomplete="off"><button>Crear partida</button></form></section>
  ${rules()}</div>`;

export const rules = () => `<section class="card"><h2>Cómo se juega</h2><ul class="list">
  <li>Ganan cuando están hechas las cuatro vacunas. Pierden si el pánico llega a ${MAX_PANIC} o se acaban los días.</li>
  <li>En tu turno tenés cuatro acciones: viajar, tratar, tomar una muestra, intercambiar, construir una clínica (cuesta dos) o hacer una vacuna.</li>
  <li>Las muestras salen de pueblos con fiebre, una por turno. Con cinco de una cepa se hace su vacuna, en cualquier clínica.</li>
  <li>Cada turno termina con una noche, y la fiebre sube en algunos pueblos. Si un pueblo en 3 vuelve a subir, se desborda: suben sus vecinos y crece el pánico.</li>
  <li>Con la vacuna, un solo tratamiento limpia un pueblo. Una región con vacuna y sin fiebre queda a salvo para siempre.</li>
  <li>También hay trenes directos de una clínica a otra. Las herramientas no gastan acciones.</li></ul></section>`;

const people = s => `<ul class="list">${s.players.map(p => `<li class="row between"><span>${esc(p.name)}</span><a href="${linkOf(p)}">Seguir como ${esc(p.name)}</a></li>`).join('')}</ul>`;
const gameId = () => new URLSearchParams(location.hash.slice(1)).get('g');
const linkOf = p => `${location.href.split('#')[0]}#g=${gameId()}${p ? `&p=${p.id}` : ''}`;

export const join = s => `<div class="page">
  ${s.phase === 'lobby' && s.players.length < MAX_PLAYERS ? `<section class="card main"><h1>Unirse a la partida</h1>
  <form id="join" class="row"><input id="name" maxlength="16" required aria-label="Tu nombre" placeholder="Tu nombre" autocomplete="off"><button>Unirme</button></form></section>`
    : `<section class="card main"><h1>${s.phase === 'lobby' ? 'La partida está completa' : 'La partida ya empezó'}</h1><p>Solo pueden seguir sus jugadores.</p></section>`}
  <section class="card"><h2>¿Ya estás jugando?</h2>${people(s)}</section></div>`;

export const missing = () => `<div class="page"><section class="card main"><h1>No se encontró la partida</h1><p>Revisá el enlace o empezá una partida nueva.</p><p><a href="./">Crear una partida</a></p></section></div>`;

const linkRow = (title, p) => `<li class="row"><span>${title}</span><input readonly aria-label="${title}" value="${esc(linkOf(p))}"><button data-copy="${esc(linkOf(p))}">Copiar</button></li>`;
export const links = s => `<h2>Enlaces</h2><ul class="list">${s.phase === 'lobby' ? linkRow('Invitar amigos') : ''}
  ${s.players.map(p => linkRow(esc(p.name), p)).join('')}</ul><p class="soft">El enlace de cada jugador es su entrada: abrilo en cualquier dispositivo para seguir como ese jugador.</p>
  <button data-close>Cerrar</button>`;

export function lobby(s, me) {
  const host = me === s.players[0], picking = s.roleMode === 'pick';
  const toggles = (key, list) => `<div class="row">${list.map(([v, t]) => act(t, { type: 'setup', [key]: v }, host ? '' : 'Solo quien creó la partida cambia la configuración.', s[key] === v)).join('')}</div>`;
  const role = p => {
    if (!picking) return '<span class="soft">Rol al azar</span>';
    if (p !== me) return `<span class="soft">${p.wants ? ROLES[p.wants].name : 'Rol al azar'}</span>`;
    const free = Object.entries(ROLES).filter(([r]) => !s.players.some(o => o !== me && o.wants === r));
    return `<select id="want" aria-label="Tu rol">${options([['', 'Rol al azar'], ...free.map(([r, x]) => [r, x.name])], p.wants)}</select>`;
  };
  const level = LEVELS[s.level];
  return `<div class="page"><section class="card main"><h1>Sala de espera</h1>
    <ul class="list">${s.players.map(p => `<li class="row between"><b>${esc(p.name)}${p === me ? ' (vos)' : ''}</b>${role(p)}
      ${host && p !== me ? act('Quitar', { type: 'remove', id: p.id }) : ''}</li>`).join('')}</ul>
    <p class="soft">${s.players.length} de ${MAX_PLAYERS} jugadores.</p>
    ${host ? act('Empezar partida', { type: 'start' }) : `<p>Esperando a que ${esc(s.players[0].name)} empiece la partida.</p>`}</section>
    <section class="card"><h2>Configuración</h2>
      ${toggles('roleMode', [['random', 'Roles al azar'], ['pick', 'Cada uno elige']])}
      ${toggles('level', Object.entries(LEVELS).map(([v, l]) => [v, l.name]))}
      <p class="soft">${level.name}: ${level.days} días y ${level.flares} brotes.</p></section>
    <section class="card"><ul class="list">${linkRow('Invitar amigos')}${linkRow('Tu enlace', me)}</ul></section>
    ${picking ? `<section class="card"><h2>Roles</h2><ul class="list">${Object.values(ROLES).map(r => `<li><b>${r.name}.</b> ${r.text}</li>`).join('')}</ul></section>` : ''}
    ${rules()}</div>`;
}

function trades(s, me) {
  const list = [];
  for (const o of s.players) for (const i of REGIONS.keys()) for (const [from, to] of [[me, o], [o, me]]) {
    const action = { type: 'trade', from: from.id, to: to.id, region: i };
    if (o !== me && !whyNot(s, me.id, action)) list.push([JSON.stringify(action), from === me ? `Dar ${REGIONS[i].strain} a ${o.name}` : `Recibir ${REGIONS[i].strain} de ${o.name}`]);
  }
  return list;
}

function tool(s, me, id, n) {
  const mine = s.phase === 'play' && me === current(s);
  const field = id === 'express' ? `<select data-field="who" id="who${n}" aria-label="Jugador">${options(s.players.map(p => [p.id, p.name]))}</select>
      <select data-field="town" id="town${n}" aria-label="Pueblo">${options(TOWNS.map((t, i) => [i, t.name]).sort((a, b) => a[1].localeCompare(b[1])))}</select>`
    : id === 'relief' ? `<select data-field="region" id="region${n}" aria-label="Región">${options(REGIONS.map((r, i) => [i, r.name]))}</select>` : '';
  const why = !mine ? 'No es tu turno.' : field ? '' : whyNot(s, me.id, { type: 'tool', tool: id });
  return `<li class="row between" data-tool><span><b>${TOOLS[id].name}.</b> ${TOOLS[id].text}</span>${field}${act('Usar', { type: 'tool', tool: id }, why)}</li>`;
}

function turn(s, me) {
  if (s.phase === 'over') {
    return `<section class="card main"><h1>${s.won ? 'Ganaron' : 'Perdieron'}</h1><p>${esc(s.log[0])}</p>
      ${me === s.players[0] ? act('Jugar otra vez', { type: 'again' }) : `<p>${esc(s.players[0].name)} puede empezar otra partida.</p>`}</section>`;
  }
  const now = current(s);
  if (me !== now) return `<section class="card main"><h1>Turno de ${esc(now.name)}</h1><p>Acciones restantes: ${s.actions}. Está en ${TOWNS[now.town].name}.</p></section>`;
  const can = (text, action) => act(text, action, whyNot(s, me.id, action));
  const swaps = trades(s, me);
  const ready = REGIONS.map((_, i) => i).filter(i => !s.vaccines[i] && me.samples[i] >= samplesNeeded(me));
  return `<section class="card main"><h1>Tu turno</h1>
    <p>Acciones restantes: ${s.actions}. Estás en ${TOWNS[me.town].name}. Arrastrá tu ficha a un pueblo con aro amarillo, o tocala para ver qué podés hacer.</p>
    ${s.actions ? `<form id="travel" class="row"><select id="stop" aria-label="Pueblo">${options(reachable(s, me).map(t => [t, TOWNS[t].name]))}</select><button>Viajar</button></form>` : ''}
    <div class="actions">${can('Tratar fiebre', { type: 'treat' })}${can('Tomar muestra', { type: 'sample' })}${can('Construir clínica', { type: 'build' })}${act('Terminar turno', { type: 'endTurn' })}</div>
    ${ready.map(i => can(`Hacer vacuna de ${REGIONS[i].strain}`, { type: 'vaccine', region: i })).join('')}
    ${swaps.length ? `<form id="trade" class="row"><select id="swap" aria-label="Intercambio">${options(swaps)}</select><button>Intercambiar</button></form>` : ''}</section>`;
}

const samples = p => `<div class="samples">${p.samples.map((n, i) => `<span>${strain(i)} ${n}</span>`).join('')}</div>`;

// What the player can do where they stand, shown beside their piece.
export function menu(s, me) {
  if (s.phase !== 'play' || me !== current(s)) return '';
  const { region } = TOWNS[me.town];
  const can = [['Tratar fiebre', { type: 'treat' }], ['Tomar muestra', { type: 'sample' }], ['Construir clínica', { type: 'build' }],
    ...REGIONS.map((r, i) => [`Hacer vacuna de ${r.strain}`, { type: 'vaccine', region: i }]),
    ...trades(s, me).map(([action, text]) => [esc(text), JSON.parse(action)])].filter(([, action]) => !whyNot(s, me.id, action));
  return `<b>${TOWNS[me.town].name}, ${REGIONS[region].name}</b><span>Acciones restantes: ${s.actions}</span>
    ${can.map(([text, action]) => act(text, action)).join('')}${act('Terminar turno', { type: 'endTurn' })}`;
}

export const meters = s => `<span>Día <b>${s.day}</b> de ${s.days}</span><span>Pánico <b class="${s.panic > 4 ? 'bad' : ''}">${s.panic}</b> de ${MAX_PANIC}</span>
  <span>Suben por noche: <b>${s.lull ? 0 : RATES[s.flaresSeen]}</b></span><span>Vacunas:</span>
  ${REGIONS.map((_, i) => `<span>${strain(i)} <b>${s.vaccines[i] ? 'hecha' : 'falta'}</b></span>`).join('')}`;

const pawn = (s, p) => `<span class="strain" style="background:${PAWN_COLORS[s.players.indexOf(p)]}"></span>`;

export function game(s, me) {
  const others = s.players.filter(p => p !== me);
  return `<div class="game"><div id="board"></div>
    <div class="column">${turn(s, me)}
    <section class="card"><h2>${pawn(s, me)}${ROLES[me.role].name}</h2><p>${ROLES[me.role].text}</p>${samples(me)}
      ${me.tools.length ? `<ul class="list">${me.tools.map((t, n) => tool(s, me, t, n)).join('')}</ul>` : ''}</section>
    ${others.length ? `<section class="card"><h2>Equipo</h2><ul class="list">${others.map(p => `<li>${pawn(s, p)}<b>${esc(p.name)}</b>, ${ROLES[p.role].name}, en ${TOWNS[p.town].name}
      <p class="soft">${ROLES[p.role].text}</p>${samples(p)}</li>`).join('')}</ul></section>` : ''}
    <section class="card"><h2>Qué pasó</h2><ul>${s.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section></div></div>`;
}
