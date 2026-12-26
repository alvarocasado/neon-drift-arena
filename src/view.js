import * as THREE from '../vendor/three.module.js';
import { ARENA, PILLARS, KINDS, walls } from './arena.js';
import { CAR } from './car.js';
import { buildBody, lineup, reflections } from './cars.js';
import { ITEMS, POWER } from './powerups.js';
import { TRACK, ROAD, WALL_HEIGHT } from './track.js';

const NIGHT = '#05080f', CYAN = '#28f0e0', HOT = '#ff3d7f';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a, b, t) => a + (b - a) * t;
const nearAngle = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

function picture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// A dark face with a glowing rim. The glow is painted, which costs phones nothing.
const rim = (color) => picture(128, 128, (g, w) => {
  g.fillStyle = '#0a101c';
  g.fillRect(0, 0, w, w);
  g.strokeStyle = color;
  for (const [width, alpha] of [[34, 0.1], [22, 0.18], [12, 0.45], [6, 1]]) {
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.strokeRect(0, 0, w, w);
  }
});

const softDot = () => picture(64, 64, (g) => {
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, '#ffffff');
  f.addColorStop(0.4, '#ffffff70');
  f.addColorStop(1, '#ffffff00');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
});

function buildFloor(scene) {
  const tile = picture(256, 256, (g, w) => {
    g.fillStyle = '#070c16';
    g.fillRect(0, 0, w, w);
    g.strokeStyle = '#1d6f86';
    for (const [width, alpha] of [[14, 0.12], [7, 0.25], [2.5, 1]]) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.strokeRect(0, 0, w, w);
    }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(80, 80);
  tile.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(480, 480), new THREE.MeshBasicMaterial({ map: tile }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
}

function buildWalls(scene) {
  const face = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#0a1220';
    g.fillRect(0, 0, w, h);
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#28f0e0');
    f.addColorStop(0.1, '#28f0e0');
    f.addColorStop(0.16, '#28f0e055');
    f.addColorStop(0.6, '#28f0e000');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  const side = new THREE.MeshBasicMaterial({ map: face });
  const cap = new THREE.MeshBasicMaterial({ color: CYAN });
  for (const w of walls()) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.hx * 2, w.h, w.hz * 2), [side, side, cap, cap, side, side]);
    mesh.position.set(w.x, w.h / 2, w.z);
    mesh.rotation.y = w.turn;
    scene.add(mesh);
  }

  const hot = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#120a18';
    g.fillRect(0, 0, w, h);
    g.fillStyle = HOT;
    for (const y of [0, 44, 88]) g.fillRect(0, y, w, 10);
  });
  const pillarSide = new THREE.MeshBasicMaterial({ map: hot });
  const pillarCap = new THREE.MeshBasicMaterial({ color: '#2a1022' });
  const ring = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.35, depthWrite: false });
  for (const p of PILLARS) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 4, 40), [pillarSide, pillarCap, pillarCap]);
    mesh.position.set(p.x, 2, p.z);
    scene.add(mesh);
    const line = new THREE.Mesh(new THREE.RingGeometry(p.r + 7, p.r + 7.35, 72), ring);
    line.rotation.x = -Math.PI / 2;
    line.position.set(p.x, 0.02, p.z);
    scene.add(line);
  }
}

