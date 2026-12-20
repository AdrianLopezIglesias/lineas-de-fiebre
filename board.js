// The board game on the table: one set of solid pieces, seen from above (2D) or from a chair (3D).
import { REGIONS, TOWNS, LINKS, BOARD, LANDS } from './map.js';
import { current } from './game.js';
import { createPainter, lathe, plate, BOX, bake, rgb, sheet } from './solid.js';
import { createCamera, VIEWS } from './camera.js';
import { icon } from './icons.js';

const token = name => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
const tint = name => rgb(token(name));
// A city is two circles: cubes fall in the inner one, pawns and the clinic stand between both. PIECE is how wide each of them is.
const LAND = 8, INNER = 12.5, OUTER = 24, PIECE = 7.5;

const SMALL = PIECE / 20; // the pawns, next to the size they are drawn in

const SHAPES = {
  roof: lathe([[PIECE * 0.85, 0], [0, PIECE * 0.65]], 4),
  pawn: lathe([[10, 0], [10, 4], [7.5, 6], [4.6, 10], [3.8, 21], [7, 24], [3.4, 26], [6, 28], [7.2, 32], [6, 37], [3.4, 39], [0, 40]].map(p => p.map(n => n * SMALL))),
};

const spot = i => [TOWNS[i].x - BOARD.width / 2, TOWNS[i].y - BOARD.height / 2];
// The seven places around a city: the first is the clinic's, the others one per player, so nobody moves when someone arrives.
const seat = (town, n) => { const [x, z] = spot(town), a = (n / 7 - 0.25) * 2 * Math.PI, far = (INNER + OUTER) / 2; return [x + Math.cos(a) * far, z + Math.sin(a) * far]; };
const centered = ([x, y]) => [x - BOARD.width / 2, y - BOARD.height / 2];

function fixedPieces() {
  return [
    { shape: BOX, y: -26, size: [BOARD.width + 24, 22, BOARD.height + 24], color: tint('line') },
    { shape: BOX, y: -8, size: [BOARD.width, 8, BOARD.height], color: tint('sea') },
    ...LANDS.map(land => ({ shape: plate(land.map(centered), LAND), color: tint('land') })),
  ];
}

const K = 3.5;
function paper() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = BOARD.width * K;
  c.height = BOARD.height * K;
  g.scale(K, K);
  g.lineJoin = g.lineCap = 'round';
  return [c, g];
}
const trace = (g, points) => points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));

// The oceans: a chart grid and shallows along the coast.
function printSea() {
  const [c, g] = paper();
  g.strokeStyle = token('soft');
  g.globalAlpha = 0.13;
  g.lineWidth = 0.6;
  g.beginPath();
  for (let x = 40; x < BOARD.width; x += 100) trace(g, [[x, 0], [x, BOARD.height]]);
  for (let y = 60; y < BOARD.height; y += 100) trace(g, [[0, y], [BOARD.width, y]]);
  g.stroke();
  g.strokeStyle = token('r1');
  g.globalAlpha = 0.1;
  for (const width of [64, 40, 18]) for (const land of LANDS) {
    g.lineWidth = width;
    g.beginPath();
    trace(g, land);
    g.stroke();
  }
  return c;
}

// The part of the board closer to each town than to any other, as an outline.
function cell(t) {
  let area = [[-9, -9], [BOARD.width + 9, -9], [BOARD.width + 9, BOARD.height + 9], [-9, BOARD.height + 9]];
  for (const o of TOWNS) {
    if (o === t) continue;
    const far = ([x, y]) => (x - (t.x + o.x) / 2) * (o.x - t.x) + (y - (t.y + o.y) / 2) * (o.y - t.y);
    area = area.flatMap((p, i) => {
      const q = area[(i + 1) % area.length], a = far(p), b = far(q), k = a / (a - b);
      return [...(a <= 0 ? [p] : []), ...(a <= 0 !== b <= 0 ? [[p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]] : [])];
    });
  }
  return area;
}

