// Pick-ups on the ground, and what each one does. A car holds one at a time.
import { ARENA, PILLARS } from './arena.js';
import { TRACK, ROAD } from './track.js';
import { CAR } from './car.js';

export const ITEMS = {
  nitro: { name: 'Nitro', color: '#ffb43d' },
  shield: { name: 'Shield', color: '#28f0e0' },
  missile: { name: 'Missile', color: '#ff3d7f' },
  oil: { name: 'Oil', color: '#a98bff' },
  emp: { name: 'EMP', color: '#7fc4ff' },
};
const KINDS = Object.keys(ITEMS);

export const POWER = {
  back: 5,                                       // seconds until a taken pick-up returns
  reach: 2.3,                                    // metres at which a car takes it
  nitro: { lasts: 1.8, push: 13, top: 60 },      // seconds, m/s², m/s
  missile: { speed: 54, turn: 5, life: 6, reach: 2.2, slow: 0.4, shove: 8 },
  oil: { reach: 2.7, lasts: 25, slide: 1.1, grip: 0.3, most: 12 },
  emp: { reach: 26, jam: 2 },
};

// Where they wait: rows across the road, and a loose pattern in the arena.
const ROWS = [0.09, 0.27, 0.49, 0.67, 0.87];
const spots = (place) => (place === 'track'
  ? ROWS.flatMap((at) => [-5.2, 0, 5.2].map((side) => TRACK.spot(Math.round(at * TRACK.count), side)))
  : [[14, 14], [-14, 14], [14, -14], [-14, -14], [46, 28], [-46, 28], [46, -28], [-46, -28], [0, 48], [0, -48], [78, 0], [-78, 0]].map(([x, z]) => ({ x, z })));

