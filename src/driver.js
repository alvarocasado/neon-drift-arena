// The computer drivers. They use the same car and the same controls as you do.
import { TRACK, ROAD } from './track.js';
import { GUN } from './weapons.js';
import { CAR, steerLock } from './car.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BRAKING = 6.5; // how hard they plan to brake, m/s²

// The level is how much grip the drivers dare to use in corners, m/s². It follows how well you did in your last races.
export const LEVEL = { min: 3, start: 12, max: 16 };
export const clampLevel = (level) => clamp(Number(level) || LEVEL.start, LEVEL.min, LEVEL.max);

// Lap times this car does at each level, measured with a driver alone on the track.
// Measure them again if the track or the car changes.
const LAPS_AT = [
  [3, 57.3], [4, 51.2], [5, 47.2], [6, 44.5], [7, 42.4], [8, 40.8], [9, 39.6], [10, 38.7],
  [11, 38], [12, 37.3], [13, 36.5], [14, 35.9], [15, 35.6], [16, 35.4],
];
export function levelOf(lap) {
  if (lap >= LAPS_AT[0][1]) return LAPS_AT[0][0];
  for (let i = 1; i < LAPS_AT.length; i++) {
    const [low, slow] = LAPS_AT[i - 1], [high, quick] = LAPS_AT[i];
    if (lap >= quick) return low + ((slow - lap) / (slow - quick)) * (high - low);
  }
  return LEVEL.max;
}

// How much each of your last races counts for the drivers' level, newest first.
const WEIGHTS = [5, 4, 3, 2, 1];
export const REMEMBER = WEIGHTS.length;
export const usable = (races) => (Array.isArray(races) ? races.filter((r) => Number.isFinite(r) && r > 0).slice(0, REMEMBER) : []);

// races: the level you drove at in each race, newest first.
export function levelFrom(races) {
  const list = usable(races), sum = list.reduce((s, _, i) => s + WEIGHTS[i], 0);
  return list.length ? clampLevel(list.reduce((s, r, i) => s + r * WEIGHTS[i], 0) / sum) : LEVEL.start;
}

// Adds a race. When the new level has to reach at least `floor`, the race counts for as much as that takes.
export function remember(races, drove, floor = 0) {
  const old = usable(races).slice(0, REMEMBER - 1), sum = [drove, ...old].reduce((s, _, i) => s + WEIGHTS[i], 0);
  const need = (Math.min(floor, LEVEL.max) * sum - old.reduce((s, r, i) => s + r * WEIGHTS[i + 1], 0)) / WEIGHTS[0];
  return [Math.max(drove, need), ...old];
}

// share: how good each one is next to the level. lane: metres they like to sit off the racing line.
export const DRIVERS = [
  { name: 'Vega', color: '#ff3d7f', share: 1.09, lane: 0 },
  { name: 'Bolt', color: '#ffb43d', share: 1, lane: -1.4 },
  { name: 'Nova', color: '#8f7bff', share: 0.92, lane: 1.4 },
];

// The fastest speed at each point that still lets the car slow down for what comes next.
function speeds(corner) {
  const { count, gap, bend } = TRACK;
  const v = bend.map((b) => Math.min(60, Math.sqrt(corner / Math.max(b, 1e-4))));
  for (let i = count * 2; i >= 0; i--) {
    const here = i % count, next = (i + 1) % count;
    v[here] = Math.min(v[here], Math.sqrt(v[next] ** 2 + 2 * BRAKING * gap));
  }
  return v;
}

