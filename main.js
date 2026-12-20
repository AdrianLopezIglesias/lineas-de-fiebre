// Reads the game the address points to, draws it, and sends what the player does.
import { newGame, apply, RuleError } from './game.js';
import { read, readRev, write, isLocal } from './store.js';
import * as views from './views.js';
import { createBoard } from './board.js';

const $ = id => document.getElementById(id);
const code = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
const address = () => { const q = new URLSearchParams(location.hash.slice(1)); return { game: q.get('g'), player: q.get('p') }; };
const notice = text => { $('notice').textContent = text; };

let saved = null;
let busy = false;
let board = null;

// Redraws while keeping what is typed or chosen, the focus, and where the panel is scrolled.
function paint(html) {
  const fields = [...$('app').querySelectorAll('input[id], select[id]:not(#want)')].map(f => [f.id, f.value]);
  const focus = document.activeElement?.id, scroll = document.querySelector('.column')?.scrollTop;
  $('app').innerHTML = html;
  for (const [id, value] of fields) {
    const f = $(id);
    if (f && (f.tagName === 'INPUT' || [...f.options].some(o => o.value === value))) f.value = value;
  }
  if (focus) $(focus)?.focus();
  if (scroll) document.querySelector('.column')?.scrollTo(0, scroll);
}

function drawGame(s, me) {
  $('top').innerHTML = `${views.meters(s)}<button id="show-rules">Reglas</button><button id="show-links">Enlaces</button>`;
  paint(views.game(s, me));
  board ??= createBoard(town => send({ type: 'travel', town }));
  $('board').replaceWith(board.el);
  board.update(s, me, views.menu(s, me));
}

function draw() {
  const { game, player } = address();
  document.body.classList.remove('playing');
  if (!game) { $('top').innerHTML = ''; return paint(views.home()); }
  if (!saved) { $('top').innerHTML = ''; return paint(views.missing()); }
  const s = saved.state, me = s.players.find(p => p.id === player);
  if (me && s.phase !== 'lobby') { document.body.classList.add('playing'); return drawGame(s, me); }
  $('top').innerHTML = me ? '<button id="show-links">Ver enlaces</button>' : '';
  paint(!me ? views.join(s) : views.lobby(s, me));
}

async function load() {
  const { game } = address();
  const found = game ? await read(game) : null;
  if (game !== address().game) return;
  saved = found;
  draw();
}

// Applies an action to the newest state. If someone wrote first, it reads again and retries.
async function send(action, player = address().player) {
  if (busy) return false;
  busy = true;
  const { game } = address();
  try {
    for (let tries = 0; tries < 4; tries++) {
      if (tries) saved = await read(game);
      const next = { rev: saved.rev + 1, state: apply(saved.state, player, action) };
      if (await write(game, next.rev, next.state)) { saved = next; notice(''); return true; }
    }
    throw new Error('The database refused the change');
  } catch (e) {
    if (!(e instanceof RuleError)) console.error(e);
    notice(e instanceof RuleError ? e.message : 'No se pudo guardar. Revisá tu conexión y probá de nuevo.');
    return false;
  } finally {
    busy = false;
    draw();
  }
}

async function create(name) {
  const game = code(), id = code();
  try {
    if (!await write(game, 1, apply(newGame(), '', { type: 'join', id, name }))) throw new Error('The database refused the new game');
    location.hash = `g=${game}&p=${id}`;
  } catch (e) {
    if (!(e instanceof RuleError)) console.error(e);
    notice(e instanceof RuleError ? e.message : 'No se pudo crear la partida. Probá de nuevo.');
  }
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'create') create($('name').value);
  if (e.target.id === 'travel') send({ type: 'travel', town: Number($('stop').value) });
  if (e.target.id === 'trade') send(JSON.parse($('swap').value));
  if (e.target.id === 'join') {
    const id = code();
    if (await send({ type: 'join', id, name: $('name').value })) location.hash = `g=${address().game}&p=${id}`;
  }
});

function press(el) {
  const action = JSON.parse(el.dataset.do);
  el.closest('[data-tool]')?.querySelectorAll('[data-field]').forEach(f => {
    action[f.dataset.field] = f.dataset.field === 'who' ? f.value : Number(f.value);
  });
  send(action);
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-do], [data-copy], [data-close], #show-links, #show-rules');
  if (!el) return;
  if (el.dataset.do) press(el);
  else if (el.id === 'show-links') { $('links').innerHTML = views.links(saved.state); $('links').showModal(); }
  else if (el.id === 'show-rules') { $('links').innerHTML = `${views.rules()}<button data-close>Cerrar</button>`; $('links').showModal(); }
  else if ('close' in el.dataset) $('links').close();
  else {
    try { await navigator.clipboard.writeText(el.dataset.copy); el.textContent = 'Copiado'; } catch { el.previousElementSibling.select(); }
  }
});
document.addEventListener('change', e => { if (e.target.id === 'want') send({ type: 'want', role: e.target.value }); });

let offline = false;
async function refresh(force) {
  const { game } = address();
  if (busy || document.hidden && !force) return;
  try {
    if (force || game && await readRev(game) !== (saved?.rev ?? null)) { if (!busy) await load(); }
    if (offline) notice('');
    offline = false;
  } catch (e) {
    console.error(e);
    offline = true;
    notice('No se puede leer la partida. Revisá tu conexión: se vuelve a probar solo.');
  }
}

addEventListener('hashchange', () => { $('links').close(); notice(''); refresh(true); });
document.addEventListener('visibilitychange', () => refresh());
setInterval(refresh, 2000);
await refresh(true);
if (isLocal && !address().game) notice('Modo de prueba: las partidas quedan solo en este navegador.');
