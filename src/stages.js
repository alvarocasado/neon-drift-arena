// The Miami arenas: a stadium, a port, a rooftop and an art deco street. All of it is made up.
// What repeats is drawn in one go, and crowds and windows are only painted, to keep phones fast.
import * as THREE from '../vendor/three.module.js';
import { buildHotels, buildPalms, buildShore, buildSky, dice, placer, tiled } from './beach.js';
import { calm, flat, halo, light, picture } from './paint.js';

const TEAL = '#2ee6d6', PINK = '#ff4fa3', GOLD = '#ffc36b', LILAC = '#b18cff';
const paint = (color, more) => new THREE.MeshBasicMaterial({ color, ...more });
const cube = () => new THREE.BoxGeometry(1, 1, 1);

// The floor of an arena as one picture, drawn in metres with the middle at 0, 0.
function buildGround(stage, { wide, long, outline, color }, draw) {
  const SHARP = Math.min(10, 2048 / (Math.max(wide, long) * 2));
  const map = picture(Math.round(wide * 2 * SHARP), Math.round(long * 2 * SHARP), (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.scale(SHARP, SHARP);
    draw(g);
    // light from the walls on the floor
    g.beginPath();
    outline.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z));
    g.closePath();
    g.strokeStyle = color;
    for (const [width, alpha] of Array.from({ length: 10 }, (_, i) => [14 - i * 1.35, 0.018 + i * 0.003])) { g.globalAlpha = alpha; g.lineWidth = width; g.stroke(); }
    g.globalAlpha = 1;
  });
  map.anisotropy = 8;
  stage.add(flat(wide * 2, long * 2, paint('#ffffff', { map }), 0, 0.012, 0));
}

// The wall round an arena: a face lit from above, a bright line and a dark top. On the roof it is glass.
// A football pitch has gaps in it for the goals, and glass on top that keeps the ball in.
function buildEdge(stage, { outline, walls, color, goals, wide }, glass) {
  const HIGH = walls[0].h, n = outline.length;
  const out = outline.map(([x, z], i) => { // which way is outside at every corner
    const [ax, az] = outline[(i + n - 1) % n], [bx, bz] = outline[(i + 1) % n];
    let nx = bz - az, nz = ax - bx;
    if (nx * x + nz * z < 0) { nx = -nx; nz = -nz; }
    const far = Math.hypot(nx, nz), side = Math.hypot(x - ax, z - az), lean = Math.abs((nx * (x - ax) + nz * (z - az)) / (far * side));
    return [nx / far / Math.sqrt(1 - lean * lean), nz / far / Math.sqrt(1 - lean * lean)];
  });
  const ribbon = (from, to, material) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const [x, z] = outline[i % n], [nx, nz] = out[i % n];
      for (const [k, [far, y]] of [from, to].entries()) { pos.push(x + nx * far, y, z + nz * far); uv.push(i, k); }
      if (i < n && !(goals && Math.abs(x) === wide && x === outline[(i + 1) % n][0] && z * outline[(i + 1) % n][1] < 0 && Math.abs(z) < 20)) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    material.side = THREE.DoubleSide;
    stage.add(new THREE.Mesh(g, material));
  };
  const face = picture(4, 64, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    for (const [at, alpha] of [[0, 'cc'], [0.2, '66'], [1, '18']]) f.addColorStop(at, color + alpha);
    if (!glass) { g.fillStyle = '#0a0f1c'; g.fillRect(0, 0, w, h); }
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  ribbon([0, 0], [0, HIGH], paint('#ffffff', { map: face, transparent: !!glass, depthWrite: !glass }));
  ribbon([0, HIGH], [0.3, HIGH], paint(color));
  if (glass) return;
  if (goals) ribbon([0.3, HIGH], [0.3, 6], light(color, 0.07));
  ribbon([0.3, HIGH], [2.6, HIGH], paint('#12162a'));
  ribbon([2.6, HIGH], [2.6, 0], paint('#080b16'));
}

