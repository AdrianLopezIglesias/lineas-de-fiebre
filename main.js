// Reads the game the address points to, draws it, and sends what the player does.
import { newGame, apply, current, reachable, whyNot, RuleError } from './game.js';
import { read, readRev, write, isLocal } from './store.js';
import * as views from './views.js';
import { createBoard } from './board.js';
import { icon } from './icons.js';
import './tips.js';
import { playFilms, stopPhase } from './phase.js';

const $ = id => document.getElementById(id);
const code = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
const address = () => { const q = new URLSearchParams(location.hash.slice(1)); return { game: q.get('g'), player: q.get('p') }; };
const notice = text => { $('notice').textContent = text; };

let saved = null;
let busy = false;
let board = null;
let playing = false; // films are on screen right now
let aiming = null; // an action waiting for its city, picked on the board

// Redraws while keeping what is typed or chosen, the focus, and where the panel is scrolled.
function paint(html) {
  const fields = [...$('app').querySelectorAll('input[id], select[id]:not(#want)')].map(f => [f.id, f.value]);
  const focus = document.activeElement?.id, scroll = document.querySelector('.west')?.scrollTop;
  $('app').innerHTML = html;
  for (const [id, value] of fields) {
    const f = $(id);
    if (f && (f.tagName === 'INPUT' || [...f.options].some(o => o.value === value))) f.value = value;
  }
  if (focus) $(focus)?.focus();
  if (scroll) document.querySelector('.west')?.scrollTo(0, scroll);
}

function drawGame(s, me) {
  $('top').innerHTML = '';
  let towns = aiming ? views.targets(s, me, aiming) : [];
  if (!towns.length) {
    aiming = null;
    const all = s.phase === 'play' && me === current(s) ? reachable(s, me) : [];
    towns = all.length && !whyNot(s, me.id, { type: 'travel', town: all[0] }) ? all : [];
  }
  paint(views.game(s, me, aiming));
  board ??= createBoard(town => { const action = { type: 'travel', ...aiming, town }; aiming = null; return send(action); });
  $('board').replaceWith(board.el);
  board.update(s, me, views.menu(s, me), towns, aiming?.who ?? me.id);
  showFilms(s);
}

// Plays each film once per tab, in order. Someone who arrives late sees the first ones only if the match is still on its first day.
function showFilms(s) {
  if (playing) return;
  const place = `feverlines-seen-${address().game}`, [match, n] = (sessionStorage.getItem(place) ?? '').split(':');
  const seen = match === s.match ? Number(n) : s.day > 1 ? s.filmCount : 0, films = s.films.filter(f => f.n > seen);
  const mark = () => sessionStorage.setItem(place, `${s.match}:${s.filmCount}`);
  if (!films.length) return mark();
  playing = true;
  playFilms(films, s.players, board, stopped => {
    playing = false;
    if (stopped) return;
    mark();
    if (saved?.state.films) showFilms(saved.state);
  });
}

function draw() {
  const { game, player } = address();
  document.body.classList.remove('playing');
  if (saved?.state.phase !== 'play' && saved?.state.phase !== 'over') stopPhase();
  if (!game) { $('top').innerHTML = ''; return paint(views.home()); }
  if (!saved) { $('top').innerHTML = ''; return paint(views.missing()); }
  const s = saved.state, me = s.players.find(p => p.id === player);
  if (me && s.phase !== 'lobby') { document.body.classList.add('playing'); return drawGame(s, me); }
  $('top').innerHTML = me ? views.topbar() : '';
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
  if (e.target.id === 'join') {
    const id = code();
    if (await send({ type: 'join', id, name: $('name').value })) location.hash = `g=${address().game}&p=${id}`;
  }
});

// Copies where the browser only allows its modern way on https.
function copyOld(text, near) {
  const field = document.createElement('textarea');
  field.value = text;
  near.after(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}

function press(el) {
  aiming = null;
  send(JSON.parse(el.dataset.do));
}
// Pressing the same button again lets the action go.
function takeAim(json) {
  aiming = json === JSON.stringify(aiming) ? null : JSON.parse(json);
  draw();
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-do], [data-aim], [data-open], [data-copy], [data-close]');
  if (!el || el.getAttribute('aria-disabled')) return;
  const { open, copy } = el.dataset;
  if (el.dataset.do) { $('window').close(); press(el); }
  else if (el.dataset.aim) { $('window').close(); takeAim(el.dataset.aim); }
  else if (open) {
    const { state } = saved;
    $('window').innerHTML = views.dialog(open, state, state.players.find(p => p.id === address().player));
    $('window').showModal();
  } else if (copy) {
    try { await navigator.clipboard.writeText(copy); } catch { if (!copyOld(copy, el)) return; }
    el.innerHTML = icon('check');
  } else $('window').close();
});
$('window').addEventListener('click', e => { if (e.target === e.currentTarget) e.target.close(); });

document.addEventListener('keydown', e => { if (e.key === 'Escape' && aiming && !$('window').open) takeAim('null'); });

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

document.addEventListener('pointerover', e => board?.point(Number(e.target.closest?.('[data-city]')?.dataset.city ?? -1)));
addEventListener('hashchange', () => { stopPhase(); saved = null; aiming = null; $('window').close(); notice(''); refresh(true); });
document.addEventListener('visibilitychange', () => refresh());
setInterval(refresh, 2000);
await refresh(true);
if (isLocal && !address().game) notice('Modo de prueba: las partidas quedan solo en este navegador.');
