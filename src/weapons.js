// Boost and the gun. Both work on top of the car, so how it drives stays the same.
import { ROAD } from './track.js';
import { CAR } from './car.js';
import { clamp } from './math.js';

export const BOOST = {
  push: 6.5,     // extra pull, m/s²
  top: 52,       // no push above this speed, m/s
  lasts: 2.4,    // seconds from a full meter
  refill: 11,    // seconds to fill while driving
  drift: 2.2,    // drifting fills it this many times faster
  most: 1.5,     // how full it gets with what long drifts earn, where 1 is a full meter
};
// A drift held this many seconds earns this much of the meter on top, once you come out of it without a crash.
export const DRIFT = [{ held: 0.7, earns: 0.12 }, { held: 1.4, earns: 0.28 }, { held: 2.4, earns: 0.5 }];
export const driftLevel = (held) => DRIFT.filter((d) => held >= d.held).length;
const CRASH = 3; // a change of speed in m/s that ends a drift with nothing
export const GUN = {
  speed: 75,     // m/s on top of the car's own
  reload: 0.45,  // seconds between shots
  life: 1.1,     // seconds before a shot fades
  reach: 1.7,    // metres from the middle of a car that still count as a hit
  slow: 0.68,    // share of its speed a car keeps when hit
  shove: 5,      // sideways push, m/s
  blast: 4,      // metres around a hit where loose things get thrown
  safe: 1.5,     // seconds after a hit when nothing else can hit that car
  hurt: 25,      // health a hit takes in arena mode
  mercy: 9,      // seconds after a hit when the computer drivers leave that car alone
};

export const armed = () => ({ boost: 0.5, drift: 0, boosting: false, reload: 0, safe: 0, mercy: 0, spent: false, item: null, held: 0, pressed: false, nitro: 0, shield: false, jam: 0, slide: 0 });

