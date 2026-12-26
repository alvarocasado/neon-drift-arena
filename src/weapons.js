// Boost and the gun. Both work on top of the car, so how it drives stays the same.
import { ARENA, PILLARS } from './arena.js';
import { TRACK, ROAD } from './track.js';
import { CAR } from './car.js';

export const BOOST = {
  push: 6.5,     // extra pull, m/s²
  top: 52,       // no push above this speed, m/s
  lasts: 2.4,    // seconds from a full meter
  refill: 11,    // seconds to fill while driving
  drift: 2.2,    // drifting fills it this many times faster
};
export const GUN = {
  speed: 75,     // m/s on top of the car's own
  reload: 0.45,  // seconds between shots
  life: 1.1,     // seconds before a shot fades
  reach: 1.7,    // metres from the middle of a car that still count as a hit
  slow: 0.68,    // share of its speed a car keeps when hit
  shove: 5,      // sideways push, m/s
  blast: 4,      // metres around a hit where loose things get thrown
  safe: 1.5,     // seconds after a hit when nothing else can hit that car
  mercy: 9,      // seconds after a hit when the computer drivers leave that car alone
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const armed = () => ({ boost: 0.5, boosting: false, reload: 0, safe: 0, mercy: 0, spent: false });

export function createWeapons({ place, racers, things }, hear) {
  const shots = [];

  const offRoad = (s) => {
    if (place === 'track') {
      s.at = TRACK.locate(s.x, s.z, s.at.index);
      return Math.abs(s.at.side) > ROAD - 0.2;
    }
    const { x, z, corner } = ARENA, ax = Math.abs(s.x), az = Math.abs(s.z);
    return ax > x || az > z || ax + az > x + z - corner || PILLARS.some((p) => Math.hypot(s.x - p.x, s.z - p.z) < p.r);
  };

  // How close the shot's path in this step came to a point, and how far to its right that point was.
  const miss = (s, p, dt) => {
    const dx = p.x - s.x, dz = p.z - s.z, v = Math.hypot(s.vx, s.vz), ux = s.vx / v, uz = s.vz / v;
    const t = clamp(dx * ux + dz * uz, -v * dt, 0);
    return { d: Math.hypot(dx - ux * t, dz - uz * t), right: dx * -uz + dz * ux };
  };

  function hitCar(r, s, right) {
    const { body } = r.car, v = body.linvel(), size = Math.hypot(s.vx, s.vz), ux = s.vx / size, uz = s.vz / size;
    // Shove it to the side it was already on, so a clipped car is pushed clear and not into the shot.
    const way = right >= 0 ? 1 : -1;
    body.setLinvel({ x: v.x * GUN.slow - uz * way * GUN.shove, y: v.y, z: v.z * GUN.slow + ux * way * GUN.shove }, true);
    r.gear.safe = GUN.safe;
    r.gear.mercy = GUN.mercy;
    r.gear.boosting = false;
    hear('hit', { x: r.car.body.translation().x, z: r.car.body.translation().z, racer: r, by: s.by });
  }

  // A shot into a stack throws everything near it, so the whole thing scatters.
  function blast(s) {
    const v = Math.hypot(s.vx, s.vz);
    for (const { body } of things) {
      const p = body.translation(), dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz, p.y - 0.7);
      if (d > GUN.blast) continue;
      const m = Math.min(60, body.mass()) * 11 * (1 - d / GUN.blast / 1.5);
      body.applyImpulse({ x: (dx / (d + 1) + s.vx / v * 0.6) * m, y: m * 0.6, z: (dz / (d + 1) + s.vz / v * 0.6) * m }, true);
    }
  }

  return {
    shots,
    clear() { shots.length = 0; },

    // Before the physics step: boost pushes the car, the trigger adds a shot.
    use(r, input, dt) {
      const { gear, car } = r, speed = Math.hypot(car.vx, car.vz);
      gear.reload = Math.max(0, gear.reload - dt);
      gear.safe = Math.max(0, gear.safe - dt);
      gear.mercy = Math.max(0, gear.mercy - dt);

      // An empty meter needs a new press, so holding the button doesn't make it stutter.
      if (!input.boost) gear.spent = false;
      gear.boosting = Boolean(input.boost && !input.brake && !gear.spent && gear.boost > 0 && car.speed > 1);
      if (gear.boosting) {
        gear.boost = Math.max(0, gear.boost - dt / BOOST.lasts);
        if (!gear.boost) gear.spent = true;
        const push = BOOST.push * clamp((BOOST.top - speed) / 8, 0, 1) * CAR.mass * dt;
        // Along the way the car is going, so boosting in a drift carries the slide.
        const x = speed > 4 ? car.vx / speed : Math.sin(car.heading), z = speed > 4 ? car.vz / speed : Math.cos(car.heading);
        car.body.applyImpulse({ x: x * push, y: 0, z: z * push }, true);
      } else if (speed > 4) {
        gear.boost = Math.min(1, gear.boost + (dt / BOOST.refill) * (car.drift ? BOOST.drift : 1));
      }

      if (input.fire && !gear.reload) {
        gear.reload = GUN.reload;
        const p = car.body.translation(), fx = Math.sin(car.heading), fz = Math.cos(car.heading);
        const v = GUN.speed + Math.max(0, car.speed);
        shots.push({ x: p.x + fx * 2.6, z: p.z + fz * 2.6, vx: fx * v, vz: fz * v, life: GUN.life, by: r, color: r.color, at: r.at && { ...r.at } });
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
          if (r === s.by) continue;
          const { d, right } = miss(s, r.car.body.translation(), dt);
          if (d > GUN.reach) continue;
          gone = true;
          if (r.gear.safe) hear('spark', s); else hitCar(r, s, right);
          break;
        }
        for (const { body } of gone ? [] : things) {
          const p = body.translation();
          if (p.y > 3 || miss(s, p, dt).d > 1.1) continue;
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
