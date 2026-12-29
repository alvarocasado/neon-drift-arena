// Everything that comes and goes while you drive: shots, power-ups, light trails, tyre marks and smoke.
import * as THREE from '../vendor/three.module.js';
import { HOT, AMBER, CYAN, RED, calm, dot, flat, halo, light, picture, rainbow } from './paint.js';
import { TRAILS } from './rewards.js';
import { FIGHT } from './fight.js';
import { ITEMS, POWER } from './powerups.js';
import { DRIFT, driftLevel } from './weapons.js';

// Shots are long glowing boxes, a fixed number of them, moved to wherever shots are.
export function buildShots(scene) {
  const MAX = 24;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 3.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAX);
  const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.5, 4.4), light('#ffffff', 0.38), MAX);
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0), color = new THREE.Color(), white = new THREE.Color('#ffffff');
  for (const part of [mesh, glow]) { part.frustumCulled = false; part.count = 0; scene.add(part); }
  return ({ shots, height }) => {
    mesh.count = glow.count = Math.min(MAX, shots.length);
    for (let i = 0; i < mesh.count; i++) {
      const s = shots[i];
      m.compose(at.set(s.x, height(s.at) + 0.7, s.z), q.setFromAxisAngle(up, Math.atan2(s.vx, s.vz)), one);
      for (const part of [mesh, glow]) part.setMatrixAt(i, m);
      glow.setColorAt(i, color.set(s.by.color));
      mesh.setColorAt(i, color.lerp(white, 0.6));
    }
    for (const part of [mesh, glow]) {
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

// Drawn once and used in both places
const faces = Object.fromEntries(Object.keys(ITEMS).map((kind) => {
  const face = sign(kind);
  face.userData.shared = true;
  return [kind, face];
}));

// Pick-ups, missiles, oil and shock waves.
export function buildPowerups(stage, sim, smoke) {
  const signs = sim.pickups.map((p) => {
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: faces[p.kind], transparent: true, depthWrite: false }));
    icon.position.set(p.x, p.y + 1.5, p.z);
    const pool = flat(4.4, 4.4, light('#ffffff', 0.5, { map: dot }), p.x, p.y + 0.05, p.z);
    stage.add(icon, pool);
    return { icon, pool };
  });

  const rockets = Array.from({ length: 6 }, () => {
    const rocket = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.3, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eafcff' }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 10).rotateX(Math.PI / 2).translate(0, 0, 1), new THREE.MeshBasicMaterial({ color: ITEMS.missile.color }));
    const glow = halo(ITEMS.missile.color);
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
    const slick = flat(6, 6, new THREE.MeshBasicMaterial({ map: puddle, transparent: true, depthWrite: false }), 0, 0, 0);
    slick.rotation.order = 'YXZ';
    slick.rotation.z = i * 1.7;
    stage.add(slick);
    return slick;
  });

  const waves = Array.from({ length: 4 }, () => {
    const wave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 48, 1, true), light(ITEMS.emp.color, 1, { side: THREE.DoubleSide }));
    wave.visible = false;
    stage.add(wave);
    return { wave, age: 9 };
  });

  let time = 0;
  return {
    wave(x, y, z, color = ITEMS.emp.color, reach = POWER.emp.reach) {
      const next = waves.reduce((a, b) => (b.age > a.age ? b : a));
      Object.assign(next, { age: 0, reach });
      next.wave.material.color.set(color);
      next.wave.position.set(x, y + 0.8, z);
    },
    clear() { for (const w of waves) w.age = 9; },
    // from: the game to show, which is another one in a replay
    move(dt, from = sim) {
      time += dt;
      sim.pickups.forEach((p, i) => {
        const { icon, pool } = signs[i];
        icon.visible = pool.visible = p.gone <= 0;
        icon.material.map = faces[p.kind];
        pool.material.color.set(ITEMS[p.kind].color);
        icon.scale.setScalar(2.1);
        icon.position.y = p.y + 1.5 + (calm ? 0 : Math.sin(time * 3 + i) * 0.18);
      });
      rockets.forEach((rocket, i) => {
        const m = from.missiles[i];
        rocket.visible = Boolean(m);
        if (!m) return;
        const y = sim.height(m.at) + 0.8;
        rocket.position.set(m.x, y, m.z);
        rocket.rotation.y = m.heading;
        if (Math.random() < dt * 40) smoke.puff(m.x - Math.sin(m.heading), y, m.z - Math.cos(m.heading), 0.6);
      });
      slicks.forEach((slick, i) => {
        const s = from.slicks[i];
        slick.visible = Boolean(s);
        if (!s) return;
        slick.position.set(s.x, sim.height(s.at) + 0.03 + i * 0.001, s.z);
        if (s.at) { // lie along the road, also on a ramp
          const p = sim.track.list[s.at.index];
          slick.rotation.y = Math.atan2(p.tx, p.tz);
          slick.rotation.x = -Math.PI / 2 - Math.atan(sim.track.slope(s.at));
        }
        slick.scale.setScalar(Math.min(1, 0.3 + s.age * 3));
        slick.material.opacity = Math.min(1, s.life / 2);
      });
      for (const w of waves) {
        w.age += dt;
        const t = w.age / 0.55;
        w.wave.visible = t < 1;
        if (t >= 1) continue;
        const size = 2 + t * w.reach;
        w.wave.scale.set(size, 1, size);
        w.wave.material.opacity = 0.7 * (1 - t);
      }
    },
  };
}

