// The computer drivers. They use the same car and the same controls as you do.
import { TRACK, ROAD } from './track.js';
import { CAR, steerLock } from './car.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BRAKING = 6.5; // how hard they plan to brake, m/s²

// The level is how much grip the drivers dare to use in corners, m/s². It follows how well you race.
export const LEVEL = { min: 3, start: 12, max: 16 };
export const clampLevel = (level) => clamp(Number(level) || LEVEL.start, LEVEL.min, LEVEL.max);

// Lap times this car does at each level, measured with a driver alone on the track.
// Measure them again if the track or the car changes.
const LAPS_AT = [
  [3, 57.7], [4, 51.3], [5, 47.4], [6, 44.7], [7, 42.7], [8, 41.2], [9, 40], [10, 39],
  [11, 38.2], [12, 37.5], [13, 36.9], [14, 36.4], [15, 36], [16, 35.8],
];
export function levelOf(lap) {
  if (lap >= LAPS_AT[0][1]) return LAPS_AT[0][0];
  for (let i = 1; i < LAPS_AT.length; i++) {
    const [low, slow] = LAPS_AT[i - 1], [high, quick] = LAPS_AT[i];
    if (lap >= quick) return low + ((slow - lap) / (slow - quick)) * (high - low);
  }
  return LEVEL.max;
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

export function createDriver({ corner, lane }) {
  let plan = speeds(corner);
  const fresh = () => ({ shift: lane, stuck: 0, back: 0 });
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

      const top = Math.min(plan[(at.index + 1) % count] * pace, limit, Math.abs(off) > 1.4 ? 8 : Infinity);
      const over = speed - top;
      return {
        steer: over > 1 ? clamp(steer, -0.24, 0.24) : steer, // braking hard while turning would start a drift
        throttle: over > 0 ? 0 : clamp(-over * 0.7 + 0.15, 0, 1),
        brake: over > 1 ? clamp(over * 0.25, 0.2, 1) : 0,
      };
    },
  };
}