// The road, its walls and the start line, each as one long ribbon along the track.
function buildRoad(scene) {
  const n = TRACK.count;
  // from and to give the two edges of the ribbon at sample i, as [metres to the right, height]
  const ribbon = (from, to, material, tint) => {
    const pos = [], uv = [], idx = [], color = [], c = new THREE.Color();
    for (let i = 0; i <= n; i++) {
      for (const [k, [side, y]] of [from, to].entries()) {
        const p = TRACK.spot(i, side);
        pos.push(p.x, y, p.z);
        uv.push(i / 2, k);
        c.set(tint ? tint(i % n) : '#ffffff');
        color.push(c.r, c.g, c.b);
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, ...material }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  };

  ribbon([-ROAD - 0.6, 0.012], [ROAD + 0.6, 0.012], { color: '#0b111d' });
  const dash = picture(8, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w / 2, h); });
  dash.wrapS = THREE.RepeatWrapping;
  ribbon([-0.12, 0.018], [0.12, 0.018], { map: dash, color: '#2b6f85', transparent: true, depthWrite: false });

  const face = picture(8, 128, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#ffffff');
    f.addColorStop(0.14, '#ffffff');
    f.addColorStop(0.2, '#5a5a5a');
    f.addColorStop(1, '#0c0c0c');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  face.wrapS = THREE.RepeatWrapping;
  // The outside wall turns pink where the road bends hard, so you can read a corner early.
  const smooth = (i, k = 4) => TRACK.list[(i + k) % n];
  const warn = (side) => (i) => {
    const a = TRACK.list[(i - 4 + n) % n], b = smooth(i);
    const bend = a.tx * b.tz - a.tz * b.tx;
    return bend * -side > 0.42 ? HOT : CYAN;
  };
  for (const side of [-1, 1]) {
    ribbon([side * ROAD, 0], [side * ROAD, WALL_HEIGHT], { map: face }, warn(side));
    ribbon([side * ROAD, WALL_HEIGHT], [side * (ROAD + 0.5), WALL_HEIGHT], {}, warn(side));
    ribbon([side * (ROAD - 0.9), 0.02], [side * ROAD, 0.02], { transparent: true, opacity: 0.16, depthWrite: false }, warn(side));
  }

  // Light that hangs in the air over the walls and spills on the road.
  const haze = picture(8, 64, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#000000');
    f.addColorStop(1, '#ffffff');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  haze.wrapS = THREE.RepeatWrapping;
  const air = { map: haze, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  for (const side of [-1, 1]) {
    ribbon([side * (ROAD + 0.25), WALL_HEIGHT], [side * (ROAD + 0.25), WALL_HEIGHT + 1.7], { ...air, opacity: 0.32 }, warn(side));
    ribbon([side * ROAD, 0.016], [side * (ROAD - 5), 0.016], { ...air, opacity: 0.22 }, warn(side));
  }

  const at = TRACK.list[0], line = new THREE.Group();
  const flag = picture(256, 32, (g, w, h) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#0b111d' : '#eafcff';
      g.fillRect((x * w) / 16, (y * h) / 2, w / 16, h / 2);
    }
  });
  const check = new THREE.MeshBasicMaterial({ map: flag });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROAD * 2, 2.2), check);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.024;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD * 2 + 2, 1.1, 0.3), check);
  beam.position.y = 7;
  line.add(floor, beam);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 0.4), new THREE.MeshBasicMaterial({ color: CYAN }));
    post.position.set(side * (ROAD + 0.8), 3.75, 0);
    line.add(post);
  }
  line.position.set(at.x, 0, at.z);
  line.rotation.y = Math.atan2(at.tx, at.tz);
  scene.add(line);
}