// A health bar over every other car in the arena. Yours is at the edge of the screen.
export function buildHealth(stage, racers) {
  const WIDE = 2.6, HIGH = 0.3, bar = (color, opacity) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ color, opacity, transparent: true, depthWrite: false, fog: false }));
    stage.add(sprite);
    return sprite;
  };
  const bars = racers.map(() => ({ back: bar('#05080f', 0.8), fill: bar('#ffffff', 1) }));
  // me: whose view it is
  return (poses, camera, on, me) => bars.forEach((it, i) => {
    const { x, y, z } = poses[i], { health, out } = racers[i], far = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z), size = Math.max(1, far / 22);
    for (const part of [it.back, it.fill]) { part.visible = on && i !== me && !out && far < 80; part.position.set(x, y + 2 + size * 0.4, z); }
    const wide = Math.max(0.02, (WIDE * health) / FIGHT.health) * size;
    it.back.scale.set((WIDE + 0.16) * size, (HIGH + 0.16) * size, 1);
    it.fill.scale.set(wide, HIGH * size, 1);
    it.fill.center.x = (WIDE * size) / 2 / wide; // so it empties from the right
    it.fill.renderOrder = 1;
    it.fill.material.color.set(health > 35 ? '#eafcff' : HOT);
  });
}

// The colour of a trail that a player unlocked. t: how far along it, side: 0 or 1, for its two lines.
const tints = {}, ends = new THREE.Color();
function tint(c, { id, colors, sides, dashes, rainbow: all }, t, side, time) {
  if (all) return c.set(rainbow(t * 0.8 - time * 0.4));
  if (sides) return c.set(sides[side]);
  const [from, to] = (tints[id] ??= colors.map((color) => new THREE.Color(color)));
  c.copy(from).lerp(ends.copy(to), Math.min(1, t * 1.6));
  return dashes && (t * 9 + time * 5) % 1 > 0.55 ? c.multiplyScalar(0.12) : c;
}