// A bright frame round the top of every block, so its edges are easy to read
function frames(place, boxes, material, thick = 0.22) {
  place(cube(), material, boxes.flatMap(([x, z, hx, hz, high]) => [
    { x, y: high, z: z - hz, scale: [hx * 2 + thick, thick, thick] }, { x, y: high, z: z + hz, scale: [hx * 2 + thick, thick, thick] },
    { x: x - hx, y: high, z, scale: [thick, thick, hz * 2 + thick] }, { x: x + hx, y: high, z, scale: [thick, thick, hz * 2 + thick] },
  ]));
}
const upright = ([x, z, hx, hz, high]) => ({ x, y: high / 2, z, scale: [hx * 2, high, hz * 2] });

// Sky that stays around you
const follows = (sky) => ({ x, z }) => { sky.position.x = x; sky.position.z = z; };

// The field is the arena, or a football pitch. stands: where the stands go round, when that is not right behind the wall.
function stadium(stage, arena) {
  const { color } = arena, { wide, long } = arena.stands ?? arena, place = placer(stage), rnd = dice(31);
  buildEdge(stage, arena);
  stage.add(flat(560, 560, paint('#0b0a16'), 0, -0.1, 0)); // any closer and it shows through the field
  buildGround(stage, arena, (g) => {
    for (let i = -10; i < 10; i++) { // mown stripes
      g.fillStyle = i % 2 ? '#06261d' : '#083226';
      g.fillRect(i * 10, -long, 10, long * 2);
    }
    for (const [x, z] of [[-60, -34], [60, -34], [-60, 34], [60, 34], [0, 0]]) { // under the floodlights
      const f = g.createRadialGradient(x, z, 0, x, z, 46);
      f.addColorStop(0, '#b9ffe03c');
      f.addColorStop(1, '#b9ffe000');
      g.fillStyle = f;
      g.fillRect(-wide, -long, wide * 2, long * 2);
    }
    g.strokeStyle = '#d6ffee';
    g.globalAlpha = 0.75;
    g.lineWidth = 0.45;
    if (arena.goals) {
      for (const side of [-1, 1]) for (const [deep, half] of [[20, 26], [8, 17]]) g.strokeRect(side > 0 ? arena.wide - deep : -arena.wide, -half, deep, half * 2);
      g.beginPath();
      g.moveTo(0, -arena.long);
      g.lineTo(0, arena.long);
      g.stroke();
    } else {
      for (let x = -60; x <= 60; x += 20) { g.beginPath(); g.moveTo(x, -42); g.lineTo(x, 42); g.stroke(); }
      g.strokeRect(-60, -42, 120, 84);
    }
    g.beginPath();
    g.arc(0, 0, 12, 0, 7);
    g.stroke();
    g.globalAlpha = 1;
  });

  // The stands go round in four parts, with palms in the gaps between them. Each tier leans back and holds a painted crowd.
  const people = (seed) => picture(1024, 128, (g, w, h) => {
    const dice1 = dice(seed);
    g.fillStyle = '#0d0b1c';
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let x = 2; x < w; x += 7) {
      if (dice1() < 0.12) continue;
      const y = row * 16 + 4;
      g.fillStyle = ['#ff6fb0', '#3fd8cd', '#ffd08a', '#a78bff', '#e8f6ff', '#5a5f86', '#454a6e'][Math.floor(dice1() * 7)];
      g.globalAlpha = 0.35 + dice1() * 0.5;
      g.fillRect(x, y + 4, 5, 8);
      g.fillStyle = '#d9a98c';
      g.fillRect(x + 1, y, 3, 4);
    }
    g.globalAlpha = 1;
  });
  const flash = picture(512, 128, (g, w, h) => {
    const dice2 = dice(77);
    g.fillStyle = '#000000';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(dice2() * w, dice2() * h, 1.5 + dice2() * 2, 0, 7); g.fill(); }
  });
  const ledge = picture(2048, 64, (g, w, h) => {
    g.fillStyle = '#070b14';
    g.fillRect(0, 0, w, h);
    g.font = '700 42px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    g.textBaseline = 'middle';
    ['NEON DRIFT ARENA', 'PALMERA STADIUM', 'MIAMI NIGHTS', 'LUZ MAR'].forEach((text, i) => { g.fillStyle = [TEAL, PINK, GOLD, LILAC][i]; g.fillText(text, 30 + (i * w) / 4, h / 2 + 2); });
  });
  for (const t of [flash, ledge]) t.wrapS = t.wrapT = THREE.RepeatWrapping;

  const GAP = 0.13, PART = 22;
  // One strip round the stands between two edges, each [metres outside the wall, height].
  const strip = (from, to, material, repeat) => {
    const pos = [], uv = [], idx = [];
    for (let part = 0; part < 4; part++) {
      const start = (part * Math.PI) / 2 - Math.PI / 4 + GAP, span = Math.PI / 2 - GAP * 2;
      for (let i = 0; i <= PART; i++) {
        const a = start + (i / PART) * span;
        for (const [k, [out, y]] of [from, to].entries()) { pos.push(Math.sin(a) * (wide + out), y, Math.cos(a) * (long + out)); uv.push((-(part + i / PART) * repeat) / 4, k); }
        const n = (part * (PART + 1) + i) * 2;
        if (i < PART) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    stage.add(mesh);
  };
  const crowd = people(3), two = THREE.DoubleSide;
  crowd.wrapS = THREE.RepeatWrapping;
  crowd.anisotropy = 4;
  strip([9.5, 0], [9.5, 2.2], paint('#ffffff', { map: ledge, side: two }), 8);
  strip([10, 2.2], [19, 8], paint('#ffffff', { map: crowd, side: two }), 12);
  strip([19, 8], [19, 9.6], paint('#ffffff', { map: ledge, side: two }), 8);
  strip([19.5, 9.6], [29, 17], paint('#ffffff', { map: crowd, side: two }), 12);
  strip([29, 17], [29, 17.7], paint(color, { side: two }), 1);
  strip([29.2, 0], [29.2, 17], paint('#0b0918', { side: two }), 1);
  strip([10, 2.35], [19, 8.15], light('#ffffff', 0.9, { map: flash, side: two }), 26);
  strip([19.5, 9.75], [29, 17.15], light('#ffffff', 0.9, { map: flash, side: two }), 26);

  // Floodlights in the gaps
  const masts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ x: x * (wide + 24) * Math.SQRT1_2, z: z * (long + 24) * Math.SQRT1_2 }));
  place(cube(), paint('#2a2740'), masts.map((m) => ({ ...m, y: 14, scale: [0.9, 28, 0.9] })));
  const lamps = picture(128, 64, (g, w, h) => {
    g.fillStyle = '#1a1830';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) { g.beginPath(); g.arc(12 + x * 21, 11 + y * 21, 8, 0, 7); g.fill(); }
  });
  place(cube(), paint('#ffffff', { map: lamps, fog: false }), masts.map((m) => ({ ...m, y: 29, turn: Math.atan2(-m.x, -m.z), scale: [11, 5.5, 0.6] })));
  for (const { x, z } of masts) {
    const glow = halo('#dffcff', 0.6);
    glow.position.set(x * 0.98, 29, z * 0.98);
    glow.scale.set(38, 26, 1);
    stage.add(glow);
  }
  buildPalms(place, masts.flatMap(({ x, z }) => [[-0.1, 6], [0.07, -3], [-0.02, 12], [0.12, 9]].map(([turn, out]) => {
    const a = Math.atan2(x, z) + turn, far = Math.hypot(x, z) + out - 7;
    return { x: Math.sin(a) * far, z: Math.cos(a) * far, turn: rnd() * 6.3, scale: 1.1 + rnd() * 0.5 };
  })));

  const sky = follows(buildSky(stage));
  let time = 0;
  return (at, dt) => {
    sky(at);
    if (calm) return;
    time += dt;
    ledge.offset.x = time * 0.012;
    const beat = Math.floor(time * 7); // cameras flash in the crowd
    flash.offset.set((beat * 0.37) % 1, (beat * 0.61) % 1);
  };
}

