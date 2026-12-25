// The computer drivers. They use the same car and the same controls as you do.
import { TRACK, ROAD } from './track.js';
import { CAR, steerLock } from './car.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BRAKING = 6.5; // how hard they plan to brake, m/s²

// corner: how much grip they dare to use, m/s². lane: metres they like to sit off the racing line.
export const DRIVERS = [
  { name: 'Vega', color: '#ff3d7f', corner: 9, lane: 0 },
  { name: 'Bolt', color: '#ffb43d', corner: 8.2, lane: -1.4 },
  { name: 'Nova', color: '#8f7bff', corner: 7.5, lane: 1.4 },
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
  const plan = speeds(corner);
  const fresh = () => ({ shift: lane, stuck: 0, back: 0 });
  let me = fresh();

  return {
    reset() { me = fresh(); },

    // racer: { car, at: { index, along, side } }. pace: 1 is flat out. Returns the same shape as the player's controls.
    drive(racer, others, dt, pace = 1) {
      const { car, at } = racer;
      const { count, gap, line, list, spot } = TRACK;
      const speed = Math.hypot(car.vx, car.vz);

      // Nose against a wall: back out, turning the other way.
      me.stuck = speed < 2 ? me.stuck + dt : 0;
      if (me.stuck > 1.2) { me.stuck = 0; me.back = 1.1; }

      // Pull over to pass a slower car ahead.
      let want = lane, limit = Infinity;
      for (const o of others) {
        const ahead = (((o.at.along - at.along) % TRACK.length) + TRACK.length) % TRACK.length;
        if (ahead < 2 || ahead > 9 + speed * 0.45) continue;
        const theirs = Math.hypot(o.car.vx, o.car.vz);
        if (theirs > speed + 1 || Math.abs(o.at.side - at.side) > 3.2) continue;
        const room = o.at.side > 0 ? -1 : 1;
        want = o.at.side + room * 3.6 - line[at.index];
        if (ahead < 7 && Math.abs(o.at.side - at.side) < 1.8) limit = theirs + 1.5;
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
