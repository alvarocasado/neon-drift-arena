import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { placeCar } from '../src/car.js';
import { trackOf } from '../src/track.js';
import { ITEMS, POWER } from '../src/powerups.js';

await RAPIER.init();
const TRACK = trackOf('city');
const idle = { steer: 0, throttle: 0, brake: 0 }, use = { ...idle, use: true };
const luck = (seed = 3) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const speed = ({ car }) => { const v = car.body.linvel(); return Math.hypot(v.x, v.z); };
const run = (sim, input, seconds) => { for (let t = 0; t < seconds; t += STEP) sim.step(input); };

// A race with you behind one other car on the straight, both rolling, the rest far away.
function chase(gap, item) {
  const sim = createSim(RAPIER, 'city', luck()), [you, them] = sim.racers;
  while (sim.clock < 0) sim.step(idle);
  const put = (r, i, v) => {
    const p = TRACK.list[i];
    placeCar(r.car, { ...TRACK.spot(i, 0), heading: Math.atan2(p.tx, p.tz) });
    r.car.body.setLinvel({ x: p.tx * v, y: 0, z: p.tz * v }, true);
    r.at = TRACK.locate(p.x, p.z);
    r.total = r.at.along;
  };
  sim.racers.slice(2).forEach((r, i) => { put(r, Math.round(TRACK.count / 2) + i * 8, 0); r.total -= TRACK.length; });
  put(you, 3, 20);
  put(them, 3 + Math.round(gap / TRACK.gap), 20);
  you.gear.item = item;
  return { sim, you, them };
}

test('driving over a pick-up takes it, one at a time, and it comes back', () => {
  const sim = createSim(RAPIER, 'arena', luck()), { gear } = sim.racers[0], [a, b] = sim.pickups;
  const kind = a.kind;
  placeCar(sim.car, { x: a.x, z: a.z, heading: 0 });
  run(sim, idle, 0.1);
  assert.equal(gear.item, kind);
  placeCar(sim.car, { x: b.x, z: b.z, heading: 0 });
  run(sim, idle, 0.1);
  assert.ok(gear.item === kind && b.gone <= 0, 'the second stays where it is');
  run(sim, idle, POWER.back + 0.2);
  assert.ok(a.gone <= 0);
});

test('all five kinds turn up, and holding the button uses only one', () => {
  const sim = createSim(RAPIER, 'city', luck());
  assert.deepEqual([...new Set(sim.pickups.map((p) => p.kind))].sort(), Object.keys(ITEMS).sort());
  const free = createSim(RAPIER, 'arena', luck()), { gear } = free.racers[0];
  gear.item = 'oil';
  free.step(use);
  gear.item = 'oil';
  run(free, use, 0.2);
  assert.ok(free.slicks.length === 1 && gear.item === 'oil');
});

test('nitro is a burst of speed', () => {
  const [plain, quick] = ['', 'nitro'].map((item) => {
    const sim = createSim(RAPIER, 'arena', luck());
    sim.racers[0].gear.item = item;
    run(sim, { ...use, throttle: 1 }, 1.5);
    return speed(sim.racers[0]);
  });
  assert.ok(quick > plain + 9, `${plain} against ${quick}`);
});

test('a missile finds the car ahead, and a shield stops it', () => {
  for (const shield of [false, true]) {
    const { sim, you, them } = chase(45, 'missile');
    them.gear.shield = shield;
    const seen = [];
    for (let t = 0; t < 4 && !seen.length; t += STEP) {
      sim.step({ ...use, throttle: 0.5 });
      seen.push(...sim.news.splice(0).filter((e) => e.racer === them && ['hit', 'block'].includes(e.kind)));
    }
    assert.equal(seen[0]?.kind, shield ? 'block' : 'hit');
    assert.equal(them.gear.shield, false);
    if (!shield) assert.equal(seen[0].by, you);
  }
});

test('a missile with nobody ahead stays on the road and runs out', () => {
  const { sim, you } = chase(20, 'missile');
  you.total += 5000;
  sim.step(use);
  sim.racers.slice(1).forEach((r) => { r.gear.shield = true; });
  while (sim.missiles.length) {
    const [m] = sim.missiles;
    assert.ok(Math.abs(TRACK.locate(m.x, m.z).side) < 9.5);
    sim.step(idle);
  }
});

test('oil makes a car slide, but not the one that dropped it', () => {
  const { sim, you, them } = chase(20, null);
  const p = them.car.body.translation(), h = them.car.heading;
  them.gear.item = 'oil';
  sim.slicks.push({ x: p.x + Math.sin(h) * 8, z: p.z + Math.cos(h) * 8, by: you, at: them.at, life: 9, age: 5 });
  run(sim, idle, 0.6);
  assert.ok(them.gear.slide > 0 && them.car.wet < 1);
  run(sim, idle, 2);
  assert.equal(them.car.wet, 1, 'the grip comes back');

  const free = createSim(RAPIER, 'arena', luck());
  free.racers[0].gear.item = 'oil';
  run(free, { ...use, throttle: 1 }, 1);
  assert.ok(free.slicks.length === 1 && !free.racers[0].gear.slide);
});

test('an EMP scrambles cars close by and leaves the rest alone', () => {
  const { sim, you, them } = chase(14, 'emp');
  them.gear.item = 'nitro';
  sim.step(use);
  assert.ok(them.gear.jam > 1.5 && !you.gear.jam);
  assert.ok(sim.racers.slice(2).every((r) => !r.gear.jam));
  run(sim, idle, 1);
  assert.equal(them.gear.item, 'nitro', 'no power-ups while scrambled');
});

test('three races of chaos stay in one piece', () => {
  const rnd = luck(11), sim = createSim(RAPIER, 'city', rnd);
  let input = idle;
  for (let race = 0; race < 3; race++) {
    sim.reset();
    for (let n = 0; sim.clock < 60; n++) {
      if (n % 40 === 0) input = { steer: rnd() * 1.6 - 0.8, throttle: 1, brake: rnd() < 0.1 ? 1 : 0, boost: rnd() < 0.5, fire: rnd() < 0.5, use: rnd() < 0.5 };
      if (n % 200 === 0) for (const r of sim.racers) r.gear.item ??= Object.keys(ITEMS)[Math.floor(rnd() * 5)];
      sim.step(input);
      if (n % 30 === 0) for (const r of sim.racers) {
        const p = r.car.body.translation();
        assert.ok(Math.abs(TRACK.locate(p.x, p.z).side) < 9.6 && Math.abs(p.y) < 2, `${r.name} at ${p.x} ${p.y} ${p.z}`);
      }
    }
  }
});