function port(stage, arena) {
  const { wide, long, boxes, shore } = arena, place = placer(stage), rnd = dice(41);
  buildEdge(stage, arena);
  buildGround(stage, arena, (g) => {
    g.fillStyle = '#0b0f1a';
    g.fillRect(-wide, -long, wide * 2, long * 2);
    const speck = dice(6);
    for (let i = 0; i < 1500; i++) { g.fillStyle = speck() < 0.5 ? '#10172650' : '#05080f80'; g.fillRect((speck() - 0.5) * wide * 2, (speck() - 0.5) * long * 2, 1.4, 1.4); }
    g.lineWidth = 0.3;
    g.globalAlpha = 0.5;
    g.strokeStyle = '#2b6f85';
    for (let x = -80; x <= 80; x += 10) { g.beginPath(); g.moveTo(x, -long); g.lineTo(x, long); g.stroke(); }
    for (let z = -60; z <= 60; z += 10) { g.beginPath(); g.moveTo(-wide, z); g.lineTo(wide, z); g.stroke(); }
    g.globalAlpha = 0.8;
    g.strokeStyle = '#ffb43d';
    for (const [x, z, hx, hz] of boxes) g.strokeRect(x - hx - 1, z - hz - 1, hx * 2 + 2, hz * 2 + 2);
    g.globalAlpha = 1;
    for (const [x, z, , , high] of boxes) { // light on the ground round the stacks
      const f = g.createRadialGradient(x, z, 0, x, z, 20);
      f.addColorStop(0, high > 3 ? '#ff4fa330' : '#2ee6d630');
      f.addColorStop(1, '#00000000');
      g.fillStyle = f;
      g.fillRect(x - 20, z - 20, 40, 40);
    }
  });

  // Containers: ribbed steel boxes in five colours, one box on top of the other.
  const ribs = picture(256, 64, (g, w, h) => {
    g.fillStyle = '#c9c9d6';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = '#7d7d92'; g.fillRect(x, 0, 7, h); }
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, 4);
    g.fillStyle = '#3a3a4c';
    g.fillRect(0, h - 6, w, 6);
  });
  const steel = paint('#ffffff', { map: ribs }), lid = paint('#8a8aa4'), COLORS = ['#b03468', '#17807c', '#a8682a', '#5b46a8', '#2a62a0'].map((c) => new THREE.Color(c));
  const outside = []; // more stacks behind the wall, on the land side
  for (let z = -58; z <= 58; z += 8) for (const x of [-wide - 24, -wide - 50]) outside.push([x, z, 12.2, 3, 2.7 * (1 + Math.floor(rnd() * 4))]);
  for (let x = -70; x <= 60; x += 27) for (const z of [-long - 15, long + 15]) outside.push([x, z, 12.2, 3, 2.7 * (1 + Math.floor(rnd() * 3))]);
  const every = [...boxes, ...outside].flatMap(([x, z, hx, hz, high]) => Array.from({ length: Math.round(high / 2.7) }, (_, k) => (
    // every box lies along x and is turned when it has to lie along z
    { x, y: 1.35 + k * 2.7, z, turn: hx > hz ? 0 : Math.PI / 2, scale: [Math.max(hx, hz) * 2, 2.62, Math.min(hx, hz) * 2] })));
  const stacks = place(cube(), [steel, steel, lid, lid, steel, steel], every);
  every.forEach((_, i) => stacks.setColorAt(i, COLORS[Math.floor(rnd() * COLORS.length)]));
  frames(place, boxes.filter((b) => b[4] > 3), paint(PINK));
  frames(place, boxes.filter((b) => b[4] < 3), paint(TEAL));

  // Cranes on the quay reach out over the water.
  const cranes = [-46, 0, 46].map((z) => ({ x: shore - 7, z })), beams = [], lines = [];
  for (const { x, z } of cranes) {
    for (const dx of [-4, 4]) for (const dz of [-7, 7]) beams.push({ x: x + dx, y: 13, z: z + dz, scale: [1, 26, 1] });
    for (const dz of [-7, 7]) beams.push({ x, y: 14, z: z + dz, scale: [9, 0.9, 0.9] });
    for (const dx of [-4, 4]) beams.push({ x: x + dx, y: 26, z, scale: [1.2, 1.4, 15] });
    beams.push({ x: x + 14, y: 27, z, scale: [54, 1.5, 3] }, { x: x - 2, y: 32, z, scale: [1.2, 10, 1.2] }, { x: x - 6, y: 24.4, z, scale: [5, 3.4, 4] });
    lines.push({ x: x + 14, y: 27.95, z: z - 1.5, scale: [54, 0.25, 0.25] }, { x: x + 14, y: 27.95, z: z + 1.5, scale: [54, 0.25, 0.25] });
    for (const dz of [-7, 7]) lines.push({ x: x - 4.6, y: 13, z: z + dz, scale: [0.2, 26, 0.2] });
    for (const [y, dx] of [[37.5, -2], [28.6, 41]]) {
      const lamp = halo('#ff3040', 1);
      lamp.position.set(x + dx, y, z);
      lamp.scale.setScalar(5);
      stage.add(lamp);
    }
  }
  place(cube(), paint('#a04a3c'), beams);
  place(cube(), paint(GOLD, { fog: false }), lines);

  // Two cruise ships in the harbour, with rows of lit cabins.
  const cabins = tiled(256, 64, (g, w, h) => {
    g.fillStyle = '#e9e6f5';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#6f6a92';
    g.fillRect(0, 0, w, 12);
    const lit = dice(13);
    for (let x = 6; x < w; x += 16) { g.fillStyle = lit() < 0.7 ? '#ffd089' : '#2a2648'; g.fillRect(x, 24, 10, 22); }
  }, 6, 1);
  const hull = paint('#241a45', { fog: false }), white = paint('#8f8ab8', { fog: false }), rooms = paint('#a9a4cf', { map: cabins, fog: false });
  const ships = [{ z: -62, x: shore + 46, neon: TEAL }, { z: 66, x: shore + 58, neon: PINK }], decks = [];
  for (const { x, z, neon } of ships) {
    const shape = new THREE.Shape([[-9, -48], [9, -48], [9, 36], [0, 56], [-9, 36]].map(([a, b]) => new THREE.Vector2(a, b)));
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 7, bevelEnabled: false }).rotateX(Math.PI / 2), hull);
    body.position.set(x, 7, z);
    stage.add(body);
    for (let k = 0; k < 5; k++) decks.push({ x, y: 8.4 + k * 2.8, z: z - 5 - k * 1.5, turn: Math.PI / 2, scale: [74 - k * 8, 2.8, 15 - k * 1.6] });
    place(cube(), paint(neon, { fog: false }), [
      ...Array.from({ length: 6 }, (_, k) => ({ x: x - 7.6 + k * 0.8, y: 7.1 + k * 2.8, z: z - 5 - k * 1.5, scale: [0.3, 0.35, 76 - k * 8] })),
      { x: x - 9.1, y: 5.6, z: z - 6, scale: [0.2, 0.3, 84] }, { x, y: 27.4, z: z - 26, scale: [5.2, 0.6, 8.2] },
    ]);
    place(cube(), hull, [{ x, y: 25, z: z - 26, scale: [5, 7, 8] }]);
  }
  place(cube(), [rooms, rooms, white, white, rooms, rooms], decks);

  const ground = tiled(64, 64, (g, w) => { g.fillStyle = '#0a0d18'; g.fillRect(0, 0, w, w); g.strokeStyle = '#1b2942'; g.lineWidth = 2; g.strokeRect(0, 0, w, w); }, 57, 57);
  const wash = buildShore(stage, shore, ground), sky = follows(buildSky(stage));
  return (at, dt) => { sky(at); wash(at.z, dt); };
}

