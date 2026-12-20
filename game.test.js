import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWNS, NEAR, LINKS } from './map.js';
import { newGame, apply, whyNot, current, reachable, grow, flareOdds, infectionParts, cubesLeft, ROLES, TOOLS, LEVELS, RATES } from './game.js';

const seeded = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

function started(names, { seed = 1, ...setup } = {}) {
  const rng = seeded(seed);
  let s = names.reduce((g, name) => apply(g, '', { type: 'join', id: name, name }), newGame());
  s = apply(s, names[0], { type: 'setup', ...setup });
  return apply(s, names[0], { type: 'start' }, rng);
}

// A quiet table: known roles, no cubes, no events in hand, and no pandemic in the next cards.
function calm(names, roles = []) {
  const s = started(names);
  s.players.forEach((p, i) => Object.assign(p, { role: roles[i] ?? 'distiller', cards: [], tools: [], town: 0 }));
  s.fever = TOWNS.map(() => [0, 0, 0, 0]);
  s.actions = 4;
  s.cards = [...s.cards.filter(c => c === 'flare'), ...s.cards.filter(c => c !== 'flare')];
  return s;
}
function turn(s, id) {
  let next = apply(s, id, { type: 'draw' }, seeded(3));
  for (const p of next.players) while (p.cards.length + p.tools.length > 7) next = apply(next, p.id, { type: 'discard', card: p.cards.pop() });
  return next;
}
const named = name => TOWNS.findIndex(t => t.name === name);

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
  assert.equal(whyNot(s, 'b', { type: 'draw' }), 'No es tu turno.');
  assert.ok(whyNot(s, 'a', { type: 'travel', town: TOWNS.findIndex(t => t.name === 'Montevideo') }));
  const next = apply(s, 'a', { type: 'travel', town: reachable(s, s.players[0])[0] });
  assert.equal(next.actions, s.actions - 1);
  assert.equal(current(turn(next, 'a')).id, 'b');
});

test('the setup: nine infected cities, hands by table size, and one pandemic in each part of the deck', () => {
  for (const [names, hand] of [['ab', 4], ['abc', 3], ['abcd', 2], ['abcdef', 2]]) for (const [level, { flares }] of Object.entries(LEVELS)) {
    const s = started([...names], { level });
    assert.ok(s.players.every(p => p.cards.length + p.tools.length === hand));
    assert.deepEqual(s.fever.map(f => Math.max(...f)).filter(Boolean).sort(), [1, 1, 1, 2, 2, 2, 3, 3, 3]);
    assert.equal(s.cards.length, 48 + 5 + flares - hand * names.length);
    let from = 0;
    for (const n of s.stacks) { assert.equal(s.cards.slice(from, from + n).filter(c => c === 'flare').length, 1); from += n; }
    assert.equal(from, s.cards.length);
    assert.deepEqual(s.layers, [39]);
  }
});

test('a fourth cube spills into the neighbours, also between two full cities', () => {
  const s = calm(['a']);
  const town = named('Porto Alegre'), next = NEAR[town][0];
  Object.assign(s, { step: 'night', deck: [...s.deck.filter(t => t !== town), town] });
  s.fever[town][2] = s.fever[next][2] = 3;
  s.players[0].town = 1;
  const after = apply(s, 'a', { type: 'night' });
  const rest = after.deck.length;
  assert.equal(rest, s.deck.length - 2);
  assert.ok(after.outbreaks >= 2);
  assert.equal(after.fever[town][2], 3);
  const shown = after.films.at(-1).before.map(f => [...f]);
  after.films.at(-1).steps.forEach(x => { shown[x.town][x.region] = x.level; });
  assert.deepEqual(shown, after.fever);
});

test('a pandemic infects the bottom city and puts the discard back on top', () => {
  const s = calm(['a']);
  const bottom = s.deck[0], seen = [...s.discard];
  s.cards[s.cards.length - 1] = 'flare';
  const next = apply(s, 'a', { type: 'draw' }, seeded(4));
  assert.equal(next.flaresSeen, 1);
  assert.equal(next.fever[bottom][TOWNS[bottom].region], 3);
  // The night that follows already takes its cities from the ones that went back on top.
  assert.equal(next.discard.length, RATES[1]);
  assert.deepEqual([...infectionParts(next)[0].towns, ...next.discard].sort(), [...seen, bottom].sort());
  assert.equal(infectionParts(next)[0].odds, RATES[1] / 8);
  assert.equal(next.deck.length, next.layers.reduce((a, b) => a + b));
  s.fever[bottom][TOWNS[bottom].region] = 3;
  assert.deepEqual(apply(s, 'a', { type: 'draw' }, seeded(4)).films.at(-2).steps.slice(0, 3).map(x => x.kind), ['pandemic', 'flare', 'boil']);
});

