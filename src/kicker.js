// The computer drivers in car football. In each team the one with the better way to the ball goes for it, and the other stays back.
import { steerFor } from './car.js';
import { BALL, GOAL } from './football.js';
import { clamp, turnTo } from './math.js';

const THINK = [0.4, 1 / 30]; // seconds between two looks around, for the worst driver and the best

// side: 1 when its team attacks the goal at +x, -1 for the one at -x
export function createKicker({ pitch, ball, side, random }) {
  const { wide, long } = pitch;
  const fresh = () => ({ look: 0, goal: { x: 0, z: 0 }, hurry: false, stuck: 0, back: 0, slide: 0, boost: false, wait: 2 + random() * 2, miss: 0, chase: false });
  let me = fresh(), skill = 0.5;
  const pause = () => THINK[0] + (THINK[1] - THINK[0]) * Math.sqrt(skill);

  // The way to the ball that sends it at the other goal, in metres. Being on the wrong side of it costs extra.
  function cost(car, b, dir) {
    const p = car.body.translation(), dx = b.x - p.x, dz = b.z - p.z, far = Math.hypot(dx, dz) || 1;
    return far + (1 - (dx * dir.x + dz * dir.z) / far) * 12;
  }

  function plan(racer, others) {
    const { car } = racer, p = car.body.translation(), speed = Math.hypot(car.vx, car.vz);
    const now = ball.translation(), v = ball.linvel(), mate = others.find((o) => o.team === racer.team);
    // Where the ball will be when it gets there. The better the driver, the better the guess.
    const soon = clamp(Math.hypot(now.x - p.x, now.z - p.z) / Math.max(16, speed + 6), 0, 1.6) * (0.35 + 0.65 * skill);
    const b = { x: clamp(now.x + v.x * soon * 0.9, 2 - wide, wide - 2), z: clamp(now.z + v.z * soon * 0.9, 2 - long, long - 2) };
    if (random() < pause() / 1.5) me.miss = (random() - 0.5) * (1 - skill) * 22;
    const to = { x: side * (wide + 3), z: clamp(b.z * 0.2, -5, 5) + me.miss }, far = Math.hypot(to.x - b.x, to.z - b.z) || 1;
    const dir = { x: (to.x - b.x) / far, z: (to.z - b.z) / far };
    const mine = cost(car, b, dir), theirs = mate ? cost(mate.car, b, dir) : Infinity;
    me.chase = mine < theirs + (me.chase ? 6 : -2);

    const dx = b.x - p.x, dz = b.z - p.z, behind = dx * dir.x + dz * dir.z, aside = dx * -dir.z + dz * dir.x; // aside: how far the line of the shot is to one side
    if (!me.chase) {
      // Between the ball and the own goal, further up when the ball is far away
      const up = clamp((side * b.x + wide) * 0.42, 7, 62);
      me.goal = { x: -side * wide + side * up, z: clamp(b.z * 0.5, -24, 24) };
      me.hurry = false;
    } else if (behind > 1 && Math.abs(aside) < behind * 2.6 + 3) {
      const lead = clamp(Math.abs(aside) * 0.9 - 0.8, 0, 14);
      me.goal = { x: b.x - dir.x * lead, z: b.z - dir.z * lead };
      me.hurry = true;
    } else {
      // On the wrong side: go round the ball without pushing it at the own goal.
      const way = Math.abs(b.z) > long - 9 ? Math.sign(b.z) : Math.sign(aside) || 1, out = Math.abs(behind) < 9 ? 8.5 : 6;
      me.goal = { x: b.x - dir.x * 10 + dir.z * way * out, z: b.z - dir.z * 10 - dir.x * way * out };
      me.hurry = true;
    }
    // In a goal: come out before turning anywhere else.
    if (Math.abs(p.x) > wide - 1) me.goal = { x: Math.sign(p.x) * (wide - 9), z: clamp(p.z, 4 - GOAL.half, GOAL.half - 4) };
    else me.goal = { x: clamp(me.goal.x, 4 - wide, wide - 4), z: clamp(me.goal.z, 4 - long, long - 4) };
    me.shot = { front: dx * Math.sin(car.heading) + dz * Math.cos(car.heading), aside: Math.abs(dx * -Math.cos(car.heading) + dz * Math.sin(car.heading)), good: Math.sin(car.heading) * dir.x + Math.cos(car.heading) * dir.z > 0.9, low: now.y < 3 };
  }

  return {
    reset() { me = fresh(); },
    setSkill(next) { skill = clamp(next, 0, 1); },

    // Returns the same shape as the player's controls.
    drive(racer, others, dt) {
      const { car, gear } = racer, p = car.body.translation(), speed = Math.hypot(car.vx, car.vz);
      me.wait = Math.max(0, me.wait - dt);
      if ((me.look -= dt) <= 0) { me.look = pause(); plan(racer, others); }
      const far = Math.hypot(me.goal.x - p.x, me.goal.z - p.z);
      me.stuck = speed < 1.5 && (me.hurry || far > 6) ? me.stuck + dt : 0;
      if (me.stuck > 0.8) { me.stuck = 0; me.back = 0.8; }

      const off = turnTo(Math.atan2(me.goal.x - p.x, me.goal.z - p.z), car.heading), sharp = Math.abs(off); // to the right is positive
      if (me.back > 0) {
        me.back -= dt;
        return { steer: -Math.sign(off) * 0.8, throttle: 0, brake: 1 };
      }
      if (!me.hurry && far < 8) { // waiting: turn to the ball as far as it can, and stand still
        return { steer: 0, throttle: 0, brake: car.speed > 1.5 ? 0.7 : 0 };
      }
      const steer = steerFor(off, speed);
      // A good driver takes a turn no faster than the car can hold it, and so comes out in line with the ball. A bad one runs wide.
      const hold = 5 + (far * (2.2 - skill * 1.4)) / (2 * Math.max(0.03, Math.sin(Math.min(sharp, Math.PI / 2))));
      const top = Math.min(12 + skill * 16, hold, sharp > 1.2 ? (far < 15 ? 5.5 : 10) : 8 + (5 + skill * 3) / Math.max(0.12, sharp), me.hurry ? 99 : 5 + far * 0.8);
      const over = speed - top;
      // Throw the car round for a hard turn with room for it.
      if (sharp > 0.9 && speed > 13 && far > 12 && !me.slide) me.slide = Math.sign(off);
      if (me.slide && (sharp < 0.35 || speed < 7 || Math.sign(off) !== me.slide)) me.slide = 0;
      if (me.slide) return { steer: me.slide, throttle: 1, brake: car.drift ? 0 : 1 };
      me.boost = me.hurry && sharp < 0.2 && far > 12 && gear.boost > (me.boost ? 0 : 0.9 - skill * 0.6);
      const fire = !me.wait && me.chase && me.shot.good && me.shot.low && me.shot.front > 6 && me.shot.front < 24 && me.shot.aside < BALL.r * 0.8;
      if (fire) me.wait = 5 - skill * 3 + random();
      return {
        steer: over > 1 ? clamp(steer, -0.24, 0.24) : steer, // braking hard while turning would start a drift
        throttle: over > 0 ? 0 : clamp(-over * 0.7 + 0.15, 0, 1),
        brake: over > 1 ? clamp(over * 0.25, 0.2, 1) : 0,
        boost: me.boost,
        fire,
      };
    },
  };
}