function buildThings(scene, things) {
  const groups = [];
  for (const [name, kind] of Object.entries(KINDS)) {
    const list = things.filter((t) => t.kind === name);
    if (!list.length) continue;
    const [x, y, z] = kind.size;
    const shape = kind.round ? new THREE.CylinderGeometry(x, x, y * 2, 18) : new THREE.BoxGeometry(x * 2, y * 2, z * 2);
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ map: rim(kind.color) }), list.length);
    mesh.frustumCulled = false;
    scene.add(mesh);
    groups.push({ mesh, list });
  }
  const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), q = new THREE.Quaternion();
  return () => {
    for (const { mesh, list } of groups) {
      list.forEach(({ body }, i) => {
        mesh.setMatrixAt(i, m.compose(at.copy(body.translation()), q.copy(body.rotation()), one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

// A low wedge made of a few flat panels. Forward is +z.
const PAINT = { [CYAN]: '#aebccb' }; // your car is silver white, the others wear their own colour

function buildCar(scene, dot, neon, id, reflect) {
  const car = new THREE.Group();
  const { shell, wheels, brake, radius, lamps, tail: tailY } = buildBody(id, { paint: PAINT[neon] ?? new THREE.Color(neon).multiplyScalar(0.8), reflect });
  car.add(shell, ...wheels.map(({ w }) => w));

  const light = (color, opacity) => new THREE.MeshBasicMaterial({ map: dot, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool = (w, l, material, z, y = 0.04) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y, z);
    car.add(mesh);
    return mesh;
  };
  pool(4.8, 7.4, light(neon, 0.75), 0); // neon under the car
  // and the car's own shadow on top of that, so it stands on the road
  pool(3, 6, new THREE.MeshBasicMaterial({ map: dot, color: '#000000', transparent: true, opacity: 0.95, depthWrite: false }), 0, 0.05).renderOrder = 1;
  pool(5.5, 13, light('#cfe6ff', 0.2), lamps.front + 5.4); // headlights on the road

  const halo = (color, x, y, z, w, h, opacity) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    shell.add(m);
    return m.material;
  };
  for (const x of [-0.62, 0.62]) halo('#dcefff', x, lamps.y, lamps.front - 0.3, 0.8, 0.8, 0.5);
  const stop = [-0.6, 0.6].map((x) => halo('#ff1f4b', x, tailY, lamps.back - 0.05, 1.3, 0.8, 0.45));

  // Two flames that show while boosting
  const flames = new THREE.Group(), fire = new THREE.ConeGeometry(0.24, 2.4, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.2);
  for (const x of [-0.45, 0.45]) {
    const flame = new THREE.Mesh(fire, new THREE.MeshBasicMaterial({ color: '#ffb43d', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    flame.position.set(x, 0.5, -2.1);
    flames.add(flame);
  }
  flames.visible = false;
  car.add(flames);

  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.7, 24, 12), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  const edge = new THREE.Mesh(new THREE.RingGeometry(2.62, 2.8, 48), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.1;
  shield.scale.y = 0.7;
  const bubble = new THREE.Group();
  bubble.add(shield, edge);
  bubble.visible = false;
  car.add(bubble);

  scene.add(car);
  return { car, shell, wheels, brake, lamps, tailY, stop, radius, flames, bubble };
}

// Shots are long glowing boxes, a fixed number of them, moved to wherever shots are.
function buildShots(scene) {
  const MAX = 24;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 3.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAX);
  const halo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.5, 4.4), new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending,
  }), MAX);
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0), color = new THREE.Color(), white = new THREE.Color('#ffffff');
  for (const part of [mesh, halo]) { part.frustumCulled = false; part.count = 0; scene.add(part); }
  return (shots) => {
    mesh.count = halo.count = Math.min(MAX, shots.length);
    for (let i = 0; i < mesh.count; i++) {
      const s = shots[i];
      m.compose(at.set(s.x, 0.7, s.z), q.setFromAxisAngle(up, Math.atan2(s.vx, s.vz)), one);
      for (const part of [mesh, halo]) part.setMatrixAt(i, m);
      halo.setColorAt(i, color.set(s.color));
      mesh.setColorAt(i, color.lerp(white, 0.6));
    }
    for (const part of [mesh, halo]) {
      part.instanceMatrix.needsUpdate = true;
      if (part.instanceColor) part.instanceColor.needsUpdate = true;
    }
  };
}

// A sign for each power-up: a glowing ring with a simple picture in it.
const SIGNS = {
  nitro(g) { for (const x of [38, 62]) { g.moveTo(x, 40); g.lineTo(x + 24, 64); g.lineTo(x, 88); } },
  shield(g) { g.moveTo(64, 34); g.lineTo(90, 44); g.quadraticCurveTo(90, 80, 64, 96); g.quadraticCurveTo(38, 80, 38, 44); g.closePath(); },
  missile(g) { g.moveTo(40, 88); g.lineTo(84, 44); g.moveTo(58, 42); g.lineTo(86, 42); g.lineTo(86, 70); },
  oil(g) { g.moveTo(64, 32); g.quadraticCurveTo(92, 66, 86, 80); g.arc(64, 78, 22, 0.1, Math.PI - 0.1); g.quadraticCurveTo(36, 66, 64, 32); },
  emp(g) { g.moveTo(72, 32); g.lineTo(46, 70); g.lineTo(66, 70); g.lineTo(56, 98); g.lineTo(84, 58); g.lineTo(63, 58); g.closePath(); },
};
const sign = (kind) => picture(128, 128, (g) => {
  const { color } = ITEMS[kind];
  g.beginPath();
  g.arc(64, 64, 54, 0, 7);
  g.fillStyle = '#05080fd0';
  g.fill();
  g.strokeStyle = color;
  for (const [width, alpha] of [[16, 0.2], [6, 1]]) { g.globalAlpha = alpha; g.lineWidth = width; g.stroke(); }
  g.beginPath();
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 9;
  SIGNS[kind](g);
  g.stroke();
});

let faces; // drawn once and used in both places

// Pick-ups, missiles, oil and shock waves.
function buildPowerups(stage, sim, smoke, dot) {
  faces ??= Object.fromEntries(Object.keys(ITEMS).map((kind) => [kind, sign(kind)]));
  const signs = sim.pickups.map((p) => {
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: faces[p.kind], transparent: true, depthWrite: false }));
    icon.position.set(p.x, 1.5, p.z);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), new THREE.MeshBasicMaterial({ map: dot, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(p.x, 0.05, p.z);
    stage.add(icon, pool);
    return { icon, pool };
  });

  const rockets = Array.from({ length: 6 }, () => {
    const rocket = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.3, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eafcff' }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 10).rotateX(Math.PI / 2).translate(0, 0, 1), new THREE.MeshBasicMaterial({ color: ITEMS.missile.color }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: ITEMS.missile.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(3);
    glow.position.z = -0.8;
    rocket.add(body, nose, glow);
    stage.add(rocket);
    return rocket;
  });

  const puddle = picture(128, 128, (g) => {
    g.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * Math.PI * 2, r = 47 + Math.sin(t * 3 + 1) * 6 + Math.sin(t * 5) * 4;
      g.lineTo(64 + Math.cos(t) * r, 64 + Math.sin(t) * r);
    }
    g.closePath();
    g.fillStyle = '#1d1233f0';
    g.fill();
    g.strokeStyle = ITEMS.oil.color;
    for (const [width, alpha] of [[14, 0.25], [5, 1]]) { g.globalAlpha = alpha; g.lineWidth = width; g.stroke(); }
  });
  const slicks = Array.from({ length: POWER.oil.most }, (_, i) => {
    const slick = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: puddle, transparent: true, depthWrite: false }));
    slick.rotation.set(-Math.PI / 2, 0, i * 1.7);
    stage.add(slick);
    return slick;
  });

  const waves = Array.from({ length: 4 }, () => {
    const wave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 48, 1, true), new THREE.MeshBasicMaterial({ color: ITEMS.emp.color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    wave.visible = false;
    stage.add(wave);
    return { wave, age: 9 };
  });

  let time = 0;
  return {
    wave(x, z) {
      const next = waves.reduce((a, b) => (b.age > a.age ? b : a));
      next.age = 0;
      next.wave.position.set(x, 0.8, z);
    },
    clear() { for (const w of waves) w.age = 9; },
    move(dt) {
      time += dt;
      sim.pickups.forEach((p, i) => {
        const { icon, pool } = signs[i];
        icon.visible = pool.visible = p.gone <= 0;
        icon.material.map = faces[p.kind];
        pool.material.color.set(ITEMS[p.kind].color);
        icon.scale.setScalar(2.1);
        icon.position.y = 1.5 + (calm ? 0 : Math.sin(time * 3 + i) * 0.18);
      });
      rockets.forEach((rocket, i) => {
        const m = sim.missiles[i];
        rocket.visible = Boolean(m);
        if (!m) return;
        rocket.position.set(m.x, 0.8, m.z);
        rocket.rotation.y = m.heading;
        if (Math.random() < dt * 40) smoke.puff(m.x - Math.sin(m.heading), 0.8, m.z - Math.cos(m.heading), 0.6);
      });
      slicks.forEach((slick, i) => {
        const s = sim.slicks[i];
        slick.visible = Boolean(s);
        if (!s) return;
        slick.position.set(s.x, 0.03 + i * 0.001, s.z);
        slick.scale.setScalar(Math.min(1, 0.3 + s.age * 3));
        slick.material.opacity = Math.min(1, s.life / 2);
      });
      for (const w of waves) {
        w.age += dt;
        const t = w.age / 0.55;
        w.wave.visible = t < 1;
        if (t < 1) { w.wave.scale.set(2 + t * POWER.emp.reach, 1, 2 + t * POWER.emp.reach); w.wave.material.opacity = 0.7 * (1 - t); }
      }
    },
  };
}

