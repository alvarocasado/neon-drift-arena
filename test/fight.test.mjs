import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createHunter } from '../src/hunter.js';
import { placeCar } from '../src/car.js';
import { FIGHT, nextSkill } from '../src/fight.js';
import { GUN } from '../src/weapons.js';
import { arenaOf } from '../src/arena.js';
import { ARENAS } from '../src/arenas.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };
const luck = (seed = 3) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (sim, input, seconds) => { for (let t = 0; t < seconds; t += STEP) sim.step(input); };

// You and one still car in the open, `gap` metres ahead. The other two are far away. Nobody else drives.
function duel(gap) {
  const sim = createSim(RAPIER, 'yard', luck()), [you, them, ...rest] = sim.racers;
  run(sim, idle, 3.01);
  for (const r of sim.racers.slice(1)) r.driver = { drive: () => idle, reset() {} };
  placeCar(you.car, { x: -20, z: 40, heading: Math.PI / 2 });
  placeCar(them.car, { x: gap - 20, z: 40, heading: 0 });
  rest.forEach((r, i) => placeCar(r.car, { x: 80, z: -20 + i * 10, heading: 0 }));
  return { sim, you, them };
}

test('four hits knock a car out, which is a point, and it comes back whole', () => {
  const { sim, you, them } = duel(15), hits = Math.ceil(FIGHT.health / GUN.hurt);
  for (let i = 1; i <= hits; i++) {
    placeCar(them.car, { x: -5, z: 40, heading: 0 });
    them.gear.safe = 0;
    run(sim, { ...idle, fire: true }, 0.5);
    assert.equal(them.health, Math.max(0, FIGHT.health - i * GUN.hurt));
  }
  assert.ok(them.out > 0 && you.score === 1 && them.falls === 1);
  assert.ok(sim.news.some((e) => e.kind === 'out' && e.racer === them && e.by === you));
  run(sim, idle, FIGHT.away);
  assert.ok(!them.out && them.health === FIGHT.health && them.gear.safe > 1);
  const p = them.car.body.translation();
  assert.ok(sim.arena.spawns.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 1));
});

test('the car that rams does the damage, and a shield takes it', () => {
  for (const shield of [false, true]) {
    const { sim, you, them } = duel(12);
    them.gear.shield = shield;
    you.car.body.setLinvel({ x: 24, y: 0, z: 0 }, true);
    run(sim, idle, 0.6);
    assert.equal(you.health, FIGHT.health);
    assert.ok(shield ? them.health === FIGHT.health && !them.gear.shield : them.health < FIGHT.health - 10, `health ${them.health}`);
  }
});

test('a knocked out car is really gone', () => {
  const { sim, you, them } = duel(8);
  sim.fight.harm(them, you, 999);
  you.car.body.setLinvel({ x: 20, y: 0, z: 0 }, true);
  run(sim, { ...idle, fire: true }, 0.8);
  assert.ok(you.car.body.translation().x > them.car.body.translation().x + 2, 'you drive straight through');
  assert.equal(you.health, FIGHT.health);
});

for (const { id } of ARENAS) test(`${id}: cars come back in the open, and a driver can reach every pick-up`, () => {
  const { spawns, pickups, things, solid, sees, route } = arenaOf(id);
  assert.ok(spawns.length >= 4 && new Set(pickups.map(String)).size === pickups.length);
  for (const [x, z] of pickups) assert.ok(!solid(x, z, 2), `pick-up at ${x}, ${z}`);
  for (const spot of spawns) {
    assert.ok(!solid(spot.x, spot.z, 4), `start at ${spot.x}, ${spot.z}`);
    assert.ok(things.every(([, x, , z]) => Math.hypot(x - spot.x, z - spot.z) > 4), `things at ${spot.x}, ${spot.z}`);
    for (const [x, z] of pickups) assert.ok(sees(spot, route(spot, { x, z })), `way to ${x}, ${z}`);
  }
});

for (const { id } of ARENAS) test(`${id}: a whole fight ends on time with a winner, and nobody gets stuck`, () => {
  const random = luck(11), sim = createSim(RAPIER, id, random), [you, ...others] = sim.racers;
  const me = createHunter({ arena: sim.arena, pickups: sim.pickups, things: sim.things, random }), still = sim.racers.map(() => 0);
  let longest = 0;
  while (!you.finish && sim.clock < FIGHT.lasts + 5) {
    sim.step(you.out || sim.clock < 0 ? idle : me.drive(you, others, STEP));
    sim.news.length = 0;
    sim.racers.forEach((r, i) => {
      still[i] = sim.clock > 1 && !r.out && Math.hypot(r.car.vx, r.car.vz) < 1.5 ? still[i] + STEP : 0;
      longest = Math.max(longest, still[i]);
    });
  }
  assert.ok(Math.abs(you.finish - FIGHT.lasts) < 0.1);
  const points = sim.racers.reduce((s, r) => s + r.score, 0), falls = sim.racers.reduce((s, r) => s + r.falls, 0);
  assert.ok(points === falls && points > 5, `${points} knockouts`);
  assert.ok(longest < 6, `a car stood still for ${longest.toFixed(1)} s`);
  const order = sim.order();
  assert.ok(order.every((r, i) => !i || r.score <= order[i - 1].score));
  sim.reset();
  assert.ok(sim.clock < 0 && !sim.fight.over && sim.racers.every((r) => r.health === FIGHT.health && !r.score && !r.finish && !r.out));
});

test('the drivers get tougher when you win and easier when you lose badly', () => {
  assert.ok(nextSkill(0.4, 5, 4) > 0.4 && nextSkill(0.4, 9, 2) > nextSkill(0.4, 5, 4));
  assert.equal(nextSkill(0.4, 3, 4), 0.4);
  assert.ok(nextSkill(0.4, 0, 5) < 0.4);
  assert.ok(nextSkill(1, 9, 0) === 1 && nextSkill(0, 0, 9) === 0);
});
