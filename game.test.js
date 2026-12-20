import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWNS, NEAR, LINKS } from './map.js';
import { newGame, apply, whyNot, current, reachable, grow, ROLES } from './game.js';

const seeded = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

function started(names, { seed = 1, ...setup } = {}) {
  const rng = seeded(seed);
  let s = names.reduce((g, name) => apply(g, '', { type: 'join', id: name, name }), newGame());
  s = apply(s, names[0], { type: 'setup', ...setup });
  return apply(s, names[0], { type: 'start' }, rng);
}

test('every line joins two towns and every town can be reached', () => {
  assert.ok(LINKS.every(l => l.every(i => TOWNS[i])));
  const seen = new Set([0]);
  for (const t of seen) NEAR[t].forEach(n => seen.add(n));
  assert.equal(seen.size, 48);
});

test('the lobby takes six players, only the host starts, and roles differ', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const lobby = names.reduce((g, name) => apply(g, '', { type: 'join', id: name, name }), newGame());
  assert.equal(whyNot(lobby, '', { type: 'join', id: 'g', name: 'g' }), 'La partida está completa.');
  assert.ok(whyNot(lobby, 'b', { type: 'start' }));
  assert.equal(new Set(apply(lobby, 'a', { type: 'start' }).players.map(p => p.role)).size, 6);
});

test('a picked role is kept and nobody else can have it', () => {
  let s = ['a', 'b'].reduce((g, name) => apply(g, '', { type: 'join', id: name, name }), newGame());
  s = apply(s, 'a', { type: 'setup', roleMode: 'pick' });
  s = apply(s, 'b', { type: 'want', role: 'mason' });
  assert.ok(whyNot(s, 'a', { type: 'want', role: 'mason' }));
  s = apply(s, 'a', { type: 'start' });
  assert.equal(s.players[1].role, 'mason');
  assert.ok(ROLES[s.players[0].role] && s.players[0].role !== 'mason');
});

test('only the current player acts, and travel follows the lines', () => {
  const s = started(['a', 'b']);
  assert.equal(whyNot(s, 'b', { type: 'endTurn' }), 'No es tu turno.');
  assert.ok(whyNot(s, 'a', { type: 'travel', town: TOWNS.findIndex(t => t.name === 'Montevideo') }));
  const next = apply(s, 'a', { type: 'travel', town: reachable(s, s.players[0])[0] });
  assert.equal(next.actions, s.actions - 1);
  assert.equal(current(apply(next, 'a', { type: 'endTurn' })).id, 'b');
});

test('fever over 3 spreads to the neighbours and raises panic', () => {
  const s = started(['a']);
  const cards = s.players[0].cards.length;
  Object.assign(s, { fever: s.fever.map(() => 0), flareDays: [], deck: [5, 14], flaresSeen: 0 });
  s.players[0].role = 'mason';
  s.fever[14] = 3;
  const next = apply(s, 'a', { type: 'endTurn' });
  assert.equal(next.panic, 1);
  assert.equal(next.players[0].cards.length, cards + 1);
  assert.deepEqual(next.night.steps.filter(x => x.kind === 'boil').map(x => x.town), [14]);
  const shown = [...next.night.before];
  next.night.steps.forEach(x => { shown[x.town] = x.level; });
  assert.deepEqual(shown, next.fever);
  NEAR[14].forEach(t => assert.equal(next.fever[t], 1));
});

test('the fourth vaccine wins the game, and the host can play again', () => {
  let s = started(['a', 'b']);
  s.vaccines = [true, true, true, false];
  s.players[0].cards = TOWNS.map((_, i) => i).filter(i => TOWNS[i].region === 3).slice(0, 5);
  s = apply(s, 'a', { type: 'vaccine', region: 3 });
  assert.equal(s.phase, 'over');
  assert.ok(s.won);
  assert.equal(apply(s, 'a', { type: 'again' }).players.length, 2);
});

test('a game from the smaller map gets the new towns', () => {
  const s = started(['a']);
  const old = { ...s, fever: s.fever.slice(0, 36), deck: [], discard: [] };
  assert.equal(grow(old).fever.length, 48);
  assert.equal(grow(old).discard.length, 12);
  assert.deepEqual(grow(s), s);
  const { cards, usedCards, ...counted } = s;
  const late = grow({ ...counted, players: [{ ...s.players[0], cards: undefined, samples: [2, 0, 0, 1] }] });
  assert.deepEqual(late.players[0].cards.map(i => TOWNS[i].region), [0, 0, 3]);
  assert.equal(late.cards.length, 45);
});

test('a card flies its player and is spent, and every card is always in one place', () => {
  const s = started(['a', 'b']);
  s.players[0].cards = [14];
  s.players[1].cards = [];
  s.cards = s.cards.filter(t => t !== 14);
  const next = apply(s, 'a', { type: 'fly', card: 14 });
  assert.equal(next.players[0].town, 14);
  assert.deepEqual([next.players[0].cards, next.usedCards], [[], [14]]);
  next.fever[14] = 1;
  assert.deepEqual(apply(next, 'a', { type: 'sample' }).players[0].cards, [14]);
});

test('too much panic and too many days both lose', () => {
  const s = started(['a']);
  assert.equal(apply({ ...s, panic: 8 }, 'a', { type: 'endTurn' }).won, false);
  assert.equal(apply({ ...s, day: s.days }, 'a', { type: 'endTurn' }).phase, 'over');
});