export function createDriver({ corner, lane, share = 1 }) {
  let plan = speeds(corner);
  const fresh = () => ({ shift: lane, stuck: 0, back: 0, wait: 2.5 + share * 2, boost: false });
  let me = fresh();

  return {
    reset() { me = fresh(); },
    setCorner(next) { plan = speeds(next); },

    // racer: { car, at: { index, along, side } }. pace: 1 is flat out. Returns the same shape as the player's controls.
    drive(racer, others, dt, pace = 1) {
      const { car, at } = racer;
      const { count, gap, line, list, spot } = TRACK;
      const speed = Math.hypot(car.vx, car.vz);

      // Nose against a wall: back out, turning the other way.
      me.stuck = speed < 2 ? me.stuck + dt : 0;
      if (me.stuck > 1.2) { me.stuck = 0; me.back = 1.1; }

      // Pass a slower car: pick a side, and stay on it until the other car is well behind.
      let want = lane, limit = Infinity;
      const mine = clamp(line[at.index] + lane, -ROAD + 2.2, ROAD - 2.2);
      for (const o of others) {
        let ahead = (((o.at.along - at.along) % TRACK.length) + TRACK.length) % TRACK.length;
        if (ahead > TRACK.length / 2) ahead -= TRACK.length;
        if (ahead < -6 || ahead > 9 + speed * 0.45) continue;
        const theirs = Math.hypot(o.car.vx, o.car.vz), beside = at.side - o.at.side;
        if ((ahead > 6 && theirs > speed + 1) || Math.abs(mine - o.at.side) > 3.2) continue;
        let way = Math.abs(beside) > 1.2 ? Math.sign(beside) : o.at.side > 0 ? -1 : 1;
        if (Math.abs(o.at.side + way * 3.4) > ROAD - 2) way = -way; // no room there
        want = o.at.side + way * 3.4 - line[at.index];
        if (ahead > 0 && ahead < 7 && Math.abs(beside) < 1.8) limit = theirs + 1.5;
      }
      me.shift += clamp(want - me.shift, -4 * dt, 4 * dt);

      const reach = 6 + speed * 0.38, i = at.index + Math.round(reach / gap);
      const j = i % count, goal = spot(i, clamp(line[j] + me.shift, -ROAD + 2.2, ROAD - 2.2));
      const p = car.body.translation(), dx = goal.x - p.x, dz = goal.z - p.z;
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      const off = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);

      if (me.back > 0) {
        me.back -= dt;
        // In reverse the nose swings the other way, so steer away from the goal.
        return { steer: -Math.sign(off) * 0.8, throttle: 0, brake: 1 };
      }
      // Spun around: full lock until the goal is in front again.
      const wheel = Math.abs(off) > 1.4 ? Math.sign(off) : Math.atan((2 * CAR.axle * 2 * Math.sin(off)) / Math.max(4, Math.hypot(dx, dz)));
      const steer = clamp(wheel / steerLock(speed), -0.88, 0.88); // short of the full lock that starts a drift

      // Shoot at whoever is straight ahead, but not too often, and never at a car that was hit lately.
      me.wait = Math.max(0, me.wait - dt);
      let fire = false;
      if (!me.wait) for (const o of others) {
        const q = o.car.body.translation(), ex = q.x - p.x, ez = q.z - p.z;
        const front = ex * fx + ez * fz, aside = Math.abs(ex * -fz + ez * fx);
        if (front < 7 || front > 34 || aside > GUN.reach * 0.7 || o.gear.mercy || o.finish) continue;
        fire = true;
        me.wait = 3.4 / share + (at.index % 7) * 0.25;
        break;
      }

      // Boost where the road stays fast for a while.
      const { gear } = racer;
      let clear = Infinity;
      for (let k = 0; k * gap < speed * 1.6 + 12; k++) clear = Math.min(clear, plan[(at.index + k) % count]);
      me.boost = clear * pace > speed + 5 && limit === Infinity && gear.boost > (me.boost ? 0 : 0.6);

      const use = gear.item && gear.held > 0.8 && !gear.jam && good(gear.item);
      function good(item) {
        const near = others.map((o) => {
          const q = o.car.body.translation(), ex = q.x - p.x, ez = q.z - p.z;
          return { o, front: ex * fx + ez * fz, d: Math.hypot(ex, ez), gap: o.total - racer.total };
        }).filter(({ o }) => !o.finish);
        if (item === 'shield') return !gear.shield;
        if (item === 'nitro') return clear * pace > speed + 6 && limit === Infinity;
        if (item === 'oil') return near.some(({ front, d }) => front < -5 && d < 22);
        if (item === 'emp') return near.some(({ o, d }) => d < 16 && !o.gear.mercy);
        // A missile goes to the next car ahead, so look at that one.
        const next = near.filter(({ gap }) => gap > 0).sort((a, b) => a.gap - b.gap)[0];
        return Boolean(next && next.gap > 10 && next.gap < 90 && !next.o.gear.mercy);
      }

      const top = Math.min(plan[(at.index + 1) % count] * pace, limit, Math.abs(off) > 1.4 ? 8 : Infinity);
      const over = speed - top;
      return {
        steer: over > 1 ? clamp(steer, -0.24, 0.24) : steer, // braking hard while turning would start a drift
        throttle: over > 0 ? 0 : clamp(-over * 0.7 + 0.15, 0, 1),
        brake: over > 1 ? clamp(over * 0.25, 0.2, 1) : 0,
        boost: me.boost && over < 0,
        fire,
        use,
      };
    },
  };
}
