// Each screen as HTML. Buttons carry the action they send in data-do; main.js listens for them.
import { REGIONS, TOWNS } from './map.js';
import { LEVELS, ROLES, TOOLS, RATES, MAX_PLAYERS, MAX_PANIC, current, whyNot, samplesNeeded } from './game.js';
import { board } from './board.js';

export const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const options = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === chosen ? 'selected' : ''}>${esc(t)}</option>`).join('');
const strain = i => `<span class="strain" style="background:var(--r${i})"></span>${REGIONS[i].strain}`;
const act = (text, action, why = '', pressed) =>
  `<button data-do="${esc(JSON.stringify(action))}" ${why ? `disabled title="${esc(why)}"` : ''} ${pressed === undefined ? '' : `aria-pressed="${pressed}"`}>${text}</button>`;

export const home = () => `<div class="page"><section class="card main"><h1>Stop the fever together</h1>
  <p>Fever Lines is a cooperative game for up to ${MAX_PLAYERS} friends. Ride the trains, treat the towns, and make four vaccines before panic wins.</p>
  <form id="create" class="row"><input id="name" maxlength="16" required aria-label="Your name" placeholder="Your name" autocomplete="off"><button>Create game</button></form></section>
  ${rules()}</div>`;

const rules = () => `<section class="card"><h2>How to play</h2><ul class="list">
  <li>You win when all four vaccines are made. You lose when panic reaches ${MAX_PANIC} or the days run out.</li>
  <li>On your turn you have four actions: travel, treat, take a sample, trade, build a clinic or make a vaccine.</li>
  <li>Samples come from towns with fever, one each turn. Five of one strain make a vaccine, in any clinic.</li>
  <li>Each turn ends with a night, and fever rises in some towns. A town at 3 boils over: its neighbours rise and panic grows.</li>
  <li>With a vaccine, one treatment clears a town. A region with a vaccine and no fever is safe for good.</li>
  <li>Trains also run straight from any clinic to any other. Tools cost no action.</li></ul></section>`;

const people = s => `<ul class="list">${s.players.map(p => `<li class="row between"><span>${esc(p.name)}</span><a href="${linkOf(p)}">Continue as ${esc(p.name)}</a></li>`).join('')}</ul>`;
const gameId = () => new URLSearchParams(location.hash.slice(1)).get('g');
const linkOf = p => `${location.href.split('#')[0]}#g=${gameId()}${p ? `&p=${p.id}` : ''}`;

export const join = s => `<div class="page">
  ${s.phase === 'lobby' && s.players.length < MAX_PLAYERS ? `<section class="card main"><h1>Join the game</h1>
  <form id="join" class="row"><input id="name" maxlength="16" required aria-label="Your name" placeholder="Your name" autocomplete="off"><button>Join game</button></form></section>`
    : `<section class="card main"><h1>${s.phase === 'lobby' ? 'This game is full' : 'This game has started'}</h1><p>Only its players can go on.</p></section>`}
  <section class="card"><h2>Already playing?</h2>${people(s)}</section></div>`;

export const missing = () => `<div class="page"><section class="card main"><h1>Game not found</h1><p>Check the link, or start a new game.</p><p><a href="./">Create a game</a></p></section></div>`;

const linkRow = (title, p) => `<li class="row"><span>${title}</span><input readonly aria-label="${title}" value="${esc(linkOf(p))}"><button data-copy="${esc(linkOf(p))}">Copy</button></li>`;
export const links = s => `<h2>Links</h2><ul class="list">${s.phase === 'lobby' ? linkRow('Invite friends') : ''}
  ${s.players.map(p => linkRow(esc(p.name), p)).join('')}</ul><p class="soft">A player's link is their login. Open it on any device to go on as that player.</p>
  <button data-close>Close</button>`;

export function lobby(s, me) {
  const host = me === s.players[0], picking = s.roleMode === 'pick';
  const toggles = (key, list) => `<div class="row">${list.map(([v, t]) => act(t, { type: 'setup', [key]: v }, host ? '' : 'Only the host changes the setup.', s[key] === v)).join('')}</div>`;
  const role = p => {
    if (!picking) return '<span class="soft">Random role</span>';
    if (p !== me) return `<span class="soft">${p.wants ? ROLES[p.wants].name : 'Random role'}</span>`;
    const free = Object.entries(ROLES).filter(([r]) => !s.players.some(o => o !== me && o.wants === r));
    return `<select id="want" aria-label="Your role">${options([['', 'Random role'], ...free.map(([r, x]) => [r, x.name])], p.wants)}</select>`;
  };
  const level = LEVELS[s.level];
  return `<div class="page"><section class="card main"><h1>Lobby</h1>
    <ul class="list">${s.players.map(p => `<li class="row between"><b>${esc(p.name)}${p === me ? ' (you)' : ''}</b>${role(p)}
      ${host && p !== me ? act('Remove', { type: 'remove', id: p.id }) : ''}</li>`).join('')}</ul>
    <p class="soft">${s.players.length} of ${MAX_PLAYERS} players.</p>
    ${host ? act('Start game', { type: 'start' }) : `<p>Waiting for ${esc(s.players[0].name)} to start.</p>`}</section>
    <section class="card"><h2>Setup</h2>
      ${toggles('roleMode', [['random', 'Random roles'], ['pick', 'Players choose']])}
      ${toggles('level', Object.entries(LEVELS).map(([v, l]) => [v, l.name]))}
      <p class="soft">${level.name}: ${level.days} days and ${level.flares} flares.</p></section>
    <section class="card"><ul class="list">${linkRow('Invite friends')}${linkRow('Your link', me)}</ul></section>
    ${picking ? `<section class="card"><h2>Roles</h2><ul class="list">${Object.values(ROLES).map(r => `<li><b>${r.name}.</b> ${r.text}</li>`).join('')}</ul></section>` : ''}
    ${rules()}</div>`;
}

