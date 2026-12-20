// The board game on the table: one set of solid pieces, seen from above (2D) or from a chair (3D).
import { REGIONS, TOWNS, LINKS, BOARD, LANDS } from './map.js';
import { reachable, current } from './game.js';
import { createPainter, lathe, plate, BOX, bake, rgb, sheet } from './solid.js';
import { createCamera, VIEWS } from './camera.js';
import { icon } from './icons.js';

const token = name => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
const tint = name => rgb(token(name));
const LAND = 8, DISC = 13;

const SHAPES = {
  stop: lathe([[13, 0], [13, 3], [12, 5], [0, 5]]),
  rim: lathe([[16, 0], [16, 2], [15, 3], [0, 3]]),
  ring: lathe([[31, 0], [31, 3], [29, 5], [28, 5], [27, 3], [27, 0]], 36),
  roof: lathe([[12, 0], [0, 9]], 4),
  pawn: lathe([[10, 0], [10, 4], [7.5, 6], [4.6, 10], [3.8, 21], [7, 24], [3.4, 26], [6, 28], [7.2, 32], [6, 37], [3.4, 39], [0, 40]]),
};

const spot = i => [TOWNS[i].x - BOARD.width / 2, TOWNS[i].y - BOARD.height / 2];
const centered = ([x, y]) => [x - BOARD.width / 2, y - BOARD.height / 2];

function fixedPieces() {
  return [
    { shape: BOX, y: -26, size: [BOARD.width + 24, 22, BOARD.height + 24], color: tint('line') },
    { shape: BOX, y: -8, size: [BOARD.width, 8, BOARD.height], color: tint('sea') },
    ...LANDS.map(land => ({ shape: plate(land.map(centered), LAND), color: tint('land') })),
    ...TOWNS.flatMap((t, i) => {
      const [x, z] = spot(i);
      return [{ shape: SHAPES.rim, x, y: LAND, z, color: tint('ink') }, { shape: SHAPES.stop, x, y: LAND, z, color: tint(`r${t.region}`) }];
    }),
  ];
}

const K = 2.5;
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
  const [c, g] = paper(), [inner, h] = paper(), width = 2.2;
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
    g.shadowBlur = 22;
    g.drawImage(outline(i), 0, 0, BOARD.width, BOARD.height);
  });
  g.shadowBlur = 0;
  const lines = (list, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    list.forEach(l => { g.beginPath(); trace(g, l); g.stroke(); });
  };
  lines(LINKS.map(l => l.map(i => [TOWNS[i].x, TOWNS[i].y])), ink, 2);
  g.globalAlpha = 1;
  g.font = '600 15.5px system-ui, sans-serif';
  g.lineWidth = 4;
  g.strokeStyle = token('bg');
  g.fillStyle = ink;
  for (const t of TOWNS) {
    const [dx, dy, align] = { r: [29, 5, 'left'], l: [-29, 5, 'right'], t: [0, -26, 'center'], b: [0, 36, 'center'] }[t.side];
    g.textAlign = align;
    g.strokeText(t.name, t.x + dx, t.y + dy);
    g.fillText(t.name, t.x + dx, t.y + dy);
  }
  return c;
}

// One soft light per region, side by side.
function lights() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 64 * REGIONS.length;
  c.height = 64;
  REGIONS.forEach((_, i) => {
    const [x, color] = [i * 64, token(`r${i}`)], fade = g.createRadialGradient(x + 32, 32, 3, x + 32, 32, 31);
    [[0, 85], [0.35, 45], [1, 0]].forEach(([at, much]) => fade.addColorStop(at, `color-mix(in srgb, ${color} ${much}%, transparent)`));
    g.fillStyle = fade;
    g.fillRect(x, 0, 64, 64);
  });
  return c;
}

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

