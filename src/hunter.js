// The computer drivers in arena mode. They pick a car, chase it, shoot and ram it, then swing away for the next go.
import { CAR, steerLock } from './car.js';
import { GUN } from './weapons.js';
import { clamp, turnTo } from './math.js';

const LOOKS = [0, 0.2, -0.2, 0.45, -0.45, 0.75, -0.75, 1.1, -1.1, 1.6, -1.6]; // ways to turn, in radians, when something is in front
const THINK = 1 / 30; // seconds between two looks around

export function createHunter({ arena, share = 1, pickups, things, random }) {
  const { solid, maze } = arena;
  const blocks = things.filter((t) => t.kind === 'heavy');
  const fresh = () => ({ look: 0, way: 0, clear: 40, away: 0, goal: null, prey: null, plan: 0, via: null, wait: 1.5 + random() * 2, stuck: 0, back: 0, boost: false, slide: 0, scared: false });
  let me = fresh(), skill = 0.5;

  // How far a car can go this way before it meets something, in metres.
  function room(p, h, far) {
    const fx = Math.sin(h), fz = Math.cos(h);
    for (let d = 3; d < far; d += 2.5) {
      const x = p.x + fx * d, z = p.z + fz * d;
      if (solid(x - fz * 1.7, z + fx * 1.7) || solid(x + fz * 1.7, z - fx * 1.7)) return d;
      if (blocks.some(({ body }) => { const q = body.translation(); return Math.hypot(q.x - x, q.z - z) < 3.2; })) return d;
    }
    return far;
  }

  // Close, in front, hurt, and not already chased by the others: that makes good prey.
  function choose(racer, p, rivals, others) {
    const cost = (o) => {
      const q = o.car.body.translation(), dx = q.x - p.x, dz = q.z - p.z;
      const chased = others.filter((r) => r !== o && r.prey === o).length;
      return Math.hypot(dx, dz) + Math.abs(turnTo(racer.car.heading, Math.atan2(dx, dz))) * 12 + chased * 30 + (o.driver ? 0 : 30 - skill * 45) + o.health * 0.25 + (o.gear.safe > 0.5 ? 40 : 0) - (o === me.prey ? 14 : 0);
    };
    return rivals.reduce((a, b) => (a && cost(a) <= cost(b) ? a : b), null);
  }

  // A place to drive to, this far away in this direction. In a maze it must be in the open, so come closer until it is.
  function away(p, h, far) {
    const { wide, long } = arena;
    for (let d = far; ; d -= 4) {
      const x = clamp(p.x + Math.sin(h) * d, 8 - wide, wide - 8), z = clamp(p.z + Math.cos(h) * d, 8 - long, long - 8);
      if (!maze || d < 8 || !solid(x, z, 4)) return { x, z };
    }
  }

  return {
    reset() { me = fresh(); },
    setSkill(next) { skill = clamp(next * share, 0, 1); },

    // Returns the same shape as the player's controls.
    drive(racer, others, dt) {
      const { car, gear } = racer, p = car.body.translation(), speed = Math.hypot(car.vx, car.vz);
      const rivals = others.filter((o) => !o.out);
      me.stuck = speed < 2 ? me.stuck + dt : 0;
      if (me.stuck > 0.9) { me.stuck = 0; me.back = 0.9; }
      me.away = Math.max(0, me.away - dt);
      me.wait = Math.max(0, me.wait - dt);
      me.look -= dt;

      if (me.look <= 0) {
        me.look = THINK;
        me.prey = racer.prey = choose(racer, p, rivals, others);
        const q = me.prey?.car.body.translation(), far = q ? Math.hypot(q.x - p.x, q.z - p.z) : Infinity;
        const off = q ? turnTo(car.heading, Math.atan2(q.x - p.x, q.z - p.z)) : 0;

        // Went past it, or badly hurt: get some distance first.
        const flee = racer.health < 35 && !me.scared;
        if (racer.health > 60) me.scared = false;
        if (!me.away && ((far < 14 - skill * 5 && Math.abs(off) > 1.2) || flee)) {
          me.away = flee ? 3 : 3.6 - skill * 3.2 + random() * 0.8;
          me.scared ||= flee;
          const h = car.heading + (random() - 0.5), run = 45 - skill * 22;
          me.goal = away(p, h, run);
        }
        let goal = me.goal;
        if (!me.away) {
          const soon = (far / (GUN.speed + speed)) * skill; // aim ahead of a moving car, where a shot would meet it
          goal = q ? { x: q.x + me.prey.car.vx * soon, z: q.z + me.prey.car.vz * soon } : { x: 0, z: 14 };
        }
        // Pick up something on the way.
        if (!gear.item && (far > 18 || me.away)) {
          const near = pickups.filter((s) => s.gone <= 0).map((s) => ({ s, d: Math.hypot(s.x - p.x, s.z - p.z), a: Math.abs(turnTo(car.heading, Math.atan2(s.x - p.x, s.z - p.z))) }))
            .filter(({ d, a }) => d < 28 && a < 0.9).sort((a, b) => a.d + a.a * 15 - b.d - b.a * 15)[0];
          if (near) goal = near.s;
        }
        if (maze) {
          if ((me.plan -= THINK) <= 0) { me.plan = 0.2; me.via = arena.route(p, goal); }
          goal = me.via;
        }
        // Go for the goal, or the clearest way that is not too far off it.
        const want = Math.atan2(goal.x - p.x, goal.z - p.z), reach = Math.hypot(goal.x - p.x, goal.z - p.z), look = Math.min(12 + speed * 1.1, 45);
        let best = Infinity;
        for (const turn of LOOKS) {
          const clear = room(p, want + turn, look);
          const cost = Math.abs(turn) + (clear >= Math.min(look, reach) ? 0 : (1 - clear / look) * 4);
          if (cost < best) { best = cost; me.way = want + turn; me.clear = clear; }
        }
      }

      const off = turnTo(me.way, car.heading), sharp = Math.abs(off); // to the right is positive
      if (me.back > 0) {
        me.back -= dt;
        return { steer: -Math.sign(off) * 0.8, throttle: 0, brake: 1 };
      }
      const steer = clamp((sharp > 1.4 ? Math.sign(off) : Math.atan((4 * CAR.axle * Math.sin(off)) / 11)) / steerLock(speed), -0.88, 0.88);

      // Where the others are, seen from here
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      const seen = rivals.filter((o) => !maze || arena.sees(p, o.car.body.translation())).map((o) => {
        const q = o.car.body.translation(), ex = q.x - p.x, ez = q.z - p.z, far = Math.hypot(ex, ez);
        const soon = (far / (GUN.speed + speed)) * skill, ax = ex + o.car.vx * soon, az = ez + o.car.vz * soon; // where a shot would meet it
        return { o, far, front: ex * fx + ez * fz, aside: Math.abs(ax * -fz + az * fx) };
      });
      const fire = !me.wait && seen.some(({ o, front, aside }) => front > 5 && front < 22 + skill * 33 && aside < GUN.reach * 0.8 + front * 0.05 * (1 - skill) && !o.gear.safe);
      if (fire) me.wait = 3.6 - skill * 3.2 + random() * 0.8 * 0.6;

      const chased = others.some((o) => !o.out && o.prey === racer), ahead = seen.find(({ o }) => o === me.prey);
      const worthIt = {
        shield: () => chased && racer.health < 80,
        nitro: () => sharp < 0.2 && me.clear > 30,
        oil: () => seen.some(({ front, far }) => front < -5 && far < 20),
        emp: () => seen.some(({ far, o }) => far < 18 && !o.gear.safe),
        missile: () => Boolean(ahead) && ahead.front > 12 && ahead.far < 60 && ahead.front > ahead.far * 0.85 && !ahead.o.gear.safe,
      };
      const use = Boolean(gear.item) && gear.held > 4 - skill * 3.6 && !gear.jam && worthIt[gear.item]();

      const top = Math.min(16 + skill * 22, sharp > 1.4 ? 9 : 8 + (4 + skill * 3) / Math.max(0.12, sharp), 5 + Math.sqrt(11 * me.clear));
      const over = speed - top;
      // The better ones throw the car into a slide for a hard turn, which swings the nose round much sooner.
      if (sharp > 0.8 && speed > 12 && skill > 0.25 && !me.slide) me.slide = Math.sign(off);
      if (me.slide && (sharp < 0.3 || speed < 7 || Math.sign(off) !== me.slide)) me.slide = 0;
      if (me.slide) return { steer: me.slide, throttle: 1, brake: car.drift ? 0 : 1, fire, use };
      me.boost = sharp < 0.25 && me.clear > 25 && gear.boost > (me.boost ? 0 : 0.8 - skill * 0.4);
      return {
        steer: over > 1 ? clamp(steer, -0.24, 0.24) : steer, // braking hard while turning would start a drift
        throttle: over > 0 ? 0 : clamp(-over * 0.7 + 0.15, 0, 1),
        brake: over > 1 ? clamp(over * 0.25, 0.2, 1) : 0,
        boost: me.boost,
        fire,
        use,
      };
    },
  };
}
