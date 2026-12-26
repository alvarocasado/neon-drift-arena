// Miami Beach at night: sand, the ocean under a moon, palm trees and neon hotels.
// The hotels and their names are made up. Everything of a kind is drawn in one go, to keep phones fast.
import * as THREE from '../vendor/three.module.js';
import { calm, dot, flat, light, picture } from './paint.js';
import { ROAD } from './track.js';

const PINK = '#ff4fa3', TEAL = '#2ee6d6', GOLD = '#ffc36b', LILAC = '#b18cff', BLUE = '#5fb4ff';

// The same numbers every time, so a map always looks the same
export function dice(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function tiled(w, h, draw, across, down) {
  const t = picture(w, h, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(across, down);
  t.anisotropy = 8;
  return t;
}

// Sand up to the shore, wet sand, foam, and water with light on the waves.
// The land can also have a floor of its own.
export function buildShore(stage, shore, floor) {
  const sand = floor ?? tiled(256, 256, (g, w) => {
    g.fillStyle = '#140d1c';
    g.fillRect(0, 0, w, w);
    const rnd = dice(5);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rnd() < 0.5 ? '#241729' : '#0d0914';
      g.fillRect(rnd() * w, rnd() * w, 2, 2);
    }
    g.strokeStyle = '#6b2f6e';
    for (const [width, alpha] of [[10, 0.12], [2, 0.7]]) { g.globalAlpha = alpha; g.lineWidth = width; g.strokeRect(0, 0, w, w); }
  }, 72, 72);
  const land = flat(576, 576, new THREE.MeshBasicMaterial({ map: sand }), shore - 288, 0, 0);

  const waves = tiled(256, 256, (g, w) => {
    g.fillStyle = '#04141f';
    g.fillRect(0, 0, w, w);
    const rnd = dice(9);
    for (let i = 0; i < 150; i++) {
      g.fillStyle = rnd() < 0.75 ? '#0f5266' : rnd() < 0.5 ? '#7a2f68' : '#38c4cf';
      g.globalAlpha = 0.25 + rnd() * 0.5;
      g.fillRect(rnd() * w, rnd() * w, 1.5, 14 + rnd() * 46); // long along the beach
    }
  }, 8, 16);
  const sea = flat(300, 600, new THREE.MeshBasicMaterial({ map: waves }), shore + 150, -0.01, 0);
  const foam = flat(5, 600, light(TEAL, 0.5, { map: tiled(64, 8, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, w, 0);
    for (const [at, color] of [[0, '#000000'], [0.45, '#3a3a3a'], [0.55, '#ffffff'], [0.65, '#202020'], [1, '#000000']]) f.addColorStop(at, color);
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  }, 1, 1) }), shore, 0.03, 0);
  const shine = flat(230, 34, light('#ffe2c4', 0.4, { map: dot }), shore + 100, 0.04, 0); // the moon on the water
  stage.add(land, sea, foam, shine);

  let time = 0;
  return (z, dt) => {
    shine.position.z = z;
    if (calm) return;
    time += dt;
    waves.offset.set(-time * 0.02, Math.sin(time * 0.3) * 0.02);
    foam.position.x = shore + Math.sin(time * 0.7) * 1.1;
  };
}

// The sky goes round once. The ocean and the moon are on one side, the town is on the other.
export function buildSky(stage) {
  const rnd = dice(11);
  const sky = picture(2048, 256, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [[0, '#05080f'], [0.5, '#1a0f36'], [0.8, '#5c1a5e'], [0.93, '#c23a6b'], [1, '#ff8a5c']]) f.addColorStop(at, color);
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 220; i++) { g.globalAlpha = 0.2 + rnd() * 0.6; g.fillRect(rnd() * w, rnd() * h * 0.5, 1.5, 1.5); }
    g.globalAlpha = 1;
    // The picture is stretched sideways on the sky, so the moon is drawn narrow.
    g.save();
    g.translate(w * 0.25, 118);
    g.scale(0.39, 1);
    const glow = g.createRadialGradient(0, 0, 10, 0, 0, 118);
    glow.addColorStop(0, '#ffe9cfb0');
    glow.addColorStop(1, '#ffe9cf00');
    g.fillStyle = glow;
    g.fillRect(-120, -118, 240, 236);
    g.fillStyle = '#fff3de';
    g.beginPath();
    g.arc(0, 0, 26, 0, 7);
    g.fill();
    g.restore();
    for (let x = w * 0.47; x < w * 1.03;) {
      const wide = 16 + rnd() * 30, tall = 22 + rnd() ** 2 * 90, top = h - tall;
      g.fillStyle = '#120b22';
      g.fillRect(x % w, top, wide, tall);
      g.fillStyle = [PINK, TEAL, GOLD, LILAC][Math.floor(rnd() * 4)];
      for (let a = x + 4; a < x + wide - 4; a += 5) for (let b = top + 6; b < h - 4; b += 7) {
        if (rnd() < 0.28) { g.globalAlpha = 0.3 + rnd() * 0.5; g.fillRect(a % w, b, 2, 3); }
      }
      g.globalAlpha = 1;
      if (rnd() < 0.5) g.fillRect(x % w, top, wide, 2);
      x += wide + rnd() * 14;
    }
  });
  sky.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 70, 48, 1, true), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.position.y = 34;
  dome.renderOrder = -1;
  stage.add(dome);
  return dome;
}

