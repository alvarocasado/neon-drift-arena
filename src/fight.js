// Arena mode: everyone against everyone. A knockout is a point, and the most points when time runs out wins.
import { clamp } from './math.js';

export const FIGHT = {
  lasts: 180,    // seconds
  health: 100,
  away: 3,       // seconds a knocked out car is gone
  safe: 2,       // seconds after it comes back when nothing can hit it
  // Ramming. The car that drives into the other does the damage, so a head-on crash hurts both.
  ram: { from: 8, each: 1.6, most: 40, rest: 0.6 }, // closing speed that starts to hurt in m/s, damage for each m/s above it, the most, and seconds between two
};

// Where cars start and come back, all facing the middle. The first four are the places at the start.
export const SPAWNS = [[-50, -52], [50, 52], [84, -14], [-84, 14], [50, -52], [-50, 52]].map(([x, z]) => ({ x, z, heading: Math.atan2(-x, -z) }));

export const fresh = () => ({ health: FIGHT.health, out: 0, score: 0, falls: 0, dealt: 0, bruised: 0 });

// place: puts a car somewhere, ready to drive. weapons: for the shield, which also takes a ram.
export function createFight({ racers, place, blocked }, hear) {
  const spot = (r) => r.car.body.translation();

  function harm(r, by, amount) {
    if (fight.over || r.out || r.health <= 0) return;
    const hurt = Math.min(r.health, amount);
    r.health -= hurt;
    by.dealt += hurt;
    if (r.health > 0) return;
    by.score++;
    r.falls++;
    r.out = FIGHT.away;
    const { x, z } = spot(r), { body } = r.car;
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.setEnabled(false);
    Object.assign(r.car, { vx: 0, vz: 0, speed: 0, slip: 0, sliding: 0 });
    r.gear.boosting = false;
    hear('out', { x, z, racer: r, by });
  }

  // Back at the spot furthest from everyone else.
  function comeBack(r) {
    const room = ({ x, z }) => Math.min(...racers.filter((o) => o !== r && !o.out).map((o) => Math.hypot(spot(o).x - x, spot(o).z - z)));
    const at = SPAWNS.reduce((a, b) => (room(b) > room(a) ? b : a));
    r.out = 0;
    r.health = FIGHT.health;
    place(r, at);
    r.gear.safe = FIGHT.safe;
    hear('back', { x: at.x, z: at.z, racer: r });
  }

  // before: how each car moved ahead of the physics step. knocks: how much that step changed it, in m/s.
  function rams(before, knocks) {
    const { from, each, most, rest } = FIGHT.ram;
    racers.forEach((a, i) => racers.forEach((b, j) => {
      if (j <= i || a.out || b.out || a.bruised || b.bruised || knocks[i] < 2 || knocks[j] < 2) return;
      const p = spot(a), q = spot(b), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d > 4.8) return;
      const into = Math.max(0, (before[i].x * dx + before[i].z * dz) / d), back = Math.max(0, -(before[j].x * dx + before[j].z * dz) / d);
      const closing = into + back;
      if (closing < from) return;
      a.bruised = b.bruised = rest;
      const size = Math.min(most, (closing - from) * each);
      for (const [r, by, share] of [[a, b, back / closing], [b, a, into / closing]]) {
        const amount = size * share;
        if (amount < 1 || r.gear.safe || blocked(r)) continue;
        hear('ram', { x: p.x + dx / 2, z: p.z + dz / 2, racer: r, by });
        harm(r, by, amount);
      }
    }));
  }

  const fight = {
    over: false,
    harm,
    left: (clock) => clamp(FIGHT.lasts - clock, 0, FIGHT.lasts),
    reset() {
      fight.over = false;
      for (const r of racers) { r.car.body.setEnabled(true); Object.assign(r, fresh()); }
    },
    step(clock, before, knocks, dt) {
      if (clock >= FIGHT.lasts) fight.over = true;
      if (fight.over) return;
      for (const r of racers) {
        r.bruised = Math.max(0, r.bruised - dt);
        if (r.out && (r.out -= dt) <= 0) comeBack(r);
      }
      rams(before, knocks);
    },
    // Most knockouts first. When equal, fewer times knocked out, and then more damage done.
    order: () => [...racers].sort((a, b) => b.score - a.score || a.falls - b.falls || b.dealt - a.dealt),
  };
  return fight;
}

// How good the drivers are in the arena, from 0 to 1. Every fight moves it, by how far you were ahead or behind.
export const SKILL = 0.4;
export function nextSkill(skill, yours, best) {
  const ahead = yours - best;
  return clamp(skill + (ahead > 0 ? clamp(ahead * 0.04, 0.05, 0.16) : clamp((ahead + 1) * 0.04, -0.16, 0)), 0, 1);
}