// A region's outline: its whole shape in its color, minus the same shape made thinner.
function outline(region) {
  const [c, g] = paper(), [inner, h] = paper(), width = 1.1;
  g.beginPath();
  LANDS.forEach(land => { trace(g, land); g.closePath(); });
  g.clip();
  g.fillStyle = g.strokeStyle = token(`r${region}`);
  TOWNS.filter(t => t.region === region).forEach(t => { g.beginPath(); trace(g, cell(t)); g.closePath(); g.fill(); g.stroke(); });
  h.drawImage(c, 0, 0, BOARD.width, BOARD.height);
  h.globalCompositeOperation = 'destination-in';
  for (let a = 0; a < 12; a++) h.drawImage(c, Math.cos(a * Math.PI / 6) * width, Math.sin(a * Math.PI / 6) * width, BOARD.width, BOARD.height);
  const [out, o] = paper();
  o.drawImage(c, 0, 0, BOARD.width, BOARD.height);
  o.globalCompositeOperation = 'destination-out';
  o.drawImage(inner, 0, 0, BOARD.width, BOARD.height);
  return out;
}

function printLand() {
  const [c, g] = paper(), ink = token('ink');
  REGIONS.forEach((_, i) => {
    g.shadowColor = token(`r${i}`);
    g.shadowBlur = 26;
    g.drawImage(outline(i), 0, 0, BOARD.width, BOARD.height);
  });
  g.shadowBlur = 0;
  const lines = (list, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    list.forEach(l => { g.beginPath(); trace(g, l); g.stroke(); });
  };
  lines(LINKS.map(l => l.map(i => [TOWNS[i].x, TOWNS[i].y])), ink, 1);
  // Each city is two panes of its region's color: the lines stop at the outer edge.
  for (const t of TOWNS) {
    const [outer, inner] = [OUTER, INNER].map(radius => { const c = new Path2D(); c.arc(t.x, t.y, radius, 0, 2 * Math.PI); return c; });
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 1;
    g.fill(outer);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = token(`r${t.region}`);
    g.strokeStyle = ink;
    g.lineWidth = 0.7;
    for (const [circle, fill, edge] of [[outer, 0.14, 0.35], [inner, 0.3, 0.5]]) {
      g.globalAlpha = fill;
      g.fill(circle);
      g.globalAlpha = edge;
      g.stroke(circle);
    }
  }
  g.globalAlpha = 1;
  g.font = '500 15.5px system-ui, sans-serif';
  g.lineWidth = 3;
  g.strokeStyle = token('bg');
  g.fillStyle = ink;
  for (const t of TOWNS) {
    const [dx, dy, align] = { r: [29, 5, 'left'], l: [-29, 5, 'right'], t: [0, -30, 'center'], b: [0, 39, 'center'] }[t.side];
    g.textAlign = align;
    g.strokeText(t.name, t.x + dx, t.y + dy);
    g.fillText(t.name, t.x + dx, t.y + dy);
  }
  return c;
}

// Soft lights, side by side: one per region, one per player, and the one of an epidemic.
const LIGHTS = ['r0', 'r1', 'r2', 'r3', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'danger'];
function lights() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 64 * LIGHTS.length;
  c.height = 64;
  LIGHTS.forEach((name, i) => {
    const [x, color] = [i * 64, token(name)], fade = g.createRadialGradient(x + 32, 32, 3, x + 32, 32, 31);
    [[0, 85], [0.35, 45], [1, 0]].forEach(([at, much]) => fade.addColorStop(at, `color-mix(in srgb, ${color} ${much}%, transparent)`));
    g.fillStyle = fade;
    g.fillRect(x, 0, 64, 64);
  });
  return c;
}
const lit = (name, x, z, wide, y) => sheet(x, z, wide, wide, y, (LIGHTS.indexOf(name) + 0.02) / LIGHTS.length, (LIGHTS.indexOf(name) + 0.98) / LIGHTS.length);

// The ring of a city within reach: thin while it waits, thick under the mouse.
function rings() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512;
  c.height = 256;
  g.strokeStyle = token('ink');
  [[0.9, 6], [1, 15]].forEach(([alpha, width], i) => {
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.beginPath();
    g.arc(128 + i * 256, 128, 112, 0, 2 * Math.PI);
    g.stroke();
  });
  return c;
}
const ring = (town, radius, thick) => { const [x, z] = spot(town), wide = radius * 256 / 112; return sheet(x, z, wide, wide, LAND + 0.6, thick ? 0.5 : 0, thick ? 1 : 0.5); };

function smudge() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 64;
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgb(0 8 12 / .6)');
  fade.addColorStop(1, 'rgb(0 8 12 / 0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return c;
}

