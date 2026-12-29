// A swamp that glows at night: still water, bald cypresses with hanging moss, mushrooms, water lilies and fireflies.
// Everything of a kind is drawn in one go, to keep phones fast.
import * as THREE from '../vendor/three.module.js';
import { dice, placer, tiled } from './beach.js';
import { calm, dot, flat, light, picture } from './paint.js';
import { ROAD } from './track.js';

const LIME = '#b4ff3a', TEAL = '#2ee6c8', VIOLET = '#b06bff', PINK = '#ff5fae';

// Collects coloured triangles for shapes that are made once and drawn many times.
function heap() {
  const pos = [], color = [], c = new THREE.Color();
  const put = (p, shade) => { pos.push(...p); c.set(shade); color.push(c.r, c.g, c.b); };
  return {
    quad(a, b, d, e, low, high) { put(a, low); put(b, low); put(d, high); put(a, low); put(d, high); put(e, high); },
    // A ring of sides between two circles, [height, radius] each
    tube([y0, r0], [y1, r1], sides, low, high) {
      for (let k = 0; k < sides; k++) {
        const at = (y, r, i) => { const a = (i / sides) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
        this.quad(at(y0, r0, k), at(y0, r0, k + 1), at(y1, r1, k + 1), at(y1, r1, k), low, high);
      }
    },
    // Another heap's shape, moved and scaled
    add(g, x, z, s) {
      const p = g.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) pos.push(p[i] * s + x, p[i + 1] * s, p[i + 2] * s + z);
      color.push(...g.attributes.color.array);
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      return g;
    },
  };
}

// A trunk that widens at the water, three flat crowns, and moss that hangs from them.
function cypress() {
  const h = heap();
  const trunk = [[0, 1.5], [0.8, 0.8], [2.2, 0.48], [6.5, 0.32], [11, 0.12]], bark = ['#3fae8e', '#1f5a58', '#1a3547', '#1a2038', '#1a2038'];
  for (let i = 0; i < 4; i++) h.tube(trunk[i], trunk[i + 1], 6, bark[i], bark[i + 1]);
  for (const [y, wide, rim] of [[6.4, 4.1, '#2f8f6a'], [8.8, 3.2, '#4fbf6a'], [11, 2, '#9be24a']]) {
    h.tube([y, wide], [y + 0.9, wide * 0.55], 9, rim, '#164a45');
    h.tube([y + 0.9, wide * 0.55], [y + 1.5, 0.02], 9, '#164a45', '#0f2f38');
    for (let k = 0; k < 9; k++) {
      const a = ((k + 0.3) / 9) * Math.PI * 2, b = a + 0.22, r = wide * 0.93, long = 1.1 + ((k * 7) % 4) * 0.55;
      h.quad([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(b) * r, y, Math.sin(b) * r], [Math.cos(b) * r, y - long, Math.sin(b) * r], [Math.cos(a) * r, y - long * 0.8, Math.sin(a) * r], rim, '#0c1f2a');
    }
  }
  return h.done();
}

// Three mushrooms in a group. The caps are white, and every group gets a colour.
function mushrooms() {
  const h = heap(), one = heap();
  one.tube([0, 0.16], [1.3, 0.1], 6, '#404a58', '#c8d2dc');
  one.tube([1.15, 0.85], [1.55, 0.6], 10, '#ffffff', '#b0b0b0');
  one.tube([1.55, 0.6], [1.8, 0.02], 10, '#b0b0b0', '#6a6a6a');
  const shape = one.done();
  for (const [x, z, size] of [[0, 0, 1], [0.9, 0.5, 0.62], [-0.6, 0.8, 0.45]]) h.add(shape, x, z, size);
  return h.done();
}

function buildSwamp(stage) {
  const water = tiled(512, 512, (g, w) => {
    g.fillStyle = '#04120f';
    g.fillRect(0, 0, w, w);
    const rnd = dice(31);
    for (let i = 0; i < 26; i++) { // light under the water
      const x = rnd() * w, y = rnd() * w, r = 30 + rnd() * 60, f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, rnd() < 0.7 ? '#1f7a5a70' : '#4a2f8a60');
      f.addColorStop(1, '#04120f00');
      g.fillStyle = f;
      for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { g.save(); g.translate(dx, dy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); }
    }
    for (let i = 0; i < 170; i++) { // still ripples
      g.fillStyle = rnd() < 0.8 ? '#2f9f86' : '#c8ff8a';
      g.globalAlpha = 0.12 + rnd() * 0.3;
      g.fillRect(rnd() * w, rnd() * w, 8 + rnd() * 34, 1.5);
    }
  }, 16, 16);
  stage.add(flat(576, 576, new THREE.MeshBasicMaterial({ map: water }), 0, 0, 0));
  return water;
}