// Where each player stands: behind the town, in rows of three.
function standing(s) {
  return new Map(s.players.map((p, i) => {
    const here = s.players.filter(o => o.town === p.town), n = here.indexOf(p), row = Math.floor(n / 3);
    const wide = Math.min(3, here.length - row * 3), [x, z] = spot(p.town);
    return [p.id, { x: x + (n % 3 - (wide - 1) / 2) * 34, z: z - 24 - row * 36 }];
  }));
}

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
    return { el, update() {}, infect() {}, point() {} };
  }
  const cam = createCamera(BOARD.width * 0.9, BOARD.height + 24);
  const fixed = painter.solids(), pieces = painter.solids(), people = painter.solids(), words = painter.flats(), waves = painter.flats(), glows = painter.flats(), shadows = painter.flats();
  fixed.fill(bake(fixedPieces()));
  words.fill(new Float32Array(sheet(0, 0, BOARD.width, BOARD.height, LAND + 0.4)));
  waves.fill(new Float32Array(sheet(0, 0, BOARD.width, BOARD.height, 0.4)));
  const printed = painter.image(printLand()), sea = painter.image(printSea()), shade = painter.image(smudge()), light = painter.image(lights());

  const cubes = REGIONS.map((_, i) => tint(`r${i}`).map(c => (c * 0.72 + 0.28) * 1.3));
  const color = { go: tint('accent'), aim: tint('ink'), clinic: tint('ink'), roof: tint('good') };
  let state = null, mine = null, go = [], aimed = -1, open = false, hand = null, turning = null, asked = false, view = '3d';
  let shown = null, hit = null, pointed = -1;
  const pawns = new Map();

  const wake = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };

  function placePieces() {
    const list = [];
    TOWNS.forEach((_, i) => {
      const [x, z] = spot(i);
      const fever = (shown ?? state.fever)[i];
      for (let n = 0; n < fever; n++) {
        const a = (150 - n * 120) * Math.PI / 180, r = 19;
        list.push({ shape: BOX, x: x + Math.cos(a) * r, y: LAND + 1, z: z + Math.sin(a) * r, size: [11, 11, 11], turn: 0.4 + n, color: cubes[TOWNS[i].region] });
      }
      if (i === pointed) list.push({ shape: SHAPES.ring, x, y: LAND, z, size: [1.2, 2, 1.2], color: color.aim });
      if (go.includes(i)) list.push({ shape: SHAPES.ring, x, y: LAND, z, size: i === aimed ? [1.25, 2, 1.25] : [1, 1, 1], color: i === aimed ? color.aim : color.go });
      if (state.clinics.includes(i)) {
        list.push({ shape: BOX, x: x - 25, y: LAND, z: z - 9, size: [14, 11, 14], color: color.clinic });
        list.push({ shape: SHAPES.roof, x: x - 25, y: LAND + 11, z: z - 9, turn: Math.PI / 4, color: color.roof });
      }
    });
    pieces.fill(bake(list));
  }

  // The light under the cubes. The city just hit flashes wide and fades.
  function placeGlows(now) {
    const list = [];
    (shown ?? state.fever).forEach((fever, i) => {
      const flash = i === hit?.town ? Math.max(0, 1 - (now - hit.start) / 700) : 0;
      if (!fever && !flash) return;
      const [x, z] = spot(i), { region } = TOWNS[i], wide = 62 + fever * 16 + flash * 130;
      for (const y of flash ? [LAND + 0.7, DISC + 9.5] : [LAND + 0.7]) list.push(sheet(x, z, wide, wide, y, (region + 0.02) / REGIONS.length, (region + 0.98) / REGIONS.length));
    });
    glows.fill(new Float32Array(list.flat()));
    return hit && now - hit.start < 700;
  }

  function frame(now) {
    asked = false;
    if (!state || !cam.w) return;
    let moving = false;
    if (turning) {
      const t = Math.min(1, (now - turning.start) / 450), e = t * t * (3 - 2 * t);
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
    if (placeGlows(now)) moving = true;
    cam.aim();
    people.fill(bake([...pawns.values()].map(p => ({ shape: SHAPES.pawn, x: p.x, y: p.y, z: p.z, color: p.color }))));
    const dark = [...pawns.values()].map(p => sheet(p.x + 4, p.z - 2, 38, 32, LAND + 0.8));
    state.clinics.forEach(i => { const [x, z] = spot(i); dark.push(sheet(x - 22, z - 11, 38, 34, LAND + 0.8)); });
    shadows.fill(new Float32Array(dark.flat()));
    const m = cam.matrix();
    painter.begin();
    painter.solid(m, fixed);
    painter.flat(m, sea, waves);
    painter.flat(m, printed, words);
    painter.flat(m, shade, shadows);
    painter.solid(m, pieces);
    painter.flat(m, light, glows);
    painter.solid(m, people);
    placeLabels();
    if (moving) wake();
  }

  function placeLabels() {
    for (const p of pawns.values()) {
      const [x, y] = cam.toScreen([p.x, p.y + 42, p.z]);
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
  const overPawn = (x, y) => { const p = mine && pawns.get(mine.id); return p && go.canAct && gap([p.x, p.y + 20, p.z], x, y) < Math.max(20, 26 * size()); };
  const overTown = (x, y) => go.find(i => { const [u, v] = spot(i); return gap([u, LAND, v], x, y) < Math.max(16, 24 * size()); }) ?? -1;
  const aim = i => { if (i !== aimed) { aimed = i; placePieces(); wake(); } };
  const keepNear = () => {
    const free = 1 - 0.75 / cam.zoom;
    cam.x = Math.max(-BOARD.width / 2 * free, Math.min(BOARD.width / 2 * free, cam.x));
    cam.z = Math.max(-BOARD.height / 2 * free, Math.min(BOARD.height / 2 * free, cam.z));
  };

  canvas.onpointerdown = e => {
    const [x, y] = at(e);
    turning = null;
    canvas.setPointerCapture(e.pointerId);
    hand = { x, y, lastX: x, lastY: y, moved: false, pawn: e.button === 0 && overPawn(x, y), turn: view === '3d' && (e.button === 2 || e.ctrlKey) };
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
        chip.style.setProperty('--own', `var(--p${i})`);
        chips.append(chip);
        pawns.set(p.id, { ...to, y: LAND, color: tint(`p${i}`), chip });
      }
      pawns.get(p.id).chip.className = s.phase === 'play' && p === current(s) ? 'now' : '';
    });
    placePieces();
    settle();
  }

  // Shows the board as it was at one moment of the night, with a flash on the city just hit. Null goes back to now.
  function infect(fever, town) {
    shown = fever;
    hit = town === undefined ? null : { town, start: performance.now() };
    if (state) { placePieces(); wake(); }
  }
  function point(town) {
    if (town === pointed || !state) return;
    pointed = town;
    placePieces();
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
  return { el, update, infect, point };
}
