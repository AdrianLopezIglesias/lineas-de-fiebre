// The board game on the table: one set of solid pieces, seen from above (2D) or from a chair (3D).
import { REGIONS, TOWNS, LINKS, BOARD } from './map.js';
import { reachable, current } from './game.js';
import { createPainter, lathe, BOX, bake, rgb, sheet } from './solid.js';
import { createCamera, VIEWS } from './camera.js';

export const PAWN_COLORS = ['#2b6cb0', '#2f855a', '#d99a00', '#7446a8', '#26323a', '#f4f5f5'];
const LAND_COLORS = ['#dcb79c', '#9cc6d3', '#cfaecb', '#d2cb88'];
const NAMES_AT = [[405, 180], [708, 140], [162, 474], [862, 474]];
const LAND = 8, DISC = 14;

const SHAPES = {
  coast: lathe([[44, 0], [44, 6], [42, 8], [0, 8]]),
  stop: lathe([[19, 0], [19, 4], [17, 6], [0, 6]]),
  rim: lathe([[21, 0], [21, 3], [0, 3]]),
  ring: lathe([[28, 0], [28, 4], [26, 6], [23, 6], [22, 4], [22, 0]], 36),
  ember: lathe([[6, 0], [6.5, 4], [3, 13], [0, 20]], 6),
  roof: lathe([[15, 0], [0, 10]], 4),
  pawn: lathe([[12, 0], [12, 4], [9, 7], [5.5, 12], [4.5, 25], [8, 28], [4, 30], [7, 33], [8.5, 38], [7, 43], [4, 46], [0, 47]]),
};
const COLORS = Object.fromEntries(Object.entries({
  frame: '#33454d', sea: '#c3d5da', ink: '#1c2c33', white: '#f7f9f9', fever: '#e03a1e', go: '#ffc21a', aim: '#ffffff',
}).map(([k, v]) => [k, rgb(v)]));

const spot = i => [TOWNS[i].x - BOARD.width / 2, TOWNS[i].y - BOARD.height / 2];

function fixedPieces() {
  const pieces = [
    { shape: BOX, y: -26, size: [BOARD.width + 36, 22, BOARD.height + 36], color: COLORS.frame },
    { shape: BOX, y: -8, size: [BOARD.width, 8, BOARD.height], color: COLORS.sea },
  ];
  TOWNS.forEach((t, i) => {
    const [x, z] = spot(i);
    pieces.push({ shape: SHAPES.coast, x, z, color: rgb(LAND_COLORS[t.region]) });
    pieces.push({ shape: SHAPES.rim, x, y: LAND, z, color: COLORS.ink }, { shape: SHAPES.stop, x, y: LAND, z, color: COLORS.white });
  });
  for (const [a, b] of LINKS.filter(([a, b]) => TOWNS[a].region === TOWNS[b].region)) {
    const [x, z] = spot(a), [u, v] = spot(b);
    pieces.push({ shape: BOX, x: (x + u) / 2, z: (z + v) / 2, size: [Math.hypot(u - x, v - z), LAND, 84], turn: -Math.atan2(v - z, u - x), color: rgb(LAND_COLORS[TOWNS[a].region]) });
  }
  return pieces;
}

// Rails and names, printed on the board.
function print() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = 2.5;
  c.width = BOARD.width * k;
  c.height = BOARD.height * k;
  g.scale(k, k);
  g.strokeStyle = 'rgb(28 44 51 / .75)';
  g.lineWidth = 4;
  for (const [a, b] of LINKS) {
    g.beginPath();
    g.moveTo(TOWNS[a].x, TOWNS[a].y);
    g.lineTo(TOWNS[b].x, TOWNS[b].y);
    g.stroke();
  }
  g.textAlign = 'center';
  g.fillStyle = 'rgb(28 44 51 / .5)';
  g.font = '700 26px system-ui, sans-serif';
  REGIONS.forEach((r, i) => g.fillText(r.name, ...NAMES_AT[i]));
  g.font = '700 18px system-ui, sans-serif';
  g.lineJoin = 'round';
  g.lineWidth = 5;
  TOWNS.forEach(t => {
    g.strokeStyle = LAND_COLORS[t.region];
    g.strokeText(t.name, t.x, t.y + 39);
    g.fillStyle = '#1c2c33';
    g.fillText(t.name, t.x, t.y + 39);
  });
  return c;
}