function trades(s, me) {
  const list = [];
  for (const o of s.players) for (const i of REGIONS.keys()) for (const [from, to] of [[me, o], [o, me]]) {
    const action = { type: 'trade', from: from.id, to: to.id, region: i };
    if (o !== me && !whyNot(s, me.id, action)) list.push([JSON.stringify(action), from === me ? `Give ${REGIONS[i].strain} to ${o.name}` : `Take ${REGIONS[i].strain} from ${o.name}`]);
  }
  return list;
}

function tool(s, me, id, n) {
  const mine = s.phase === 'play' && me === current(s);
  const field = id === 'express' ? `<select data-field="who" id="who${n}" aria-label="Player">${options(s.players.map(p => [p.id, p.name]))}</select>
      <select data-field="town" id="town${n}" aria-label="Town">${options(TOWNS.map((t, i) => [i, t.name]).sort((a, b) => a[1].localeCompare(b[1])))}</select>`
    : id === 'relief' ? `<select data-field="region" id="region${n}" aria-label="Region">${options(REGIONS.map((r, i) => [i, r.name]))}</select>` : '';
  const why = !mine ? 'It is not your turn.' : field ? '' : whyNot(s, me.id, { type: 'tool', tool: id });
  return `<li class="row between" data-tool><span><b>${TOOLS[id].name}.</b> ${TOOLS[id].text}</span>${field}${act('Use', { type: 'tool', tool: id }, why)}</li>`;
}

function turn(s, me) {
  if (s.phase === 'over') {
    return `<section class="card main"><h1>${s.won ? 'You won' : 'You lost'}</h1><p>${esc(s.log[0])}</p>
      ${me === s.players[0] ? act('Play again', { type: 'again' }) : `<p>${esc(s.players[0].name)} can start another game.</p>`}</section>`;
  }
  const now = current(s);
  if (me !== now) return `<section class="card main"><h1>${esc(now.name)}'s turn</h1><p>${s.actions} actions left, in ${TOWNS[now.town].name}.</p></section>`;
  const can = (text, action) => act(text, action, whyNot(s, me.id, action));
  const swaps = trades(s, me);
  const ready = REGIONS.map((_, i) => i).filter(i => !s.vaccines[i] && me.samples[i] >= samplesNeeded(me));
  return `<section class="card main"><h1>Your turn</h1>
    <p>${s.actions} actions left, in ${TOWNS[me.town].name}. Tap a town with a thick ring to travel.</p>
    <div class="actions">${can('Treat fever', { type: 'treat' })}${can('Take sample', { type: 'sample' })}${can('Build clinic', { type: 'build' })}${act('End turn', { type: 'endTurn' })}</div>
    ${ready.map(i => can(`Make ${REGIONS[i].strain} vaccine`, { type: 'vaccine', region: i })).join('')}
    ${swaps.length ? `<form id="trade" class="row"><select id="swap" aria-label="Trade">${options(swaps)}</select><button>Trade</button></form>` : ''}</section>`;
}

const samples = p => `<div class="samples">${p.samples.map((n, i) => `<span>${strain(i)} ${n}</span>`).join('')}</div>`;

export function game(s, me) {
  const others = s.players.filter(p => p !== me);
  return `<div class="game"><div class="column">
    <section class="card meters"><span>Day <b>${s.day}</b> of ${s.days}</span><span>Panic <b class="${s.panic > 4 ? 'bad' : ''}">${s.panic}</b> of ${MAX_PANIC}</span>
      <span>Towns rising each night: <b>${s.lull ? 0 : RATES[s.flaresSeen]}</b></span>
      ${REGIONS.map((_, i) => `<span>${strain(i)}: <b>${s.vaccines[i] ? 'vaccine made' : 'no vaccine'}</b></span>`).join('')}</section>
    <div class="map">${board(s, me)}</div>
    <section class="card"><h2>What happened</h2><ul>${s.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section></div>
    <div class="column">${turn(s, me)}
    <section class="card"><h2>${ROLES[me.role].name}</h2><p>${ROLES[me.role].text}</p>${samples(me)}
      ${me.tools.length ? `<ul class="list">${me.tools.map((t, n) => tool(s, me, t, n)).join('')}</ul>` : ''}</section>
    ${others.length ? `<section class="card"><h2>Team</h2><ul class="list">${others.map(p => `<li><b>${esc(p.name)}</b>, ${ROLES[p.role].name}, in ${TOWNS[p.town].name}
      <p class="soft">${ROLES[p.role].text}</p>${samples(p)}</li>`).join('')}</ul></section>` : ''}
    ${rules()}</div></div>`;
}