// A green glow over a dark line of trees, with a big moon.
function buildGlow(stage) {
  const rnd = dice(17);
  const sky = picture(2048, 256, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of [[0, '#05080f'], [0.45, '#07202a'], [0.75, '#0f4a45'], [0.93, '#3f8a4a'], [1, '#a8d84a']]) f.addColorStop(at, color);
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 240; i++) { g.globalAlpha = 0.2 + rnd() * 0.6; g.fillRect(rnd() * w, rnd() * h * 0.55, 1.5, 1.5); }
    g.globalAlpha = 1;
    g.save(); // the picture is stretched sideways on the sky, so the moon is drawn narrow
    g.translate(w * 0.62, 104);
    g.scale(0.39, 1);
    const glow = g.createRadialGradient(0, 0, 14, 0, 0, 100);
    glow.addColorStop(0, '#e8ffd0a0');
    glow.addColorStop(1, '#e8ffd000');
    g.fillStyle = glow;
    g.fillRect(-100, -100, 200, 200);
    g.fillStyle = '#f2ffe0';
    g.beginPath();
    g.arc(0, 0, 32, 0, 7);
    g.fill();
    g.restore();
    for (const [shade, low, high, step] of [['#0c3a38', 40, 60, 13], ['#06171c', 18, 52, 17]]) {
      g.fillStyle = shade;
      for (let x = 0; x < w; x += step * (0.6 + rnd() * 0.7)) {
        const tall = low + rnd() * high, wide = 5 + rnd() * 7;
        g.fillRect(x, h - tall, 1.6, tall);
        for (const [up, share] of [[0, 0.45], [0.22, 0.75], [0.45, 1]]) {
          g.beginPath();
          g.ellipse(x, h - tall * (1 - up * 0.8), wide * share, 3 + tall * 0.07, 0, 0, 7);
          g.fill();
        }
      }
      g.fillRect(0, h - low * 0.5, w, low);
    }
  });
  sky.wrapS = THREE.RepeatWrapping;
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 70, 48, 1, true), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.position.y = 34;
  dome.renderOrder = -1;
  stage.add(dome);
  return dome;
}

// Fireflies wander in a box around you, and one that is left behind turns up ahead.
function buildFireflies(stage) {
  const MANY = 70, BOX = 90, rnd = dice(41), pos = new Float32Array(MANY * 3);
  const homes = Array.from({ length: MANY }, () => [rnd() * BOX, 0.8 + rnd() * 5, rnd() * BOX, rnd() * 6.3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const cloud = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 0.9, color: '#d8ff6a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  cloud.frustumCulled = false;
  stage.add(cloud);
  let time = 0;
  return (x, z, dt) => {
    if (!calm) time += dt;
    const near = (home, me) => me - BOX / 2 + ((((home - me + BOX / 2) % BOX) + BOX) % BOX);
    homes.forEach(([a, y, b, phase], i) => {
      pos[i * 3] = near(a + Math.sin(time * 0.5 + phase) * 2.5, x);
      pos[i * 3 + 1] = y + Math.sin(time * 0.9 + phase * 2) * 0.7;
      pos[i * 3 + 2] = near(b + Math.cos(time * 0.4 + phase) * 2.5, z);
    });
    g.attributes.position.needsUpdate = true;
  };
}

export function buildGlades(stage, track) {
  const { list, count, gap, spot } = track, rnd = dice(29), place = placer(stage);
  const clear = (x, z, far) => list.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > far * far);
  const apart = (from, x, z, far) => from.every((p) => Math.hypot(p.x - x, p.z - z) > far);

  // Trees along the road and further back
  const trees = [];
  const plant = (x, z, far) => {
    if (clear(x, z, ROAD + 5.5) && apart(trees, x, z, far)) trees.push({ x, z, turn: rnd() * 6.3, scale: 0.8 + rnd() * 0.6 });
  };
  for (let i = 0; i < count; i += Math.round(12 / gap)) for (const side of [-1, 1]) { const p = spot(i, side * (ROAD + 6 + rnd() * 5)); plant(p.x, p.z, 10); }
  for (let i = 0; i < 420; i++) plant(rnd() * 380 - 200, rnd() * 360 - 180, 15);
  place(cypress(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), trees);
  const pool = (size) => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  place(pool(8), light(TEAL, 0.4, { map: dot }), trees.map((t) => ({ ...t, y: 0.03 })));

  // Mushrooms close to the road, so they rush by
  const caps = [], tint = new THREE.Color();
  for (let i = 3; i < count; i += Math.round(9 / gap)) for (const side of [-1, 1]) {
    const { x, z } = spot(i, side * (ROAD + 2.2 + rnd() * 2.4));
    if (rnd() < 0.7 && clear(x, z, ROAD + 1.9) && apart(trees, x, z, 3)) caps.push({ x, z, turn: rnd() * 6.3, scale: 0.7 + rnd() * 0.8, color: [LIME, TEAL, VIOLET, PINK][Math.floor(rnd() * 4)] });
  }
  const paint = (mesh) => caps.forEach(({ color }, i) => mesh.setColorAt(i, tint.set(color)));
  paint(place(mushrooms(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), caps));
  paint(place(pool(5.5), light('#ffffff', 0.5, { map: dot }), caps.map((c) => ({ ...c, y: 0.035 }))));

  // Water lilies: round leaves with a slice cut out
  const lilies = [];
  for (let i = 0; i < 300; i++) {
    const x = rnd() * 380 - 200, z = rnd() * 360 - 180;
    if (clear(x, z, ROAD + 2)) for (let k = 0; k < 3; k++) lilies.push({ x: x + rnd() * 4 - 2, z: z + rnd() * 4 - 2, y: 0.05 + k * 0.004, turn: rnd() * 6.3, scale: 0.6 + rnd() * 0.8 });
  }
  place(new THREE.CircleGeometry(1, 14, 0.25, 5.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1c7a4c' }), lilies);

  const water = buildSwamp(stage), sky = buildGlow(stage), flies = buildFireflies(stage);
  let time = 0;
  return ({ x, z }, dt) => {
    sky.position.x = x;
    sky.position.z = z;
    flies(x, z, dt);
    if (calm) return;
    time += dt;
    water.offset.set(Math.sin(time * 0.12) * 0.04, time * 0.004);
  };
}