test('the odds of a pandemic follow what is left of the part on top', () => {
  assert.equal(flareOdds({ stacks: [10, 4], flareOut: false }), 0.5);
  assert.equal(flareOdds({ stacks: [10, 1], flareOut: false }), 1);
  assert.equal(flareOdds({ stacks: [10, 1], flareOut: true }).toFixed(3), '0.100');
  assert.equal(flareOdds({ stacks: [10, 4], flareOut: true }), 0);
});

test('cards fly, build, pass and cure by the rules, and each role bends one', () => {
  const salta = 0, lima = named('Lima'), far = named('Brasilia');
  let s = calm(['a', 'b'], ['distiller', 'postmaster']);
  s.players[0].cards = [lima, far];
  assert.ok(whyNot(s, 'a', { type: 'charter', town: 20 }));
  assert.equal(apply(s, 'a', { type: 'fly', card: far }).players[0].town, far);
  assert.ok(whyNot(s, 'a', { type: 'build' }));
  assert.ok(whyNot(s, 'a', { type: 'trade', from: 'a', to: 'b', card: lima }));
  s.players[1].cards = [7];
  assert.equal(whyNot(s, 'a', { type: 'trade', from: 'b', to: 'a', card: 7 }), '');
  s.players[0].cards.push(salta);
  assert.equal(whyNot(s, 'a', { type: 'trade', from: 'a', to: 'b', card: salta }), '');
  assert.equal(apply(s, 'a', { type: 'charter', town: 20 }).players[0].town, 20);

  s = calm(['a', 'b'], ['mason', 'nurse']);
  s.players[0].cards = [lima, far];
  s = apply(s, 'a', { type: 'charter', card: lima, town: 20 });
  assert.equal(apply(s, 'a', { type: 'build' }).players[0].cards.length, 1);
  s = apply({ ...s, clinics: [0, 20] }, 'a', { type: 'travel', town: 0 });
  assert.ok(whyNot(s, 'a', { type: 'charter', card: far, town: 30 }));

  s = calm(['a', 'b'], ['conductor', 'nurse']);
  s.players[1].town = far;
  s = apply(s, 'a', { type: 'travel', who: 'b', town: salta });
  assert.equal(s.players[1].town, salta);

  s = calm(['a', 'b'], ['nurse', 'warden']);
  s.fever[5][0] = 3;
  s.vaccines[0] = true;
  s.players[1].town = 30;
  assert.deepEqual(apply({ ...s, players: [{ ...s.players[0], town: 3 }, s.players[1]] }, 'a', { type: 'travel', town: 5 }).fever[5], [0, 0, 0, 0]);
});

test('a hand over seven stops the table until someone discards', () => {
  const s = calm(['a', 'b']);
  s.step = 'night';
  s.players[0].cards = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.ok(whyNot(s, 'a', { type: 'night' }));
  const next = apply(s, 'a', { type: 'discard', card: 3 });
  assert.deepEqual([next.step, current(next).id, next.discard.length], ['act', 'b', s.discard.length + 2]);
});

test('the night waits only for a player with an event that can change it', () => {
  const after = (tools, others = []) => {
    const s = calm(['a', 'b'], ['distiller', 'mason']);
    s.cards = s.cards.filter(c => !TOOLS[c]);
    s.players[0].tools = tools;
    s.players[1].tools = others;
    return apply(s, 'a', { type: 'draw' });
  };
  assert.equal(current(after([])).id, 'b');
  assert.equal(current(after(['tent', 'express'], ['lull'])).id, 'b');
  const waits = after(['lull']);
  assert.deepEqual([waits.step, current(waits).id], ['night', 'a']);
  assert.equal(current(apply(waits, 'a', { type: 'night' })).id, 'b');
  const used = apply(waits, 'a', { type: 'tool', tool: 'lull' });
  assert.deepEqual([current(used).id, used.films.at(-1).steps], ['b', []]);
});

test('events work out of turn, and the archivist brings one back once', () => {
  let s = calm(['a', 'b', 'c'], ['archivist']);
  s.cards = s.cards.filter(c => !TOOLS[c]);
  s.players[1].tools = ['forecast', 'lull', 'immune'];
  const six = s.deck.slice(-6).reverse();
  s = apply(s, 'b', { type: 'tool', tool: 'forecast' });
  assert.ok(whyNot(s, 'a', { type: 'draw' }));
  s = apply(apply(s, 'b', { type: 'raise', at: 1 }), 'b', { type: 'arrange' });
  assert.deepEqual(s.deck.slice(-2), [six[0], six[1]]);
  assert.deepEqual(infectionParts(s).slice(0, 3).map(p => p.odds), [1, 1, 0]);
  const out = s.discard[0];
  s = apply(s, 'b', { type: 'tool', tool: 'immune', town: out });
  assert.ok(!s.discard.includes(out) && !s.deck.includes(out));
  s = apply(s, 'b', { type: 'tool', tool: 'lull' });
  s = apply(s, 'a', { type: 'recall', tool: 'lull' });
  assert.equal(s.players[0].kept, 'lull');
  s = turn(s, 'a');
  assert.deepEqual(s.films.at(-1).steps, []);
  s = apply(s, 'a', { type: 'tool', tool: 'lull' });
  assert.ok(!s.usedCards.includes('lull') && !s.players[0].kept);
});

