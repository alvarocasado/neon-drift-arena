import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP, LAPS } from '../src/sim.js';
import { createDriver, LEVEL } from '../src/driver.js';
import { TRACK, ROAD } from '../src/track.js';
import { placeCar } from '../src/car.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };
const onRoad = (sim) => sim.racers.every((r) => Math.abs(r.at.side) < ROAD + 0.3);

// Runs one race with a driver of the given skill in your seat, until you and everyone else finish.
function race(sim, corner, seconds = 260) {
  const me = createDriver({ corner, lane: 0 });
  sim.reset();
  while (sim.clock < seconds && !sim.racers.every((r) => r.finish)) {
    sim.step(sim.clock < 0 ? idle : me.drive(sim.racers[0], sim.racers.slice(1), STEP));
    if (sim.clock > 0 && Math.random() < 0.01) assert.ok(onRoad(sim));
  }
  const you = sim.racers[0], best = Math.min(...sim.racers.slice(1).map((r) => r.finish));
  assert.ok(sim.racers.every((r) => r.finish), 'everyone finishes');
  return { won: you.finish < best, behind: you.finish - best };
}

test('nobody moves during the countdown', () => {
  const sim = createSim(RAPIER, 'track'), before = sim.pose().x;
  while (sim.clock < -0.1) sim.step({ steer: 1, throttle: 1, brake: 0 });
  assert.ok(Math.abs(sim.pose().x - before) < 0.01);
});

test('the drivers get quicker for a quick player, who can still win', () => {
  const sim = createSim(RAPIER, 'track');
  sim.setLevel(8);
  const runs = Array.from({ length: 5 }, () => race(sim, 14));
  assert.ok(sim.level > 9.5, `level ${sim.level}`);
  assert.ok(runs.some((r) => r.won));
  assert.ok(runs.slice(2).every((r) => Math.abs(r.behind) < 6), runs.map((r) => r.behind.toFixed(1)).join());
});

test('the drivers ease off for a slow player until the race is close', () => {
  const sim = createSim(RAPIER, 'track');
  const runs = Array.from({ length: 5 }, () => race(sim, 5));
  assert.ok(sim.level < 7, `level ${sim.level}`);
  assert.ok(Math.abs(runs.at(-1).behind) < 6, runs.map((r) => r.behind.toFixed(1)).join());
});

test('winning always makes the next race harder', () => {
  const sim = createSim(RAPIER, 'track');
  sim.setLevel(6);
  assert.ok(race(sim, 14).won);
  assert.ok(sim.level >= 6 * 1.06);
});

test('a missing or broken saved level falls back to the starting one', () => {
  const sim = createSim(RAPIER, 'track');
  for (const bad of [undefined, null, 'x', NaN]) { sim.setLevel(bad); assert.equal(sim.level, LEVEL.start); }
  sim.setLevel(99);
  assert.equal(sim.level, LEVEL.max);
});

test('a driver who is spun around gets going again', () => {
  const sim = createSim(RAPIER, 'track');
  while (sim.clock < 8) sim.step(idle);
  for (const r of sim.racers.slice(1)) placeCar(r.car, { ...sim.pose(r), heading: sim.pose(r).heading + Math.PI });
  const from = sim.racers.map((r) => r.total);
  while (sim.clock < 24) sim.step(idle);
  sim.racers.slice(1).forEach((r, i) => assert.ok(r.total - from[i + 1] > 120, `${r.name} made ${r.total - from[i + 1]} m`));
});

test('rocking over the line does not count as laps', () => {
  const sim = createSim(RAPIER, 'track'), you = sim.racers[0], p = TRACK.list[0], heading = Math.atan2(p.tx, p.tz);
  while (sim.clock < 12) sim.step(idle); // let the others get away
  for (let i = 0; i < 8; i++) {
    const at = TRACK.spot(i % 2 ? 3 : TRACK.count - 3, 0);
    placeCar(you.car, { ...at, heading });
    for (let k = 0; k < 20; k++) sim.step(idle);
  }
  assert.ok(you.laps < 1 && !you.finish && sim.lap() === 1);
});

test('wild driving never leaves the road or breaks the race', () => {
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sim = createSim(RAPIER, 'track');
  let input = idle;
  for (let n = 0; sim.clock < 170; n++) {
    if (n % 60 === 0) input = { steer: rnd() * 2 - 1, throttle: rnd() < 0.85 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0 };
    sim.step(input);
    if (n % 30 === 0) assert.ok(onRoad(sim), `off the road at ${sim.clock}`);
  }
  assert.ok(sim.racers.slice(1).every((r) => r.laps >= LAPS - 1));
});