// Two lines of light behind every car, longer and brighter while it boosts.
function buildTrails(scene) {
  const CARS = 4, LONG = 34, WIDE = 0.07;
  const points = CARS * 2 * LONG, pos = new Float32Array(points * 6), color = new Float32Array(points * 6), idx = [];
  for (let line = 0; line < CARS * 2; line++) for (let i = 0; i < LONG - 1; i++) {
    const a = (line * LONG + i) * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const past = Array.from({ length: CARS }, () => []), c = new THREE.Color();
  return {
    clear() { for (const p of past) p.length = 0; color.fill(0); g.attributes.color.needsUpdate = true; },
    move(poses, racers, models, dt) {
      if (!dt) return;
      poses.forEach(({ x, z, heading }, n) => {
        const { gear, car } = racers[n], { lamps, tailY } = models[n], list = past[n];
        const hot = gear.boosting || gear.nitro > 0, fast = Math.min(1, Math.hypot(car.vx, car.vz) / 25);
        const fx = Math.sin(heading), fz = Math.cos(heading);
        for (const p of list) p.life -= dt / (hot ? 0.55 : 0.32);
        list.unshift({ x: x + fx * lamps.back, z: z + fz * lamps.back, rx: -fz, rz: fx, life: 1 });
        while (list.length > LONG || list.at(-1).life <= 0) list.pop();
        c.set(hot ? '#ffb43d' : '#ff1f4b');
        for (let side = 0; side < 2; side++) for (let i = 0; i < LONG; i++) {
          const p = list[Math.min(i, list.length - 1)], at = ((n * 2 + side) * LONG + i) * 6, off = side ? 0.62 : -0.62;
          const glow = i < list.length ? p.life ** 1.5 * fast * (hot ? 0.9 : 0.45) : 0;
          for (let k = 0; k < 2; k++) {
            const w = off + (k ? WIDE : -WIDE);
            pos.set([p.x + p.rx * w, tailY, p.z + p.rz * w], at + k * 3);
            color.set([c.r * glow, c.g * glow, c.b * glow], at + k * 3);
          }
        }
      });
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    },
  };
}

// A city at night all around, with the last light of the day behind it.
function buildCity(scene) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const skyline = picture(2048, 256, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#05080f');
    f.addColorStop(0.55, '#170d2c');
    f.addColorStop(0.82, '#4a1450');
    f.addColorStop(1, '#a02a5c');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    for (const [shade, low, high] of [['#160f2a', 50, 150], ['#0a0b18', 20, 100]]) {
      for (let x = 0; x < w;) {
        const wide = 18 + rnd() * 34, tall = low + rnd() ** 2 * (high - low), top = h - tall;
        g.fillStyle = shade;
        g.fillRect(x, top, wide, tall);
        const color = ['#28f0e0', '#ff3d7f', '#ffcf7a', '#8fb7ff'][Math.floor(rnd() * 4)];
        g.fillStyle = color;
        for (let a = x + 4; a < x + wide - 4; a += 5) for (let b = top + 6; b < h - 4; b += 7) {
          if (rnd() < 0.24) { g.globalAlpha = 0.25 + rnd() * 0.5; g.fillRect(a, b, 2, 3); }
        }
        g.globalAlpha = 0.9;
        if (rnd() < 0.35) g.fillRect(x, top, wide, 1.5);
        g.globalAlpha = 1;
        x += wide + rnd() * 10;
      }
    }
  });
  skyline.wrapS = THREE.RepeatWrapping;
  skyline.repeat.set(2, 1);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 46, 48, 1, true), new THREE.MeshBasicMaterial({ map: skyline, side: THREE.BackSide, fog: false, depthWrite: false }));
  city.position.y = 22;
  city.renderOrder = -1;
  scene.add(city);
  return city;
}