function roof(stage, arena) {
  const { wide, long, outline, boxes, color } = arena, place = placer(stage), rnd = dice(53), DEEP = 90;
  buildEdge(stage, arena, true);
  buildGround(stage, arena, (g) => {
    g.fillStyle = '#10111f';
    g.fillRect(-wide, -long, wide * 2, long * 2);
    g.strokeStyle = '#232743';
    g.lineWidth = 0.25;
    for (let x = -60; x <= 60; x += 6) { g.beginPath(); g.moveTo(x, -60); g.lineTo(x, 60); g.moveTo(-60, x); g.lineTo(60, x); g.stroke(); }
    const ring = (r, width, shade, alpha) => { g.globalAlpha = alpha; g.strokeStyle = shade; g.lineWidth = width; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
    ring(24, 4, TEAL, 0.1);
    ring(24, 0.9, TEAL, 0.95);
    ring(27, 0.35, '#ffffff', 0.5);
    for (const [grow, alpha] of [[1.4, 0.1], [0, 0.95]]) { // the big H
      g.globalAlpha = alpha;
      g.fillStyle = grow ? color : '#eafcff';
      for (const [x, z, w, h] of [[-9, -12, 4, 24], [5, -12, 4, 24], [-5, -2, 10, 4]]) g.fillRect(x - grow, z - grow, w + grow * 2, h + grow * 2);
    }
    g.globalAlpha = 1;
  });
  // The tower under it, then a long way down to the streets.
  const windows = tiled(128, 128, (g, w) => {
    g.fillStyle = '#0a0a18';
    g.fillRect(0, 0, w, w);
    const lit = dice(19);
    for (let x = 4; x < w; x += 16) for (let y = 4; y < w; y += 16) { g.globalAlpha = 0.3 + lit() * 0.7; g.fillStyle = lit() < 0.45 ? ['#ffd089', '#7fd8ff', '#ff9ccb'][Math.floor(lit() * 3)] : '#15152c'; g.fillRect(x, y, 9, 10); }
    g.globalAlpha = 1;
  }, 1, 1);
  const below = new THREE.Mesh(new THREE.CylinderGeometry(wide + 1.6, wide + 1.6, DEEP, outline.length, 1, true), paint('#8a88b0', { map: windows }));
  below.position.y = -DEEP / 2;
  stage.add(below);
  const streets = tiled(256, 256, (g, w) => {
    g.fillStyle = '#05060f';
    g.fillRect(0, 0, w, w);
    const lit = dice(29);
    for (const [size, shade] of [[26, '#1c1030'], [5, '#ff9a5c']]) { g.fillStyle = shade; g.fillRect(0, w / 2 - size / 2, w, size); g.fillRect(w / 2 - size / 2, 0, size, w); }
    for (let i = 0; i < 160; i++) { g.fillStyle = ['#ffd089', '#7fd8ff', '#ff6fb0'][Math.floor(lit() * 3)]; g.globalAlpha = 0.6; g.fillRect(lit() * w, lit() * w, 3, 3); }
    g.globalAlpha = 1;
  }, 14, 14);
  stage.add(flat(620, 620, paint('#9a90b8', { map: streets, fog: false }), 0, -DEEP, 0));

  // Towers all around. Most end below the roof, some rise above it.
  const towers = [];
  for (let i = 0; i < 160 && towers.length < 60; i++) {
    const a = rnd() * 6.283, far = wide + 26 + rnd() * 120, x = Math.sin(a) * far, z = Math.cos(a) * far, size = 13 + rnd() * 12;
    if (towers.some((t) => Math.hypot(t.x - x, t.z - z) < (t.size + size) * 0.8)) continue;
    towers.push({ x, z, size, top: rnd() < 0.45 ? 8 + rnd() * 34 : -16 + rnd() * 15, turn: Math.floor(rnd() * 4) * 0.26 });
  }
  const tall = windows.clone();
  tall.repeat.set(2, 9);
  const face = paint('#c4c0e8', { map: tall }), top = paint('#171430');
  place(cube(), [face, face, top, top, face, face], towers.map(({ x, z, size, top: y, turn }) => ({ x, y: (y - DEEP) / 2, z, turn, scale: [size, y + DEEP, size] })));
  [TEAL, PINK, GOLD, LILAC].forEach((neon, k) => place(cube(), paint(neon), towers.filter((_, i) => i % 4 === k).map(({ x, z, size, top: y, turn }) => ({ x, y, z, turn, scale: [size + 0.5, 0.5, size + 0.5] }))));
  place(cube(), top, towers.map(({ x, z, size, top: y, turn }) => ({ x, y: y + 0.3, z, turn, scale: [size - 0.6, 0.5, size - 0.6] })));

  // Air vents to hide behind
  const grille = picture(128, 64, (g, w, h) => {
    g.fillStyle = '#1b1c33';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#35375c';
    for (let y = 14; y < h - 6; y += 9) g.fillRect(8, y, w - 16, 4);
  });
  const vent = paint('#ffffff', { map: grille });
  place(cube(), [vent, vent, paint('#22243f'), vent, vent, vent], boxes.map(upright));
  frames(place, boxes, paint(TEAL));
  // Red lamps round the edge, as every helipad has
  outline.forEach(([x, z], i) => {
    if (i % 3) return;
    const lamp = halo('#ff3040', 0.9);
    lamp.position.set(x * 1.03, 2.2, z * 1.03);
    lamp.scale.setScalar(3.4);
    stage.add(lamp);
  });
  const sky = buildSky(stage);
  sky.position.y = 10;
  sky.scale.y = 1.5;
  return follows(sky);
}

function deco(stage, arena) {
  const { wide, long, boxes, shore } = arena, place = placer(stage), rnd = dice(61), BEACH = 18;
  buildEdge(stage, arena);
  buildGround(stage, arena, (g) => {
    g.fillStyle = '#0c0d1a';
    g.fillRect(-wide, -long, wide * 2, long * 2);
    g.fillStyle = '#2a1838'; // the pavement by the hotels, in pink tiles
    g.fillRect(-wide, -long, wide - 27, long * 2);
    g.fillStyle = '#4a2350';
    for (let z = -long; z < long; z += 4) for (let x = -wide; x < -28; x += 4) if ((x + z) % 8) g.fillRect(x + 0.15, z + 0.15, 3.7, 3.7);
    g.fillStyle = '#3a2a35'; // the strip of beach
    g.fillRect(BEACH, -long, wide - BEACH, long * 2);
    const grain = dice(8);
    for (let i = 0; i < 2600; i++) { g.fillStyle = grain() < 0.5 ? '#5a4148' : '#2a1d2a'; g.fillRect(BEACH + grain() * (wide - BEACH), (grain() - 0.5) * long * 2, 0.5, 0.5); }
    g.fillStyle = TEAL;
    g.globalAlpha = 0.8;
    g.fillRect(BEACH - 0.2, -long, 0.35, long * 2);
    g.fillStyle = PINK;
    g.fillRect(-27.2, -long, 0.35, long * 2);
    g.globalAlpha = 0.7;
    g.fillStyle = '#ffe9a8';
    for (const x of [-15.5, 4.5]) for (let z = -long + 4; z < long; z += 9) g.fillRect(x, z, 0.3, 4.5);
    g.fillStyle = '#eafcff'; // crossings
    for (const z of [-44, 0, 44]) for (let x = -20; x < 10; x += 2.4) if (x < -8.6 || x > -4) g.fillRect(x, z - 2, 1.2, 4);
    g.globalAlpha = 1;
    for (const [x, z, , , , kind] of boxes) {
      const f = g.createRadialGradient(x, z, 0, x, z, 9);
      f.addColorStop(0, kind === 'car' ? '#7fd8ff38' : '#ff4fa338');
      f.addColorStop(1, '#00000000');
      g.fillStyle = f;
      g.fillRect(x - 9, z - 9, 18, 18);
    }
  });

  // Planters down the middle, each with palms and lights
  const planters = boxes.filter((b) => b[5] === 'planter');
  place(cube(), paint('#2b1636'), planters.map(upright));
  frames(place, planters, paint(PINK));
  const palms = planters.flatMap(([x, z, , hz, high]) => [-hz + 2, hz - 2].map((dz) => ({ x, y: high, z: z + dz, turn: rnd() * 6.3, scale: 0.9 + rnd() * 0.2 })));
  for (let z = -long + 6; z < long; z += 15) palms.push({ x: wide + 6 + rnd() * 3, z: z + rnd() * 5, turn: rnd() * 6.3, scale: 0.9 + rnd() * 0.4 });
  buildPalms(place, palms);
  buildHotels(place, [
    ...Array.from({ length: 10 }, (_, i) => ({ x: -wide - 16, z: -101 + i * 22.4, turn: Math.PI / 2, kind: (i * 2) % 5 })),
    { x: -12, z: -long - 18, turn: 0, kind: 2 }, { x: -12, z: long + 18, turn: Math.PI, kind: 4 },
  ]);
  parkedCars(place, boxes.filter((b) => b[5] === 'car'));

  const wash = buildShore(stage, shore), sky = follows(buildSky(stage));
  return (at, dt) => { sky(at); wash(at.z, dt); };
}

// Parked cars in the spirit of the fifties: a long round body, a small roof, fins and lots of chrome. Our own shape.
function parkedCars(place, spots) {
  const slab = (points, half) => { // a side view, pulled wide. points: [along, up]
    const shape = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(shape, { depth: half * 2, bevelEnabled: false }).translate(0, 0, -half).rotateY(-Math.PI / 2);
  };
  const body = slab([[-2.45, 0.35], [2.4, 0.35], [2.5, 0.6], [2.35, 0.82], [0.8, 0.92], [-1.2, 0.92], [-2.0, 0.95], [-2.6, 1.12], [-2.5, 0.7]], 0.98);
  const roof = slab([[0.75, 0.92], [0.2, 1.34], [-0.85, 1.36], [-1.35, 0.92]], 0.76);
  const top = slab([[0.22, 1.34], [-0.87, 1.36], [-0.87, 1.42], [0.18, 1.4]], 0.8);
  const at = spots.map(([x, z], i) => ({ x, z, turn: i % 3 ? 0 : Math.PI }));
  const paints = ['#ff8fbf', '#7fe3d8', '#ffd59a', '#b9a4ff', '#9fd4ff'].map((c) => new THREE.Color(c));
  const shells = place(body, paint('#b9b9c8'), at);
  at.forEach((_, i) => shells.setColorAt(i, paints[i % paints.length]));
  place(roof, paint('#0b1020'), at);
  const tops = place(top, paint('#ffffff'), at);
  at.forEach((_, i) => tops.setColorAt(i, paints[(i + 2) % paints.length]));
  const part = (x, y, z, scale) => at.map((c) => { const cos = Math.cos(c.turn), sin = Math.sin(c.turn); return { x: c.x + x * cos + z * sin, y, z: c.z - x * sin + z * cos, turn: c.turn, scale }; });
  place(cube(), paint('#eafcff'), [...part(0, 0.5, 2.5, [1.9, 0.12, 0.12]), ...part(0, 0.5, -2.5, [1.9, 0.12, 0.12]), ...part(0.99, 0.72, 0, [0.04, 0.06, 4.4]), ...part(-0.99, 0.72, 0, [0.04, 0.06, 4.4])]);
  place(cube(), paint('#ff3050'), [...part(0.8, 0.95, -2.58, [0.16, 0.24, 0.1]), ...part(-0.8, 0.95, -2.58, [0.16, 0.24, 0.1])]);
  place(new THREE.CylinderGeometry(0.36, 0.36, 2, 14).rotateZ(Math.PI / 2), [paint('#0a0a12'), paint('#d8dcea'), paint('#d8dcea')], [...part(0, 0.36, 1.5, 1), ...part(0, 0.36, -1.5, 1)]);
}

export const STAGES = { stadium, port, roof, deco };