// Where each player stands: always the same seat of the city they are in.
const standing = s => new Map(s.players.map((p, i) => { const [x, z] = seat(p.town, i + 1); return [p.id, { x, z }]; }));

// onTravel(town) sends the move and resolves when it is saved or refused.
export function createBoard(onTravel) {
  const el = document.createElement('div');
  el.className = 'board';
  el.innerHTML = `<canvas aria-label="Tablero"></canvas><div class="chips"></div><div class="menu" hidden></div>
    <div class="views panel">${[['2d', 'flat', 'Vista 2D'], ['3d', 'cube', 'Vista 3D. Con el botón derecho se gira.'], ['center', 'target', 'Centrar el tablero']]
    .map(([v, i, tip]) => `<button data-view="${v}" data-tip="${tip}" aria-label="${tip}">${icon(i)}</button>`).join('')}</div>`;
  const [canvas, chips, menu, views] = el.children;
  const painter = createPainter(canvas);
  if (!painter) {
    el.innerHTML = '<p class="card">Este navegador no puede dibujar el tablero.</p>';
    const nothing = () => {};
    return { el, update: nothing, point: nothing, beginFilm: nothing, endFilm: nothing, frameRegion: nothing, frameTown: nothing, drop: nothing, lift: nothing, land: nothing, burst: nothing };
  }
  const cam = createCamera(BOARD.width * 0.9, BOARD.height + 24);
  const fixed = painter.solids(), pieces = painter.solids(), people = painter.solids(), words = painter.flats(), waves = painter.flats(), glows = painter.flats(), reach = painter.flats(), shadows = painter.flats();
  fixed.fill(bake(fixedPieces()));
  words.fill(new Float32Array(sheet(0, 0, BOARD.width, BOARD.height, LAND + 0.4)));
  waves.fill(new Float32Array(sheet(0, 0, BOARD.width, BOARD.height, 0.4)));
  const printed = painter.image(printLand()), sea = painter.image(printSea()), shade = painter.image(smudge()), light = painter.image(lights()), circles = painter.image(rings());

  const cubes = REGIONS.map((_, i) => tint(`r${i}`).map(c => (c * 0.72 + 0.28) * 1.3));
  const color = { clinic: tint('ink'), roof: tint('good') };
  let state = null, mine = null, moved = null, go = [], aimed = -1, open = false, hand = null, turning = null, asked = false, view = '3d';
  let shown = null, shownClinics = null, pointed = -1, before = null, last = 0;
  let falling = [], flashes = [];
  const keys = new Set();
  const pawns = new Map();

  const wake = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };

  // The colors on a city, one per cube: its own color first, then what spilled in from other regions.
  const own = town => TOWNS[town].region;
  const colorsOf = (town, here) => [own(town), ...REGIONS.keys()].filter((r, i) => !i || r !== own(town)).flatMap(r => Array(here[r]).fill(r));
  // Cubes stand three to a layer.
  function cube(town, n, y, region) {
    const [x, z] = spot(town), a = (150 - n * 120) * Math.PI / 180;
    return { shape: BOX, x: x + Math.cos(a) * 5.7, y: y + Math.floor(n / 3) * (PIECE + 0.4), z: z + Math.sin(a) * 5.7, size: [PIECE, PIECE, PIECE], turn: 0.4 + n, color: cubes[region] };
  }

  const clinics = () => shownClinics ?? state.clinics;
  function clinic(town, y) {
    const [x, z] = seat(town, 0), high = PIECE * 0.75;
    return [{ shape: BOX, x, y, z, size: [PIECE, high, PIECE], color: color.clinic }, { shape: SHAPES.roof, x, y: y + high, z, turn: Math.PI / 4, color: color.roof }];
  }

  function placePieces() {
    const list = [];
    TOWNS.forEach((_, i) => {
      colorsOf(i, (shown ?? state.fever)[i]).forEach((region, n) => list.push(cube(i, n, LAND, region)));
      if (clinics().includes(i)) list.push(...clinic(i, LAND));
    });
    pieces.fill(bake(list));
  }

  // Pieces in the air. What falls lands with a short flash and then belongs to its city; a cube taken away goes up and shrinks.
  function flyingPieces(now) {
    const list = [];
    falling = falling.filter(f => {
      const t = (now - f.start) / 650;
      if (f.up) {
        if (t < 1) { const up = Math.max(0, t), c = cube(f.town, f.place, LAND + 120 * up * up, f.region); list.push({ ...c, size: c.size.map(n => n * (1 - up * up)) }); }
        return t < 1;
      }
      if (t < 0) return true;
      if (f.clinic) {
        if (t < 1) { list.push(...clinic(f.town, LAND + 230 * (1 - t * t))); return true; }
        shownClinics.push(f.town);
        flashes.push({ town: f.town, light: `r${own(f.town)}`, wide: 200, start: now, time: 700 });
        placePieces();
        return false;
      }
      if (t < 1) { list.push(cube(f.town, f.place, LAND + 230 * (1 - t * t), f.region)); return true; }
      shown[f.town][f.region] = Math.max(shown[f.town][f.region], f.n + 1);
      flashes.push({ town: f.town, light: `r${f.region}`, wide: 130, start: now, time: 600 });
      placePieces();
      return false;
    });
    return list;
  }

  function placeLights(now) {
    const list = [], turnOf = state.phase === 'play' && !shown ? current(state) : null;
    flashes = flashes.filter(f => now - f.start < f.time);
    for (const f of flashes) {
      const t = Math.max(0, (now - f.start) / f.time), [x, z] = spot(f.town);
      if (now >= f.start) list.push(lit(f.light, x, z, f.wide * Math.sin(Math.PI * Math.sqrt(t)), LAND + 10));
    }
    if (turnOf) {
      const p = pawns.get(turnOf.id), i = state.players.indexOf(turnOf), breath = Math.sin(now / 500);
      for (const y of [LAND + 0.7, p.y + 6]) list.push(lit(`p${i}`, p.x, p.z, 34 + breath * 4, y));
    }
    glows.fill(new Float32Array(list.flat()));
    const waiting = shown ? [] : go.filter(i => i !== aimed && i !== pointed).map(i => ring(i, OUTER + 2.5 + 2.5 * Math.sin(now / 650), false));
    const locked = shown ? [] : [aimed, pointed].filter(i => i >= 0).map(i => ring(i, OUTER + 2, true));
    reach.fill(new Float32Array([...waiting, ...locked].flat()));
    return turnOf || flashes.length || waiting.length;
  }

  // W, A, S and D slide the camera over the board.
  function walk(now) {
    const step = Math.min(50, now - last) * 0.75 / cam.zoom;
    last = now;
    if (!keys.size || shown) return false;
    const right = keys.has('d') - keys.has('a'), down = keys.has('s') - keys.has('w');
    turning = null;
    cam.x += (right * Math.cos(cam.yaw) + down * Math.sin(cam.yaw)) * step;
    cam.z += (down * Math.cos(cam.yaw) - right * Math.sin(cam.yaw)) * step;
    keepNear();
    return true;
  }

  function frame(now) {
    asked = false;
    if (!state || !cam.w) return;
    let moving = walk(now);
    if (turning) {
      const t = Math.min(1, (now - turning.start) / turning.time), e = t * t * (3 - 2 * t);
      for (const k of ['yaw', 'pitch', 'home', 'zoom', 'x', 'z']) cam[k] = turning.from[k] + (turning.to[k] - turning.from[k]) * e;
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
    const air = flyingPieces(now);
    if (placeLights(now) || falling.length) moving = true;
    cam.aim();
    const bright = p => (state.phase !== 'play' || shown ? 1 : p.now ? 1.35 : 0.4);
    people.fill(bake([...air, ...[...pawns.values()].map(p => ({ shape: SHAPES.pawn, x: p.x, y: p.y, z: p.z, color: p.color.map(c => c * bright(p)) }))]));
    const dark = [...pawns.values()].map(p => sheet(p.x + 1.5, p.z - 0.5, 14, 12, LAND + 0.8));
    clinics().forEach(i => { const [x, z] = seat(i, 0); dark.push(sheet(x + 1.5, z - 0.5, 16, 14, LAND + 0.8)); });
    shadows.fill(new Float32Array(dark.flat()));
    const m = cam.matrix();
    painter.begin();
    painter.solid(m, fixed);
    painter.flat(m, sea, waves);
    painter.flat(m, printed, words);
    painter.flat(m, circles, reach);
    painter.flat(m, shade, shadows);
    painter.solid(m, pieces);
    painter.flat(m, light, glows);
    painter.solid(m, people);
    placeLabels();
    if (moving) wake();
  }

  function placeLabels() {
    for (const p of pawns.values()) {
      const [x, y] = cam.toScreen([p.x, p.y + 17, p.z]);
      p.chip.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
    const me = mine && pawns.get(mine.id);
    menu.hidden = !open || !me || me.held || !!shown;
    if (menu.hidden) return;
    const [x, y] = cam.toScreen([me.x, 20, me.z]), w = menu.offsetWidth, h = menu.offsetHeight;
    const left = x + 34 + w > cam.w - 8 ? x - 34 - w : x + 34;
    menu.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, Math.min(cam.h - h - 8, y - h / 2))}px)`;
  }

  function turnTo(to, time = 450) {
    turning = { time, start: performance.now(), from: { ...cam }, to: { ...cam, ...to } };
    wake();
  }
  function look(next) {
    view = next;
    localStorage.setItem('feverlines-view', view);
    views.querySelectorAll('[data-view="2d"], [data-view="3d"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
    turnTo({ ...VIEWS[view], zoom: 1, x: 0, z: 0 });
  }
  views.onclick = e => { const v = e.target.closest('[data-view]')?.dataset.view; if (v) look(v === 'center' ? view : v); };

  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const gap = (p, x, y) => { const [u, v] = cam.toScreen(p); return Math.hypot(u - x, v - y); };
  const size = () => { const [a] = cam.toScreen([0, 0, 0]), [b] = cam.toScreen([Math.cos(cam.yaw) * 100, 0, -Math.sin(cam.yaw) * 100]); return Math.abs(b - a) / 100; };
  const overPawn = (x, y) => { const p = moved && pawns.get(moved); return p && go.canAct && gap([p.x, p.y + 7, p.z], x, y) < Math.max(14, 11 * size()); };
  const overTown = (x, y) => go.find(i => { const [u, v] = spot(i); return gap([u, LAND, v], x, y) < Math.max(16, (OUTER + 2) * size()); }) ?? -1;
  const aim = i => { if (i !== aimed) { aimed = i; wake(); } };
  const keepNear = () => {
    const free = 1 - 0.75 / cam.zoom;
    cam.x = Math.max(-BOARD.width / 2 * free, Math.min(BOARD.width / 2 * free, cam.x));
    cam.z = Math.max(-BOARD.height / 2 * free, Math.min(BOARD.height / 2 * free, cam.z));
  };

  canvas.onpointerdown = e => {
    if (shown) return;
    const [x, y] = at(e);
    turning = null;
    canvas.setPointerCapture(e.pointerId);
    hand = { x, y, lastX: x, lastY: y, moved: false, pawn: e.button === 0 && overPawn(x, y), turn: view === '3d' && (e.button === 2 || e.ctrlKey) };
  };
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointermove = e => {
    if (shown) return;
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
      const p = pawns.get(moved);
      [p.x, p.z] = cam.toBoard(x, y, 33);
      p.held = true;
      p.from = null;
      const near = go.map(i => { const [u, v] = spot(i); return [Math.hypot(u - p.x, v - p.z), i]; }).sort((a, b) => a[0] - b[0])[0];
      aim(near && near[0] < 42 ? near[1] : -1);
    } else if (hand.turn) {
      cam.yaw = Math.max(-0.7, Math.min(0.7, cam.yaw - (x - hand.lastX) * 0.004));
      cam.pitch = Math.max(0.6, Math.min(1.45, cam.pitch + (y - hand.lastY) * 0.003));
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
    const { pawn, moved: dragged } = hand, town = dragged ? aimed : overTown(...at(e));
    hand = null;
    canvas.style.cursor = 'default';
    if (pawn && dragged) { if (town >= 0) travel(town); else settle(); }
    else if (pawn) open = !open;
    else if (!dragged && town >= 0) travel(town);
    else if (!dragged) open = false;
    wake();
  };
  canvas.onpointercancel = () => { hand = null; aim(-1); settle(); };
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (shown) return;
    turning = null;
    const [x, y] = at(e), [a, b] = cam.toBoard(x, y);
    cam.zoom = Math.max(1, Math.min(6, cam.zoom * Math.exp(-e.deltaY * 0.0015)));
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

  // go: the towns that can be clicked now. who: the player whose piece this screen moves.
  function update(s, me, actions, towns, who) {
    state = s;
    mine = me;
    const acts = s.phase === 'play' && me === current(s);
    moved = who;
    go = [...towns];
    go.canAct = acts || go.length > 0;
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
        chip.style.setProperty('--own', `var(--p${i})`);
        chips.append(chip);
        pawns.set(p.id, { ...to, y: LAND, color: tint(`p${i}`), chip });
      }
      pawns.get(p.id).now = p === current(s);
      pawns.get(p.id).chip.className = s.phase === 'play' && p === current(s) ? 'now' : '';
    });
    placePieces();
    settle();
  }

  // The film of a night. Until it ends the board shows its own copy of the fever, and takes no orders.
  function beginFilm(fever, clinicsThen) {
    // The player's own view: where the camera was heading, if it was still turning.
    const { yaw, pitch, home, zoom, x, z } = turning ? turning.to : cam;
    before ??= { yaw, pitch, home, zoom, x, z };
    if (hand) { hand = null; settle(); }
    keys.clear();
    shown = fever.map(here => [...here]);
    shownClinics = [...clinicsThen];
    falling = [];
    flashes = [];
    aimed = -1;
    canvas.style.cursor = 'default';
    placePieces();
    wake();
  }
  function endFilm() {
    shown = shownClinics = null;
    falling = [];
    flashes = [];
    if (before) turnTo(before, 900);
    before = null;
    if (state) placePieces();
  }
  function frameRegion(region, time) {
    const spots = TOWNS.flatMap((t, i) => (t.region === region ? [spot(i)] : []));
    const [x, z] = [0, 1].map(k => (Math.min(...spots.map(p => p[k])) + Math.max(...spots.map(p => p[k]))) / 2);
    turnTo({ x, z, yaw: 0, zoom: 1.6 }, time);
  }
  function frameTown(town, time) {
    const [x, z] = spot(town);
    turnTo({ x, z, yaw: 0, zoom: 3.2 }, time);
  }
  function drop(town, region, from, to, gap) {
    const start = performance.now();
    for (let n = from; n < to; n++) {
      const then = shown[town].map((count, r) => (r === region ? n + 1 : count));
      falling.push({ town, region, n, place: colorsOf(town, then).lastIndexOf(region), start: start + (n - from) * gap });
    }
    wake();
  }
  function lift(town, region, from, to) {
    const start = performance.now(), first = colorsOf(town, shown[town]).indexOf(region);
    for (let n = from - 1; n >= to; n--) falling.push({ town, region, up: true, place: first + n, start: start + (from - 1 - n) * 120 });
    shown[town][region] = to;
    placePieces();
    wake();
  }
  function land(town, from) {
    shownClinics = shownClinics.filter(t => t !== from);
    falling.push({ town, clinic: true, start: performance.now() });
    placePieces();
    wake();
  }
  function burst(town) {
    const start = performance.now();
    for (let i = 0; i < 3; i++) flashes.push({ town, light: 'danger', wide: 260, start: start + i * 350, time: 600 });
    wake();
  }
  // Space looks at your own pawn, and 1 to 6 at the pawn of each player, in the order of the panel.
  document.addEventListener('keydown', e => {
    const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code)?.[1], p = e.code === 'Space' ? mine : n && state?.players[n - 1];
    if (!p || e.ctrlKey || e.metaKey || e.altKey || shown || !el.isConnected || e.target.matches('input, select') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (e.target.matches('button')) e.target.blur();
    const { x, z } = standing(state).get(p.id);
    turnTo({ x, z, zoom: Math.max(cam.zoom, 2.6) });
  });

  const letter = e => ({ KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }[e.code]);
  document.addEventListener('keydown', e => {
    if (!letter(e) || e.ctrlKey || e.metaKey || e.altKey || shown || !el.isConnected || e.target.matches('input, select') || document.querySelector('dialog[open]')) return;
    keys.add(letter(e));
    wake();
  });
  document.addEventListener('keyup', e => keys.delete(letter(e)));
  addEventListener('blur', () => keys.clear());

  function point(town) {
    if (town === pointed || !state) return;
    pointed = town;
    wake();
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
  return { el, update, point, beginFilm, endFilm, frameRegion, frameTown, drop, lift, land, burst };
}
