// The computer drivers. They use the same car and the same controls as you do.
import { ROAD } from './track.js';
import { GUN } from './weapons.js';
import { CAR, steerLock } from './car.js';
import { clamp } from './math.js';

const BRAKING = 6.5; // how hard they plan to brake, m/s²

// The level is how much grip the drivers dare to use in corners, m/s². It follows how well you did in your last races.
export const LEVEL = { min: 3, start: 12, max: 16 };
export const clampLevel = (level) => clamp(Number(level) || LEVEL.start, LEVEL.min, LEVEL.max);

// The level that drives a lap in this time, from the lap times measured on that map.
export function levelOf(lap, laps) {
  if (lap >= laps[0]) return LEVEL.min;
  for (let i = 1; i < laps.length; i++) {
    if (lap >= laps[i]) return LEVEL.min + i - 1 + (laps[i - 1] - lap) / (laps[i - 1] - laps[i]);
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
  { name: 'Vega', share: 1.09, lane: 0 },
  { name: 'Bolt', share: 1, lane: -1.4 },
  { name: 'Nova', share: 0.92, lane: 1.4 },
];

// The fastest speed at each point that still lets the car slow down for what comes next.
function speeds({ count, gap, bend }, corner) {
  const v = bend.map((b) => Math.min(60, Math.sqrt(corner / Math.max(b, 1e-4))));
  for (let i = count * 2; i >= 0; i--) {
    const here = i % count, next = (i + 1) % count;
    v[here] = Math.min(v[here], Math.sqrt(v[next] ** 2 + 2 * BRAKING * gap));
  }
  return v;
}

// How long a lap takes a driver on its own at every level, like `laps` in maps.js, for a road nobody measured. It follows the
// racing line the way drive() below works the pedals, and leaves out the steering.
export function lapsOf(track) {
  const { count, bend, spot, line } = track, dt = 1 / 60, laps = [];
  const steps = line.map((side, i) => {
    const a = spot(i, side), b = spot(i + 1, line[(i + 1) % count]);
    return Math.hypot(b.x - a.x, b.z - a.z);
  });
  for (let level = LEVEL.min; level <= LEVEL.max; level++) {
    const plan = speeds(track, level), passed = [];
    let speed = 20, i = 0, along = 0;
    for (let t = 0; passed.length < 2; t += dt) {
      const over = speed - plan[(i + 1) % count], brake = over > 1 ? clamp(over * 0.25, 0.2, 1) : 0;
      const push = over > 0 ? 0 : clamp(-over * 0.7 + 0.15, 0, 1) * Math.min(CAR.engine, CAR.power / Math.max(4, speed));
      const pull = (push - brake * CAR.brake - CAR.drag * speed * speed - CAR.rolling) / CAR.mass;
      speed = Math.max(3, speed + (pull - bend[i] * speed * speed * 0.06) * dt); // bends cost a little speed
      along += speed * dt;
      while (along > steps[i]) {
        along -= steps[i];
        i = (i + 1) % count;
        if (!i) passed.push(t);
      }
    }
    // The best drivers slide wide now and then. A higher level is always quicker, as levelOf needs.
    const lap = (passed[1] - passed[0]) * (1 + 0.0007 * Math.max(0, level - 8) ** 2);
    laps.push(Math.min(lap, (laps.at(-1) ?? Infinity) - 0.05));
  }
  return laps;
}

// When each power-up is worth using
const worthIt = {
  shield: ({ gear }) => !gear.shield,
  nitro: ({ straight }) => straight,
  oil: ({ seen }) => seen.some(({ front, far }) => front < -5 && far < 22),
  emp: ({ seen }) => seen.some(({ o, far }) => far < 16 && !o.gear.mercy),
  // A missile goes to the next car up the road, so look at that one.
  missile({ seen }) {
    const next = seen.filter(({ gap }) => gap > 0).sort((a, b) => a.gap - b.gap)[0];
    return Boolean(next) && next.gap > 10 && next.gap < 90 && !next.o.gear.mercy;
  },
};

export function createDriver({ track, corner, lane, share = 1 }) {
  const { count, gap, length, line, spot } = track;
  let plan = speeds(track, corner);
  const fresh = () => ({ shift: lane, stuck: 0, back: 0, wait: 2.5 + share * 2, boost: false });
  let me = fresh();

  return {
    reset() { me = fresh(); },
    setCorner(next) { plan = speeds(track, next); },

    // racer: { car, at: { index, along, side } }. pace: 1 is flat out. Returns the same shape as the player's controls.
    drive(racer, others, dt, pace = 1) {
      const { car, at } = racer;
      const speed = Math.hypot(car.vx, car.vz);

      // Nose against a wall: back out, turning the other way.
      me.stuck = speed < 2 ? me.stuck + dt : 0;
      if (me.stuck > 1.2) { me.stuck = 0; me.back = 1.1; }

      // Pass a slower car: pick a side, and stay on it until the other car is well behind.
      let want = lane, limit = Infinity;
      const mine = clamp(line[at.index] + lane, -ROAD + 2.2, ROAD - 2.2);
      for (const o of others) {
        let ahead = (((o.at.along - at.along) % length) + length) % length;
        if (ahead > length / 2) ahead -= length;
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

      // Where the other cars are, seen from this one: metres ahead, metres to the side, and metres of track between them.
      const seen = others.filter((o) => !o.finish && !track.apart(o.at, at)).map((o) => {
        const q = o.car.body.translation(), ex = q.x - p.x, ez = q.z - p.z;
        return { o, front: ex * fx + ez * fz, aside: Math.abs(ex * -fz + ez * fx), far: Math.hypot(ex, ez), gap: o.total - racer.total };
      });

      // Shoot at whoever is straight ahead, but not too often, and never at a car that was hit lately.
      me.wait = Math.max(0, me.wait - dt);
      const fire = !me.wait && seen.some(({ o, front, aside }) => front >= 7 && front <= 34 && aside <= GUN.reach * 0.7 && !o.gear.mercy);
      if (fire) me.wait = 3.4 / share + (at.index % 7) * 0.25;

      // Boost where the road stays fast for a while.
      const { gear } = racer;
      let clear = Infinity;
      for (let k = 0; k * gap < speed * 1.6 + 12; k++) clear = Math.min(clear, plan[(at.index + k) % count]);
      me.boost = clear * pace > speed + 5 && limit === Infinity && gear.boost > (me.boost ? 0 : 0.6);

      const straight = clear * pace > speed + 6 && limit === Infinity;
      const use = Boolean(gear.item) && gear.held > 0.8 && !gear.jam && worthIt[gear.item]({ gear, seen, straight });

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