// Glowing tyre marks: a loop of quads, oldest overwritten first.
function buildMarks(scene) {
  const MAX = 900;
  const pos = new Float32Array(MAX * 12), idx = [];
  for (let i = 0; i < MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    color: HOT, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  let next = 0;
  let last = [];
  return {
    lift(wheel) { last[wheel] = null; },
    clear() { pos.fill(0); g.attributes.position.needsUpdate = true; last = []; },
    draw(wheel, x, z) {
      const old = last[wheel];
      if (!old) { last[wheel] = { x, z }; return; }
      const dx = x - old.x, dz = z - old.z, d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      const nx = (-dz / d) * 0.14, nz = (dx / d) * 0.14;
      const a = old.a ?? [old.x + nx, old.z + nz], b = old.b ?? [old.x - nx, old.z - nz];
      const c = [x - nx, z - nz], e = [x + nx, z + nz];
      pos.set([a[0], 0.03, a[1], b[0], 0.03, b[1], c[0], 0.03, c[1], e[0], 0.03, e[1]], next * 12);
      next = (next + 1) % MAX;
      g.attributes.position.needsUpdate = true;
      last[wheel] = { x, z, a: e, b: c };
    },
  };
}

function buildSmoke(scene, dot) {
  const MAX = 90;
  const pos = new Float32Array(MAX * 3).fill(-50), color = new Float32Array(MAX * 3);
  const bits = Array.from({ length: MAX }, () => ({ life: 0, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const cloud = new THREE.Points(g, new THREE.PointsMaterial({
    map: dot, size: 2.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  cloud.frustumCulled = false;
  scene.add(cloud);
  let next = 0;
  return {
    puff(x, y, z, push = 1) {
      const r = () => (Math.random() - 0.5) * 2 * push;
      Object.assign(bits[next], { life: 1, x, y, z, vx: r(), vy: 0.8 * push, vz: r() });
      next = (next + 1) % MAX;
    },
    move(dt) {
      bits.forEach((b, i) => {
        b.life = Math.max(0, b.life - dt * 1.7);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        pos.set(b.life ? [b.x, b.y, b.z] : [0, -50, 0], i * 3);
        const k = b.life * 0.09;
        color.set([k * 0.9, k * 0.75, k], i * 3);
      });
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    },
  };
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the neon colours, and stops shiny paint from burning out to white
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 70, 190);
  scene.add(new THREE.HemisphereLight('#dff6ff', '#1c2a44', 0.9));
  const sun = new THREE.DirectionalLight('#ffffff', 1);
  sun.position.set(3, 8, -4);
  scene.add(sun);

  const dot = softDot(), reflect = reflections(renderer);
  buildFloor(scene);
  const marks = buildMarks(scene);
  const smoke = buildSmoke(scene, dot);
  const moveShots = buildShots(scene), trails = buildTrails(scene), city = buildCity(scene);
  let mine = 'supercar', sim, stage, models = [], moveThings, powerups;

  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 320);
  let mode = 'chase', parade = false, camYaw = 0, blend = 0, shake = 0, wide = 0;
  let ratio = Math.min(devicePixelRatio || 1, 2), slow = 0;

  let across = 0, down = 0;
  const resize = () => {
    across = Math.max(1, canvas.clientWidth);
    down = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(across, down, false);
    camera.aspect = across / down;
    camera.updateProjectionMatrix();
  };
  // Ask the canvas for its size on every frame. When an iPhone turns, the resize event can come
  // while the window still reports its old size, and the picture then stays squashed.
  const fit = () => { if (canvas.clientWidth !== across || canvas.clientHeight !== down) resize(); };
  resize();

  const chaseAt = new THREE.Vector3(), topAt = new THREE.Vector3(), lookChase = new THREE.Vector3(), lookTop = new THREE.Vector3();
  const look = new THREE.Vector3(), up = new THREE.Vector3();

  function moveCar(model, car, pose, n, braking, dt) {
    const fx = Math.sin(pose.heading), fz = Math.cos(pose.heading);
    model.car.position.set(pose.x, 0, pose.z);
    model.car.rotation.y = pose.heading;
    // The body leans away from the push, which is what makes the car look heavy.
    model.shell.rotation.x = THREE.MathUtils.clamp(-car.pull * 0.006, -0.06, 0.09);
    model.shell.rotation.z = THREE.MathUtils.clamp(-car.side * 0.008, -0.13, 0.13);
    model.brake(braking);
    for (const m of model.stop) m.opacity = braking ? 1 : 0.45;
    for (const { w, roll, front } of model.wheels) {
      if (front) w.rotation.y = -car.steer;
      roll.rotation.x += (car.speed / model.radius) * dt;
    }
    const sliding = car.sliding > 0.5 && Math.hypot(car.vx, car.vz) > 6 && Math.abs(car.slip) > 0.1;
    [-0.85, 0.85].forEach((side, i) => {
      if (!sliding) return marks.lift(n * 2 + i);
      const x = pose.x - fx * CAR.axle + fz * side, z = pose.z - fz * CAR.axle - fx * side;
      marks.draw(n * 2 + i, x, z);
      if (Math.random() < dt * 26) smoke.puff(x, 0.3, z);
    });
  }

  function walkAround({ x, z, heading }) {
    const turn = 0.95 + (calm ? 0 : Math.sin(performance.now() / 3200) * 0.45), tall = camera.aspect < 1;
    const far = tall ? 13 : 6.6, out = Math.sin(turn) * far, on = Math.cos(turn) * far;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    camera.up.set(0, 1, 0);
    camera.position.set(x + fx * on + fz * out, 1.7, z + fz * on - fx * out);
    camera.lookAt(x, 0.65, z);
    camera.fov = 42;
    // Leave room for the words: beside the car on a wide screen, below it on a tall one.
    const w = across, h = down;
    camera.setViewOffset(w, h, tall ? 0 : -w * 0.2, tall ? h * 0.2 : -h * 0.02, w, h);
    renderer.render(scene, camera);
  }

  const strip = (group) => group.traverse((o) => {
    if (!o.geometry?.userData.shared) o.geometry?.dispose();
    for (const m of [o.material ?? []].flat()) { if (m.map !== dot && !m.map?.userData.shared) m.map?.dispose(); m.dispose(); }
  });

  return {
    renderer,
    get mode() { return mode; },
    toggle() { mode = mode === 'chase' ? 'top' : 'chase'; return mode; },
    jolt(size) { if (!calm) shake = Math.min(0.7, shake + size * 0.05); },
    burst(x, z) { for (let i = 0; i < 10; i++) smoke.puff(x, 0.8, z, 4); },
    spark(x, z) { for (let i = 0; i < 4; i++) smoke.puff(x, 0.8, z, 2.5); },
    wave(x, z) { powerups.wave(x, z); },
    restart() { camYaw = sim.car.heading; marks.clear(); trails.clear(); powerups.clear(); },

    // On the start screen the camera walks around your car instead of following it.
    show(on) { parade = on; if (!on) camera.clearViewOffset(); },

    // Give everyone their car: yours, and different ones for the others.
    dress(id) {
      mine = id;
      for (const { car } of models) { stage.remove(car); strip(car); }
      models = lineup(mine, sim.racers.length).map((car, i) => buildCar(stage, dot, sim.racers[i].color, car, reflect));
    },

    // Clear the last place and build this one.
    load(next) {
      sim = next;
      if (stage) {
        scene.remove(stage);
        strip(stage);
        models = [];
      }
      stage = new THREE.Group();
      scene.add(stage);
      if (sim.place === 'track') buildRoad(stage);
      else buildWalls(stage);
      moveThings = buildThings(stage, sim.things);
      powerups = buildPowerups(stage, sim, smoke, dot);
      this.dress(mine);
      this.restart();
    },

    // poses: where to draw each racer, you first
    draw(poses, braking, dt) {
      fit();
      const pose = poses[0], { car } = sim;
      const speed = Math.hypot(car.vx, car.vz);
      models.forEach((model, n) => moveCar(model, sim.racers[n].car, poses[n], n, n ? sim.racers[n].car.pull < -3 : braking, dt));
      models.forEach(({ flames, bubble, car: body }, n) => {
        const { gear } = sim.racers[n];
        flames.visible = gear.boosting || gear.nitro > 0;
        const size = gear.nitro ? 1.2 : 1;
        if (flames.visible) flames.scale.set(size, size, size * (0.75 + Math.random() * 0.5));
        bubble.visible = gear.shield;
        if (gear.jam && Math.random() < dt * 30) smoke.puff(poses[n].x, 1, poses[n].z, 2);
        // Blink while nothing can hit this car
        body.visible = !gear.safe || calm || Math.floor(gear.safe * 12) % 3 > 0;
      });
      moveShots(sim.shots);
      powerups.move(dt);
      trails.move(poses, sim.racers, models, dt);
      city.position.x = pose.x;
      city.position.z = pose.z;
      smoke.move(dt);
      moveThings();

      // Camera: follow where the car is going more than where it points, so a drift shows its side.
      const going = car.speed > 4 ? nearAngle(pose.heading, Math.atan2(car.vx, car.vz)) : pose.heading;
      const target = nearAngle(camYaw, mix(pose.heading, going, 0.55));
      camYaw += (target - camYaw) * (1 - Math.exp(-dt * (mode === 'top' ? 2.6 : 5.5)));
      blend += ((mode === 'top' ? 1 : 0) - blend) * (1 - Math.exp(-dt * 6));
      wide += (Math.min(1, speed / 36) - wide) * (1 - Math.exp(-dt * 3));
      if (parade) {
        models.forEach(({ car: other }, n) => { if (n) other.visible = false; }); // they would block the view
        return walkAround(pose);
      }
      const cx = Math.sin(camYaw), cz = Math.cos(camYaw);
      const tall = camera.aspect < 1 ? 1 : 0;

      const back = mix(7.4, 9, wide) + tall * 2.5;
      chaseAt.set(pose.x - cx * back, 3.3 + tall * 1.4, pose.z - cz * back);
      lookChase.set(pose.x + cx * 5, 1.1, pose.z + cz * 5);
      const high = 40 + wide * 8 + tall * 14;
      topAt.set(pose.x - cx * 5, high, pose.z - cz * 5);
      lookTop.set(pose.x + cx * 5, 0, pose.z + cz * 5);
      camera.position.lerpVectors(chaseAt, topAt, blend);
      look.lerpVectors(lookChase, lookTop, blend);
      up.set(cx * blend, 1 - blend * 0.9, cz * blend).normalize();
      camera.up.copy(up);
      if (shake > 0.002) {
        const s = shake * (1 + blend * 2);
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
        camera.position.z += (Math.random() - 0.5) * s;
        shake *= Math.exp(-dt * 8);
      }
      camera.lookAt(look);
      const fov = mix(mix(60, calm ? 62 : 74, wide), 52, blend) + tall * 10;
      if (Math.abs(fov - camera.fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
    },

    // Drop the resolution one notch when a device can't keep up.
    pace(dt) {
      slow = dt > 1 / 45 && dt < 0.2 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 50 && ratio > 1) {
        ratio = Math.max(1, ratio - 0.35);
        slow = 0;
        resize();
      }
    },
  };
}