test('three ways to lose, one to win, and the host can play again', () => {
  const s = calm(['a']);
  assert.equal(apply({ ...s, cards: ['flare'].slice(1), stacks: [] }, 'a', { type: 'draw' }).won, false);
  const spill = { ...s, step: 'night', outbreaks: 7, fever: TOWNS.map(t => [0, 1, 2, 3].map(r => (r === t.region ? 3 : 0))), vaccines: [false, false, false, false] };
  assert.equal(apply(spill, 'a', { type: 'night' }).won, false);
  const few = { ...s, step: 'night', fever: TOWNS.map((t, i) => [0, 1, 2, 3].map(r => (r === t.region && i % 12 ? 2 : 0))) };
  few.fever.forEach(f => f.forEach((n, r) => { if (n) f[r] = 2; }));
  assert.ok([0, 1, 2, 3].every(r => cubesLeft(few, r) === 2));
  let won = { ...s, vaccines: [true, true, true, false] };
  won.players[0].cards = [36, 37, 38, 39];
  won = apply(won, 'a', { type: 'vaccine', region: 3 });
  assert.ok(won.won && won.phase === 'over');
  assert.equal(apply(won, 'a', { type: 'again' }).phase, 'lobby');
});

test('a match from the older rules goes back to the lobby with its players', () => {
  const s = started(['a', 'b']);
  assert.equal(grow(s), s);
  const { films, fallen, ...middle } = s;
  assert.deepEqual([...grow(middle).fallen].sort(), [...fallen].sort());
  const { layers, ...old } = s;
  assert.deepEqual([grow(old).phase, grow(old).players.length], ['lobby', 2]);
});

test('films tell every screen what happened: nine cities one by one, each cube taken, each clinic and each card', () => {
  let s = started(['a', 'b']);
  assert.deepEqual(s.films[0].steps.map(x => x.level), [3, 3, 3, 2, 2, 2, 1, 1, 1]);
  s = calm(['a', 'b'], ['warden']);
  s.players[0].town = 5;
  s.players[0].cards = [5];
  s.fever[5][0] = 2;
  s = apply(apply(s, 'a', { type: 'treat' }), 'a', { type: 'build' });
  assert.deepEqual(s.films.slice(-2).map(f => [f.steps[0].kind, f.steps[0].town]), [['treat', 5], ['clinic', 5]]);
  assert.equal(s.films.at(-1).steps[0].by, 'card');
  assert.deepEqual([s.players[0].cards, s.films.at(-1).clinics], [[], [0]]);
  s = apply(s, 'a', { type: 'draw' });
  assert.deepEqual(s.films.at(-2).steps.map(x => x.kind), ['card', 'card']);
  assert.deepEqual([s.films.at(-1).steps[0].kind, current(s).id], ['rise', 'b']);
  assert.deepEqual(s.films.map(f => f.n), s.films.map((_, i) => i + 1));
});

test('only the builder opens a clinic without the card of the city', () => {
  for (const role of Object.keys(ROLES)) {
    const s = calm(['a'], [role]);
    Object.assign(s.players[0], { town: 5, cards: [1, 2] });
    assert.equal(!whyNot(s, 'a', { type: 'build' }), role === 'mason', role);
  }
});

test('whole matches of random play keep every card and cube in one place', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rng = seeded(seed * 77);
    let s = started(['a', 'b', 'c', 'd'].slice(0, 2 + seed % 3), { seed, level: 'dire' });
    for (let n = 0; n < 600 && s.phase === 'play'; n++) {
      const over = s.players.find(p => p.cards.length + p.tools.length > 7), who = s.forecast?.who ?? (over ?? current(s)).id, me = s.players.find(p => p.id === who);
      const some = [{ type: 'arrange' }, ...(over ? me.cards.map(card => ({ type: 'discard', card })) : []), { type: s.step === 'act' ? 'draw' : 'night' }, { type: 'treat' }, { type: 'build' },
        ...me.tools.map(tool => ({ type: 'tool', tool, who, town: s.discard[0] ?? 5 })), ...reachable(s, me).map(town => ({ type: 'travel', town }))].filter(a => !whyNot(s, who, a));
      s = apply(s, who, some[Math.floor(rng() * some.length)], rng);
      const all = [...s.cards, ...s.usedCards, ...s.players.flatMap(p => [...p.cards, ...p.tools])].filter(c => c !== 'flare');
      assert.equal(new Set(all).size, all.length);
      assert.equal(all.length, 53);
      assert.equal(s.deck.length, s.layers.reduce((a, b) => a + b, 0));
      assert.equal(s.cards.length, s.stacks.reduce((a, b) => a + b, 0));
      assert.ok(s.fever.flat().every(c => c >= 0 && c <= 3));
    }
    assert.equal(s.phase, 'over');
  }
});