// One palm as a single shape: a leaning trunk and nine bent leaves, lit from below.
function palm() {
  const pos = [], color = [], c = new THREE.Color();
  const put = (p, shade) => { pos.push(...p); c.set(shade); color.push(c.r, c.g, c.b); };
  const quad = (a, b, d, e, low, high) => { put(a, low); put(b, low); put(d, high); put(a, low); put(d, high); put(e, high); };
  const lean = (t) => [t * t * 1.3, t * 7.6, 0], shades = ['#ff5fae', '#a13a7c', '#5a2a5e', '#38204a', '#2c1b3f'];
  for (let s = 0; s < 4; s++) for (let k = 0; k < 5; k++) {
    const at = (t, a) => { const [x, y, z] = lean(t), r = 0.3 - t * 0.13; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
    const a = (k / 5) * Math.PI * 2, b = ((k + 1) / 5) * Math.PI * 2;
    quad(at(s / 4, a), at(s / 4, b), at((s + 1) / 4, b), at((s + 1) / 4, a), shades[s], shades[s + 1]);
  }
  const [tx, ty] = lean(1), leaf = ['#0f6f6b', '#16a394', '#2ee6d6', '#9dfff0'];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + (k % 2) * 0.2, long = 3.1 + (k % 3) * 0.35, cos = Math.cos(a), sin = Math.sin(a);
    const at = (t, side) => {
      const far = t * long, wide = Math.sin(Math.PI * (0.12 + t * 0.88)) * 0.42 * side;
      return [tx + cos * far - sin * wide, ty + Math.sin(t * 2.2) * 0.9 - t * t * 2 - Math.abs(side) * 0.16, sin * far + cos * wide];
    };
    for (let s = 0; s < 3; s++) for (const side of [-1, 1]) quad(at(s / 3, 0), at(s / 3, side), at((s + 1) / 3, side), at((s + 1) / 3, 0), leaf[s], leaf[s + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

// name, height, wall, main light, second light, floors
const HOTELS = [
  ['LUZ MAR', 13, '#2b1430', PINK, TEAL, 4],
  ['OLA NOVA', 10, '#0f2433', TEAL, PINK, 3],
  ['VELORA', 16, '#1d1638', LILAC, GOLD, 5],
  ['CORALIN', 10, '#331a1c', GOLD, PINK, 3],
  ['PALMETA', 13, '#10203a', BLUE, LILAC, 4],
];
const WIDE = 18, DEEP = 9;

// The front of a hotel: rows of windows with a light over each, rounded stripes and a sign in the middle.
const front = ([name, , wall, main, second, floors]) => picture(512, 384, (g, w, h) => {
  const glow = (color, size, draw) => { g.save(); g.shadowColor = g.fillStyle = g.strokeStyle = color; g.shadowBlur = size; draw(); draw(); g.restore(); };
  g.fillStyle = wall;
  g.fillRect(0, 0, w, h);
  const rnd = dice(name.length * 77 + floors), row = (h - 90) / floors;
  for (let f = 0; f < floors; f++) {
    const y = 24 + f * row;
    for (const from of [22, w / 2 + 62]) for (let k = 0; k < 4; k++) {
      g.fillStyle = rnd() < 0.55 ? ['#ffd9a0', '#ffb3c8', '#a5e8ff'][Math.floor(rnd() * 3)] : '#0a0812';
      g.fillRect(from + k * 44, y + 14, 30, row - 30);
    }
    for (const from of [14, w / 2 + 54]) glow(f % 2 ? second : main, 12, () => g.fillRect(from, y + 4, 186, 4));
  }
  g.fillStyle = '#0a0812';
  g.fillRect(w / 2 - 44, 0, 88, h);
  glow(main, 16, () => { for (const x of [-46, 42]) g.fillRect(w / 2 + x, 0, 4, h - 60); });
  g.font = '700 34px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const letters = [...name], gap = Math.min(40, (h - 100) / letters.length);
  glow(second, 14, () => letters.forEach((letter, i) => g.fillText(letter, w / 2, 26 + i * gap)));
  glow(second, 18, () => g.fillRect(0, h - 58, w, 5)); // the roof over the terrace
  g.fillStyle = '#ffcf9a';
  g.globalAlpha = 0.5;
  g.fillRect(16, h - 46, w - 32, 40);
  g.globalAlpha = 1;
  g.fillStyle = wall;
  for (let x = 40; x < w; x += 62) g.fillRect(x, h - 50, 10, 50);
});

// Draws many copies of one shape in one go. spots: { x, y, z, turn, scale }, where scale is a number or [x, y, z].
export function placer(stage) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const place = (geometry, material, spots) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, spots.length));
    mesh.count = spots.length;
    mesh.frustumCulled = false;
    spots.forEach(({ x, y = 0, z, turn = 0, scale = 1 }, i) => mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q.setFromAxisAngle(up, turn), size.set(...(scale.length ? scale : [scale, scale, scale])))));
    stage.add(mesh);
    return mesh;
  };
  return place;
}