// harm: takes health from a car that was hit, in arena mode.
export function createWeapons({ track, arena, racers, things, harm }, hear) {
  const shots = [];

  const offRoad = (s) => {
    if (track) {
      s.at = track.locate(s.x, s.z, s.at.index);
      return Math.abs(s.at.side) > ROAD - 0.2;
    }
    return arena.solid(s.x, s.z);
  };

  // How close the shot's path in this step came to a point, and how far to its right that point was.
  const miss = (s, p, dt) => {
    const dx = p.x - s.x, dz = p.z - s.z, v = Math.hypot(s.vx, s.vz), ux = s.vx / v, uz = s.vz / v;
    const t = clamp(dx * ux + dz * uz, -v * dt, 0);
    return { d: Math.hypot(dx - ux * t, dz - uz * t), right: dx * -uz + dz * ux };
  };

  // A shield takes the hit instead, and breaks.
  function blocked(r) {
    if (!r.gear.shield) return false;
    const p = r.car.body.translation();
    r.gear.shield = false;
    r.gear.safe = 0.8;
    hear('block', { x: p.x, z: p.z, racer: r });
    return true;
  }

  // ux, uz: the way the shot was going. right: how far to its right the middle of the car was.
  function hit(r, { by, ux, uz, right, slow = GUN.slow, shove = GUN.shove, hurt = GUN.hurt }) {
    if (r.gear.safe || blocked(r)) return;
    const { body } = r.car, v = body.linvel(), p = body.translation();
    // Shove it to the side it was already on, so a clipped car is pushed clear and not into the shot.
    const way = right >= 0 ? 1 : -1;
    body.setLinvel({ x: v.x * slow - uz * way * shove, y: v.y, z: v.z * slow + ux * way * shove }, true);
    r.gear.safe = GUN.safe;
    r.gear.mercy = GUN.mercy;
    r.gear.boosting = false;
    r.gear.drift = 0;
    hear('hit', { x: p.x, z: p.z, racer: r, by });
    harm?.(r, by, hurt);
  }

  // Counts how long a player drifts, and pays for it at the end. The computer drivers do without, so they stay as good as they were.
  function reward(r, speed, dt) {
    const { gear, car } = r;
    if (!r.human || r.finish || r.bump > CRASH) gear.drift = 0;
    else if (car.drift) { if (Math.abs(car.slip) > 0.17 && speed > 7) gear.drift += dt; }
    else if (gear.drift) {
      const level = driftLevel(gear.drift), p = car.body.translation();
      gear.drift = 0;
      if (!level) return;
      gear.boost = Math.min(BOOST.most, gear.boost + DRIFT[level - 1].earns);
      hear('drift', { x: p.x, z: p.z, racer: r, size: level });
    }
  }

  // A shot into a stack throws everything near it, so the whole thing scatters.
  function blast(s, power = 1) {
    const reach = GUN.blast * power;
    for (const { body } of things) {
      const p = body.translation(), dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz, p.y - 0.7);
      if (d > reach) continue;
      const m = Math.min(60, body.mass()) * 11 * power * (1 - d / reach / 1.5);
      body.applyImpulse({ x: (dx / (d + 1) + s.ux * 0.6) * m, y: m * 0.6, z: (dz / (d + 1) + s.uz * 0.6) * m }, true);
    }
  }

  return {
    shots, hit, blocked, blast,
    clear() { shots.length = 0; },

    // On a friend's device, which only shows them until the next word from the game
    coast(dt) { for (const s of shots) { s.x += s.vx * dt; s.z += s.vz * dt; } },

    // Before the physics step: boost pushes the car, the trigger adds a shot.
    use(r, input, dt) {
      const { gear, car } = r, speed = Math.hypot(car.vx, car.vz);
      gear.reload = Math.max(0, gear.reload - dt);
      gear.safe = Math.max(0, gear.safe - dt);
      gear.mercy = Math.max(0, gear.mercy - dt);

      // An empty meter needs a new press, so holding the button doesn't make it stutter.
      if (!input.boost) gear.spent = false;
      gear.boosting = Boolean(input.boost && !gear.jam && !input.brake && !gear.spent && gear.boost > 0 && car.speed > 1);
      if (gear.boosting) {
        gear.boost = Math.max(0, gear.boost - dt / BOOST.lasts);
        if (!gear.boost) gear.spent = true;
        const push = BOOST.push * clamp((BOOST.top - speed) / 8, 0, 1) * CAR.mass * dt;
        // Along the way the car is going, so boosting in a drift carries the slide.
        const x = speed > 4 ? car.vx / speed : Math.sin(car.heading), z = speed > 4 ? car.vz / speed : Math.cos(car.heading);
        car.body.applyImpulse({ x: x * push, y: 0, z: z * push }, true);
      } else if (speed > 4) {
        gear.boost = Math.max(gear.boost, Math.min(1, gear.boost + (dt / BOOST.refill) * (car.drift ? BOOST.drift : 1)));
      }

      reward(r, speed, dt);

      if (input.fire && !gear.jam && !gear.reload) {
        gear.reload = GUN.reload;
        const p = car.body.translation(), fx = Math.sin(car.heading), fz = Math.cos(car.heading);
        const v = GUN.speed + Math.max(0, car.speed);
        shots.push({ x: p.x + fx * 2.6, z: p.z + fz * 2.6, vx: fx * v, vz: fz * v, ux: fx, uz: fz, life: GUN.life, by: r, at: r.at && { ...r.at } });
        hear('shot', { racer: r });
      }
    },

    // After it: move the shots and see what they meet.
    move(dt) {
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        s.life -= dt;
        let gone = s.life <= 0;
        if (!gone && offRoad(s)) { gone = true; hear('spark', s); }
        for (const r of gone ? [] : racers) {
          if (r === s.by || r.out || (r.team >= 0 && r.team === s.by.team) || track?.apart(r.at, s.at)) continue;
          const { d, right } = miss(s, r.car.body.translation(), dt);
          if (d > GUN.reach) continue;
          gone = true;
          if (r.gear.safe) hear('spark', s); else hit(r, { ...s, right });
          break;
        }
        for (const { body, r = 1.1 } of gone ? [] : things) {
          const p = body.translation();
          if (p.y > 3 || miss(s, p, dt).d > r) continue;
          blast(s);
          gone = true;
          hear('burst', s);
          break;
        }
        if (gone) shots.splice(i, 1);
      }
    },
  };
}