const wrapTurn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createPowerups({ place, racers, things, weapons, random }, hear) {
  const pickups = spots(place).map((p) => ({ ...p, kind: KINDS[0], gone: 0 }));
  const missiles = [], slicks = [];
  // Deal the kinds out like cards, so all five keep turning up.
  let deck = [];
  const deal = () => {
    if (!deck.length) deck = [...KINDS].map((k) => [random(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
    return deck.pop();
  };

  const at = (r) => r.car.body.translation();

  // The next car up the road. In the arena there is nobody, so it goes for the nearest thing in front.
  function target(r) {
    if (place === 'track') {
      let best = null, gap = 160;
      for (const o of racers) {
        const d = o.total - r.total;
        if (o !== r && !o.finish && d > 0 && d < gap) { gap = d; best = o.car.body; }
      }
      return best;
    }
    const p = at(r), fx = Math.sin(r.car.heading), fz = Math.cos(r.car.heading);
    let best = null, near = 70;
    for (const { body } of things) {
      const q = body.translation(), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < near && dx * fx + dz * fz > d * 0.7) { near = d; best = body; }
    }
    return best;
  }

  const does = {
    nitro(r) { r.gear.nitro = POWER.nitro.lasts; },
    shield(r) { r.gear.shield = true; },
    missile(r) {
      const p = at(r), h = r.car.heading;
      missiles.push({ x: p.x + Math.sin(h) * 2.8, z: p.z + Math.cos(h) * 2.8, heading: h, life: POWER.missile.life, by: r, aim: target(r), at: r.at && { ...r.at } });
    },
    oil(r) {
      const p = at(r), h = r.car.heading;
      slicks.push({ x: p.x - Math.sin(h) * 3.6, z: p.z - Math.cos(h) * 3.6, by: r, life: POWER.oil.lasts, age: 0 });
      if (slicks.length > POWER.oil.most) slicks.shift();
    },
    emp(r) {
      const p = at(r);
      for (const o of racers) {
        const q = at(o);
        if (o === r || Math.hypot(q.x - p.x, q.z - p.z) > POWER.emp.reach || weapons.blocked(o)) continue;
        o.gear.jam = POWER.emp.jam;
        o.gear.mercy = Math.max(o.gear.mercy, 6);
        o.gear.boosting = false;
        o.gear.nitro = 0;
        hear('jam', { x: q.x, z: q.z, racer: o });
      }
    },
  };

  const hitsWall = (m) => {
    const { x, z, corner } = ARENA, ax = Math.abs(m.x), az = Math.abs(m.z);
    return ax > x || az > z || ax + az > x + z - corner || PILLARS.some((p) => Math.hypot(m.x - p.x, m.z - p.z) < p.r);
  };

  function fly(m, dt) {
    const { speed, turn, reach, slow, shove } = POWER.missile;
    m.life -= dt;
    let goal = m.aim?.translation();
    if (place === 'track') {
      m.at = TRACK.locate(m.x, m.z, m.at.index);
      // Follow the road until the target is close.
      if (!goal || Math.hypot(goal.x - m.x, goal.z - m.z) > 20) {
        const i = m.at.index + Math.round(11 / TRACK.gap);
        goal = TRACK.spot(i, TRACK.line[i % TRACK.count] * 0.8);
      }
    }
    if (goal) m.heading += clamp(wrapTurn(Math.atan2(goal.x - m.x, goal.z - m.z) - m.heading), -turn * dt, turn * dt);
    m.x += Math.sin(m.heading) * speed * dt;
    m.z += Math.cos(m.heading) * speed * dt;
    if (place === 'track') { // slide along the walls instead of ending there
      const over = Math.abs(m.at.side) - (ROAD - 0.8), t = TRACK.list[m.at.index];
      if (over > 0) { m.x += t.tz * Math.sign(m.at.side) * over; m.z -= t.tx * Math.sign(m.at.side) * over; }
    } else if (hitsWall(m)) { hear('burst', m); return true; }

    for (const r of racers) {
      const q = at(r), dx = q.x - m.x, dz = q.z - m.z;
      if (r === m.by || Math.hypot(dx, dz) > reach) continue;
      const fx = Math.sin(m.heading), fz = Math.cos(m.heading);
      weapons.hit(r, { by: m.by, ux: fx, uz: fz, right: dx * -fz + dz * fx, slow, shove });
      return true;
    }
    for (const { body } of things) {
      const q = body.translation();
      if (Math.hypot(q.x - m.x, q.z - m.z) > 1.4 || q.y > 3) continue;
      weapons.blast({ x: m.x, z: m.z, ux: Math.sin(m.heading), uz: Math.cos(m.heading) }, 1.7);
      hear('burst', m);
      return true;
    }
    if (m.life <= 0) hear('spark', m);
    return m.life <= 0;
  }

  return {
    pickups, missiles, slicks,

    clear() {
      missiles.length = slicks.length = 0;
      deck = [];
      for (const p of pickups) { p.gone = 0; p.kind = deal(); }
    },

    // Before the physics step. Each use needs its own press.
    use(r, input, dt) {
      const { gear, car } = r;
      if (input.use && !gear.pressed && gear.item && !gear.jam) {
        const kind = gear.item, p = at(r);
        gear.item = null;
        does[kind](r);
        hear('use', { racer: r, item: kind, x: p.x, z: p.z });
      }
      gear.pressed = Boolean(input.use);
      gear.jam = Math.max(0, gear.jam - dt);

      gear.nitro = Math.max(0, gear.nitro - dt);
      if (gear.nitro && !input.brake) {
        const speed = Math.hypot(car.vx, car.vz), { push, top } = POWER.nitro;
        const m = push * clamp((top - speed) / 8, 0, 1) * CAR.mass * dt;
        const x = speed > 4 ? car.vx / speed : Math.sin(car.heading), z = speed > 4 ? car.vz / speed : Math.cos(car.heading);
        car.body.applyImpulse({ x: x * m, y: 0, z: z * m }, true);
      }

      gear.slide = Math.max(0, gear.slide - dt);
      car.wet = gear.slide ? POWER.oil.grip : 1;
    },

    // After it
    move(dt) {
      for (const p of pickups) {
        if (p.gone > 0) {
          p.gone -= dt;
          if (p.gone <= 0) p.kind = deal();
          continue;
        }
        for (const r of racers) {
          const q = at(r);
          if (r.gear.item || Math.hypot(q.x - p.x, q.z - p.z) > POWER.reach) continue;
          r.gear.item = p.kind;
          r.gear.held = 0;
          p.gone = POWER.back;
          hear('pick', { racer: r, item: p.kind, x: p.x, z: p.z });
          break;
        }
      }
      for (let i = missiles.length - 1; i >= 0; i--) if (fly(missiles[i], dt)) missiles.splice(i, 1);
      for (let i = slicks.length - 1; i >= 0; i--) {
        const s = slicks[i];
        s.life -= dt;
        s.age += dt;
        for (const r of racers) {
          const q = at(r);
          if (r.gear.slide || r.gear.safe || (r === s.by && s.age < 1.5) || Math.hypot(q.x - s.x, q.z - s.z) > POWER.oil.reach) continue;
          if (Math.hypot(r.car.vx, r.car.vz) < 6 || weapons.blocked(r)) continue;
          r.gear.slide = POWER.oil.slide;
          // The tail steps out towards the side it is already leaning to.
          const way = Math.sign(r.car.slip || r.car.steer) || 1, v = r.car.body.angvel();
          r.car.body.setAngvel({ x: v.x, y: v.y + way * 1.5, z: v.z }, true);
          hear('slip', { racer: r, x: q.x, z: q.z });
        }
        if (s.life <= 0) slicks.splice(i, 1);
      }
      for (const { gear } of racers) if (gear.item) gear.held += dt;
    },
  };
}