const pool = (wide, deep) => new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2);

// hotels: { x, z, turn, kind }, where kind is a number in HOTELS
export function buildHotels(place, hotels) {
  HOTELS.forEach((hotel, kind) => {
    const [, high, wall, main] = hotel, here = hotels.filter((h) => h.kind === kind);
    const face = new THREE.MeshBasicMaterial({ map: front(hotel) }), side = new THREE.MeshBasicMaterial({ color: wall }), roof = new THREE.MeshBasicMaterial({ color: main });
    place(new THREE.BoxGeometry(WIDE, high, DEEP).translate(0, high / 2, 0), [side, side, side, side, face, face], here);
    // a bright line around the roof, and the tower behind the sign
    place(new THREE.BoxGeometry(WIDE + 0.5, 0.3, DEEP + 0.5).translate(0, high, 0), [roof, roof, side, side, roof, roof], here);
    place(new THREE.BoxGeometry(3.3, 3, 2).translate(0, high + 1.5, DEEP / 2 - 1), side, here);
    place(new THREE.BoxGeometry(0.25, 5, 0.25).translate(0, high + 4, DEEP / 2 - 0.6), roof, here);
  });
  place(pool(30, 22), light(PINK, 0.22, { map: dot }), hotels.map((h) => ({ ...h, y: 0.03 })));
}

export function buildPalms(place, palms) {
  place(palm(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), palms);
  place(pool(6, 6), light(PINK, 0.45, { map: dot }), palms.map((p) => ({ ...p, y: (p.y ?? 0) + 0.04 })));
}

export function buildBeach(stage, track) {
  const { list, count, gap, shore, spot } = track, rnd = dice(23), place = placer(stage);
  const clear = (x, z, far) => list.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > far * far);

  // Hotels face the road, a step back from it, and never on the ocean side.
  const hotels = [];
  for (let i = 0; i < count; i += 2) for (const side of [-1, 1]) {
    const p = list[i], { x, z } = spot(i, side * (ROAD + 16));
    if (x > shore - 16 || !clear(x, z, ROAD + 12.5) || hotels.some((h) => Math.hypot(h.x - x, h.z - z) < 24)) continue;
    hotels.push({ x, z, turn: Math.atan2(p.tz * side, -p.tx * side), kind: hotels.length % HOTELS.length });
  }
  buildHotels(place, hotels);

  const palms = [];
  for (let i = 0; i < count; i += Math.round(15 / gap)) for (const side of [-1, 1]) {
    const { x, z } = spot(i, side * (ROAD + 4 + rnd() * 1.5));
    if (x > shore - 3 || !clear(x, z, ROAD + 3) || palms.some((p) => Math.hypot(p.x - x, p.z - z) < 8)) continue;
    palms.push({ x, z, turn: rnd() * 6.3, scale: 0.85 + rnd() * 0.4 });
  }
  buildPalms(place, palms);

  const wash = buildShore(stage, shore), sky = buildSky(stage);
  return ({ x, z }, dt) => {
    sky.position.x = x;
    sky.position.z = z;
    wash(z, dt);
  };
}
