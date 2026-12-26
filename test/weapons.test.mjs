import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { placeCar } from '../src/car.js';
import { trackOf } from '../src/track.js';
import { BOOST, GUN } from '../src/weapons.js';

await RAPIER.init();
const TRACK = trackOf('city');
const idle = { steer: 0, throttle: 0, brake: 0 };
const speed = ({ car }) => Math.hypot(car.vx, car.vz);
const run = (sim, input, seconds) => { for (let t = 0; t < seconds; t += STEP) sim.step(input); };

// You straight behind another car on the straight, both at the same speed, everyone else far away.
function chase(gap = 14) {
  const sim = createSim(RAPIER, 'city'), [you, them] = sim.racers;
  while (sim.clock < 0) sim.step(idle);
  const put = (r, i, v) => {
    const p = TRACK.list[i];
    placeCar(r.car, { ...TRACK.spot(i, 0), heading: Math.atan2(p.tx, p.tz) });
    r.car.body.setLinvel({ x: p.tx * v, y: 0, z: p.tz * v }, true);
    r.at = TRACK.locate(p.x, p.z);
  };
  const from = 4;
  put(you, from, 20);
  put(them, from + Math.round(gap / TRACK.gap), 20);
  sim.racers.slice(2).forEach((r, i) => put(r, Math.round(TRACK.count / 2) + i * 8, 0));
  sim.step(idle);
  return { sim, you, them };
}

test('a hit slows a car and shoves it aside, and it is safe for a moment after', () => {
  const { sim, you, them } = chase();
  const before = speed(them);
  let after = 0, hits = 0;
  for (let n = 0; n < 120; n++) {
    sim.step({ ...idle, throttle: 1, fire: true });
    for (const e of sim.news.splice(0)) if (e.kind === 'hit' && e.by === you) { hits++; const v = them.car.body.linvel(); after ||= Math.hypot(v.x, v.z); }
  }
  assert.equal(hits, 1, 'one hit, then safe');
  sim.step(idle);
  assert.ok(after < before * 0.95, `${before} to ${after}`);
  assert.ok(them.gear.safe > 0);
});

test('shots stop at the walls and run out', () => {
  const sim = createSim(RAPIER, 'city');
  while (sim.clock < -STEP * 2) sim.step({ ...idle, fire: true });
  assert.equal(sim.shots.length, 0, 'nobody fires during the countdown');
  while (sim.clock < 0) sim.step(idle);
  sim.step({ ...idle, fire: true });
  assert.ok(sim.shots.length >= 1);
  const shot = sim.shots[0];
  run(sim, idle, GUN.life + 0.1);
  assert.ok(!sim.shots.includes(shot));
});

test('a shot knocks the loose things in the arena about', () => {
  const sim = createSim(RAPIER, 'arena'), thing = sim.things[0].body, p = thing.translation(), from = { ...p };
  placeCar(sim.car, { x: p.x, z: p.z - 12, heading: 0 });
  sim.step({ ...idle, fire: true });
  run(sim, idle, 1);
  const q = thing.translation();
  assert.ok(Math.hypot(q.x - from.x, q.z - from.z) > 0.3);
});

test('boost makes the car quicker, runs out, and refills as you drive but not standing still', () => {
  const sims = [false, true].map((boost) => {
    const sim = createSim(RAPIER, 'arena');
    sim.racers[0].gear.boost = 1;
    run(sim, { ...idle, throttle: 1, boost }, 2);
    return sim;
  });
  const [plain, quick] = sims.map((s) => speed(s.racers[0]));
  assert.ok(quick > plain + 5, `${plain} against ${quick}`);
  const { gear } = sims[1].racers[0];
  run(sims[1], { ...idle, brake: 1, boost: true }, 0.1);
  gear.boost = 0.05;
  gear.spent = false;
  run(sims[1], { ...idle, throttle: 1, boost: true }, 0.4);
  assert.ok(gear.spent && !gear.boosting, 'empty until you let go');

  const still = createSim(RAPIER, 'arena'), was = still.racers[0].gear.boost;
  run(still, idle, 2);
  assert.equal(still.racers[0].gear.boost, was);
  assert.ok(BOOST.drift > 1);
});

test('the drivers shoot and boost, without ganging up on you', () => {
  const sim = createSim(RAPIER, 'city');
  let shots = 0, boosts = 0, mine = 0;
  while (sim.clock < 120) {
    sim.step({ ...idle, throttle: 0.6, steer: 0 });
    if (sim.racers.slice(1).some((r) => r.gear.boosting)) boosts += STEP;
    for (const e of sim.news.splice(0)) {
      if (e.kind === 'shot') shots++;
      if (e.kind === 'hit' && e.racer === sim.racers[0]) mine++;
    }
  }
  assert.ok(shots >= 5, `${shots} shots`);
  assert.ok(boosts > 3, `${boosts} s of boost`);
  assert.ok(mine <= 12, `hit ${mine} times`);
});