// Two lines of light behind every car, longer and brighter while it boosts.
export function buildTrails(scene) {
  const CARS = 4, LONG = 60, WIDE = 0.07;
  const points = CARS * 2 * LONG, pos = new Float32Array(points * 6), color = new Float32Array(points * 6), idx = [];
  for (let line = 0; line < CARS * 2; line++) for (let i = 0; i < LONG - 1; i++) {
    const a = (line * LONG + i) * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, light('#ffffff', 1, { vertexColors: true, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const past = Array.from({ length: CARS }, () => []), c = new THREE.Color();
  let time = 0;
  return {
    forget(n) { past[n].length = 0; },
    clear() { for (const p of past) p.length = 0; color.fill(0); g.attributes.color.needsUpdate = true; },
    move(poses, racers, models, dt) {
      if (!dt) return;
      if (!calm) time += dt;
      poses.forEach(({ x, y, z, heading }, n) => {
        const { gear, car } = racers[n], { lamps, tail } = models[n], list = past[n], own = TRAILS[racers[n].trail || 0];
        const special = own.stars > 0, wide = special ? WIDE * 1.7 : WIDE;
        const hot = gear.boosting || gear.nitro > 0, fast = Math.min(1, Math.hypot(car.vx, car.vz) / 25);
        const fx = Math.sin(heading), fz = Math.cos(heading);
        for (const p of list) p.life -= dt / (special ? (hot ? 0.95 : 0.65) : hot ? 0.55 : 0.32);
        list.unshift({ y: y + tail.y, x: x + fx * lamps.back, z: z + fz * lamps.back, rx: -fz, rz: fx, life: 1 });
        while (list.length > LONG || list.at(-1).life <= 0) list.pop();
        c.set(hot ? AMBER : RED);
        for (let side = 0; side < 2; side++) for (let i = 0; i < LONG; i++) {
          const p = list[Math.min(i, list.length - 1)], at = ((n * 2 + side) * LONG + i) * 6, off = side ? 0.62 : -0.62;
          const glow = i < list.length ? p.life ** 1.5 * fast * (hot ? 0.9 : special ? 0.7 : 0.45) : 0;
          if (special) tint(c, own, 1 - p.life, side, time);
          for (let k = 0; k < 2; k++) {
            const w = off + (k ? wide : -wide);
            pos.set([p.x + p.rx * w, p.y, p.z + p.rz * w], at + k * 3);
            color.set([c.r * glow, c.g * glow, c.b * glow], at + k * 3);
          }
        }
      });
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
    },
  };
}

// The glow behind a car that drifts. It grows for as long as the drift is held, and changes colour with each step of the reward.
export const DRIFT_COLORS = [CYAN, CYAN, AMBER, HOT];
export function buildDriftGlow(scene) {
  const full = DRIFT.at(-1).held;
  const glows = Array.from({ length: 4 }, () => {
    const pool = flat(1, 1, light(CYAN, 1, { map: dot }), 0, 0, 0), wheels = [halo(CYAN), halo(CYAN)];
    scene.add(pool, ...wheels);
    return { pool, wheels, size: 0 };
  });
  return {
    move(poses, racers, dt) {
      glows.forEach(({ pool, wheels }, n) => {
        const it = glows[n], pose = poses[n], held = racers[n]?.out ? 0 : racers[n]?.gear.drift ?? 0;
        // It follows the drift at once, and fades away after it.
        it.size = held ? Math.min(1, held / full) : Math.max(0, it.size - dt * 5);
        const on = Boolean(pose) && it.size > 0.04;
        pool.visible = wheels[0].visible = wheels[1].visible = on;
        if (!on) return;
        if (held) for (const o of [pool, ...wheels]) o.material.color.set(DRIFT_COLORS[driftLevel(held)]);
        const { x, y, z, heading } = pose, fx = Math.sin(heading), fz = Math.cos(heading);
        pool.position.set(x - fx * 1.6, y + 0.07, z - fz * 1.6);
        pool.scale.setScalar(4 + it.size * 6);
        pool.material.opacity = 0.35 + it.size * 0.65;
        wheels.forEach((wheel, i) => {
          const side = i ? 0.95 : -0.95;
          wheel.position.set(x - fx * 1.7 + fz * side, y + 0.4 + it.size * 0.35, z - fz * 1.7 - fx * side);
          wheel.scale.setScalar(0.8 + it.size * 1.3);
          wheel.material.opacity = 0.5 + it.size * 0.5;
        });
      });
    },
  };
}

// Glowing tyre marks: a loop of quads, oldest overwritten first.
export function buildMarks(scene) {
  const MAX = 900;
  const pos = new Float32Array(MAX * 12), idx = [];
  for (let i = 0; i < MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, light(HOT, 0.5, { side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  let next = 0;
  let last = [];
  return {
    lift(wheel) { last[wheel] = null; },
    clear() { pos.fill(0); g.attributes.position.needsUpdate = true; last = []; },
    draw(wheel, x, y, z) {
      const old = last[wheel];
      if (!old) { last[wheel] = { x, y, z }; return; }
      const dx = x - old.x, dz = z - old.z, d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      const nx = (-dz / d) * 0.14, nz = (dx / d) * 0.14;
      const a = old.a ?? [old.x + nx, old.z + nz], b = old.b ?? [old.x - nx, old.z - nz];
      const c = [x - nx, z - nz], e = [x + nx, z + nz];
      pos.set([a[0], old.y + 0.03, a[1], b[0], old.y + 0.03, b[1], c[0], y + 0.03, c[1], e[0], y + 0.03, e[1]], next * 12);
      next = (next + 1) % MAX;
      g.attributes.position.needsUpdate = true;
      last[wheel] = { x, y, z, a: e, b: c };
    },
  };
}

// Puffs of smoke and sparks, a fixed number of them, oldest used again first.
export function buildSmoke(scene) {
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