function smudge() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 64;
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgb(20 32 38 / .5)');
  fade.addColorStop(1, 'rgb(20 32 38 / 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return c;
}

// Where each player stands: behind the town, in rows of three.
function standing(s) {
  return new Map(s.players.map((p, i) => {
    const here = s.players.filter(o => o.town === p.town), n = here.indexOf(p), row = Math.floor(n / 3);
    const wide = Math.min(3, here.length - row * 3), [x, z] = spot(p.town);
    return [p.id, { x: x + (n % 3 - (wide - 1) / 2) * 40, z: z - 32 - row * 42, color: PAWN_COLORS[i] }];
  }));
}

// onTravel(town) sends the move and resolves when it is saved or refused.
export function createBoard(onTravel) {
  const el = document.createElement('div');
  el.className = 'board';
  el.innerHTML = `<canvas aria-label="Tablero"></canvas><div class="chips"></div><div class="menu" hidden></div>
    <div class="views"><button data-view="2d">2D</button><button data-view="3d">3D</button><button data-view="center">Centrar</button></div>`;
  const [canvas, chips, menu, views] = el.children;
  const painter = createPainter(canvas);
  if (!painter) {
    el.innerHTML = '<p class="card">Este navegador no puede dibujar el tablero. Podés viajar desde el panel.</p>';
    return { el, update() {} };
  }
  const cam = createCamera(BOARD.width + 36, BOARD.height + 36);
  const fixed = painter.solids(), pieces = painter.solids(), people = painter.solids(), words = painter.flats(), shadows = painter.flats();
  fixed.fill(bake(fixedPieces()));
  words.fill(new Float32Array(sheet(0, 0, BOARD.width, BOARD.height, LAND + 0.4)));
  const printed = painter.image(print()), shade = painter.image(smudge());

  let state = null, mine = null, go = [], aimed = -1, open = false, hand = null, turning = null, asked = false, view = '3d';
  const pawns = new Map();

  const wake = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };

  function placePieces() {
    const list = [];
    TOWNS.forEach((_, i) => {
      const [x, z] = spot(i);
      for (let n = 0; n < state.fever[i]; n++) {
        const a = n * 2 * Math.PI / 3 + Math.PI / 2, r = state.fever[i] > 1 ? 9 : 0;
        list.push({ shape: SHAPES.ember, x: x + Math.cos(a) * r, y: DISC, z: z + Math.sin(a) * r, turn: i + n, color: COLORS.fever });
      }
      if (go.includes(i)) list.push({ shape: SHAPES.ring, x, y: LAND, z, size: i === aimed ? [1.25, 2, 1.25] : [1, 1, 1], color: i === aimed ? COLORS.aim : COLORS.go });
      if (state.clinics.includes(i)) {
        list.push({ shape: BOX, x: x + 36, y: LAND, z, size: [18, 13, 18], color: COLORS.white });
        list.push({ shape: SHAPES.roof, x: x + 36, y: LAND + 13, z, turn: Math.PI / 4, color: COLORS.ink });
      }
    });
    pieces.fill(bake(list));
  }

  function frame(now) {
    asked = false;
    if (!state || !cam.w) return;
    let moving = false;
    if (turning) {
      const t = Math.min(1, (now - turning.start) / 450), e = t * t * (3 - 2 * t);
      for (const k of ['yaw', 'pitch', 'zoom', 'x', 'z']) cam[k] = turning.from[k] + (turning.to[k] - turning.from[k]) * e;
      if (t < 1) moving = true; else turning = null;
    }
    for (const p of pawns.values()) {
      p.y = p.held ? 26 : LAND;
      if (!p.from) continue;
      p.start ??= now;
      const t = Math.min(1, (now - p.start) / 380), e = t * (2 - t);
      p.x = p.from.x + (p.to.x - p.from.x) * e;
      p.z = p.from.z + (p.to.z - p.from.z) * e;
      p.y = LAND + Math.sin(t * Math.PI) * 30;
      if (t < 1) moving = true; else p.from = null;
    }
    cam.aim();
    people.fill(bake([...pawns.values()].map(p => ({ shape: SHAPES.pawn, x: p.x, y: p.y, z: p.z, color: p.color }))));
    const dark = [...pawns.values()].map(p => sheet(p.x + 5, p.z - 3, 46, 40, LAND + 0.8));
    state.clinics.forEach(i => { const [x, z] = spot(i); dark.push(sheet(x + 40, z - 3, 46, 42, LAND + 0.8)); });
    shadows.fill(new Float32Array(dark.flat()));
    const m = cam.matrix();
    painter.begin();
    painter.solid(m, fixed);
    painter.flat(m, printed, words);
    painter.flat(m, shade, shadows);
    painter.solid(m, pieces, people);
    placeLabels();
    if (moving) wake();
  }

  function placeLabels() {
    for (const p of pawns.values()) {
      const [x, y] = cam.toScreen([p.x, p.y + 50, p.z]);
      p.chip.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
    const me = mine && pawns.get(mine.id);
    menu.hidden = !open || !me || me.held;
    if (menu.hidden) return;
    const [x, y] = cam.toScreen([me.x, 20, me.z]), w = menu.offsetWidth, h = menu.offsetHeight;
    const left = x + 34 + w > cam.w - 8 ? x - 34 - w : x + 34;
    menu.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, Math.min(cam.h - h - 8, y - h / 2))}px)`;
  }

  function turnTo(to) {
    turning = { start: performance.now(), from: { ...cam }, to: { ...cam, ...to } };
    wake();
  }
  function look(next) {
    view = next;
    localStorage.setItem('feverlines-view', view);
    views.querySelectorAll('[data-view="2d"], [data-view="3d"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
    turnTo({ ...VIEWS[view], zoom: 1, x: 0, z: 0 });
  }
  views.onclick = e => { const v = e.target.dataset.view; if (v) look(v === 'center' ? view : v); };

  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const gap = (p, x, y) => { const [u, v] = cam.toScreen(p); return Math.hypot(u - x, v - y); };
  const size = () => { const [a] = cam.toScreen([0, 0, 0]), [b] = cam.toScreen([Math.cos(cam.yaw) * 100, 0, -Math.sin(cam.yaw) * 100]); return Math.abs(b - a) / 100; };
  const overPawn = (x, y) => { const p = mine && pawns.get(mine.id); return p && go.canAct && gap([p.x, p.y + 24, p.z], x, y) < Math.max(20, 28 * size()); };
  const overTown = (x, y) => go.find(i => { const [u, v] = spot(i); return gap([u, LAND, v], x, y) < Math.max(18, 30 * size()); }) ?? -1;
  const aim = i => { if (i !== aimed) { aimed = i; placePieces(); wake(); } };
  const keepNear = () => {
    const free = 1 - 1 / cam.zoom;
    cam.x = Math.max(-BOARD.width / 2 * free, Math.min(BOARD.width / 2 * free, cam.x));
    cam.z = Math.max(-BOARD.height / 2 * free, Math.min(BOARD.height / 2 * free, cam.z));
  };

  canvas.onpointerdown = e => {
    const [x, y] = at(e);
    turning = null;
    canvas.setPointerCapture(e.pointerId);
    hand = { x, y, lastX: x, lastY: y, moved: false, pawn: e.button === 0 && overPawn(x, y), slide: e.button === 2 || e.shiftKey };
  };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointermove = e => {
    const [x, y] = at(e);
    if (!hand) {
      aim(overTown(x, y));
      canvas.style.cursor = overPawn(x, y) ? 'grab' : aimed >= 0 ? 'pointer' : 'default';
      return;
    }
    if (!hand.moved && Math.hypot(x - hand.x, y - hand.y) < 5) return;
    hand.moved = true;
    canvas.style.cursor = 'grabbing';
    if (hand.pawn) {
      const p = pawns.get(mine.id);
      [p.x, p.z] = cam.toBoard(x, y, 44);
      p.held = true;
      p.from = null;
      const near = go.map(i => { const [u, v] = spot(i); return [Math.hypot(u - p.x, v - p.z), i]; }).sort((a, b) => a[0] - b[0])[0];
      aim(near && near[0] < 55 ? near[1] : -1);
    } else if (view === '3d' && !hand.slide) {
      cam.yaw -= (x - hand.lastX) * 0.005;
      cam.pitch = Math.max(0.5, Math.min(1.4, cam.pitch + (y - hand.lastY) * 0.004));
    } else {
      const [a, b] = cam.toBoard(hand.lastX, hand.lastY), [c, d] = cam.toBoard(x, y);
      cam.x += a - c;
      cam.z += b - d;
      keepNear();
    }
    hand.lastX = x;
    hand.lastY = y;
    wake();
  };
  async function travel(town) {
    aim(-1);
    await onTravel(town);
    settle();
  }
  canvas.onpointerup = e => {
    if (!hand) return;
    const { pawn, moved } = hand, town = moved ? aimed : overTown(...at(e));
    hand = null;
    canvas.style.cursor = 'default';
    if (pawn && moved) { if (town >= 0) travel(town); else settle(); }
    else if (pawn) open = !open;
    else if (!moved && town >= 0) travel(town);
    else if (!moved) open = false;
    wake();
  };
  canvas.onpointercancel = () => { hand = null; aim(-1); settle(); };
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    turning = null;
    const [x, y] = at(e), [a, b] = cam.toBoard(x, y);
    cam.zoom = Math.max(1, Math.min(3.5, cam.zoom * Math.exp(-e.deltaY * 0.0015)));
    cam.aim();
    const [c, d] = cam.toBoard(x, y);
    cam.x += a - c;
    cam.z += b - d;
    keepNear();
    wake();
  }, { passive: false });

  // Sends every piece to where the saved game says it stands.
  function settle() {
    for (const [id, to] of standing(state)) {
      const p = pawns.get(id);
      const far = Math.hypot(p.x - to.x, p.z - to.z) > 1;
      if (p.held || (far && (!p.from || p.to.x !== to.x || p.to.z !== to.z))) Object.assign(p, { held: false, from: { x: p.x, z: p.z }, to, start: null });
    }
    wake();
  }

  function update(s, me, actions) {
    state = s;
    mine = me;
    const acts = s.phase === 'play' && me === current(s);
    go = acts && s.actions ? reachable(s, me) : [];
    go.canAct = acts;
    aimed = -1;
    if (!acts) open = false;
    menu.innerHTML = actions;
    const stands = standing(s);
    for (const [id, p] of pawns) if (!stands.has(id)) { p.chip.remove(); pawns.delete(id); }
    s.players.forEach((p, i) => {
      const to = stands.get(p.id);
      if (!pawns.has(p.id)) {
        const chip = document.createElement('span');
        chip.textContent = [...p.name].slice(0, 2).join('');
        chips.append(chip);
        pawns.set(p.id, { ...to, y: LAND, color: rgb(PAWN_COLORS[i]), chip });
      }
      pawns.get(p.id).chip.className = s.phase === 'play' && p === current(s) ? 'now' : '';
    });
    placePieces();
    settle();
  }

  new ResizeObserver(() => {
    const k = Math.min(2, devicePixelRatio || 1);
    cam.w = el.clientWidth;
    cam.h = el.clientHeight;
    canvas.width = Math.round(cam.w * k);
    canvas.height = Math.round(cam.h * k);
    if (cam.w && state) { cam.aim(); frame(performance.now()); }
  }).observe(el);
  look(localStorage.getItem('feverlines-view') === '2d' ? '2d' : '3d');
  return { el, update };
}
