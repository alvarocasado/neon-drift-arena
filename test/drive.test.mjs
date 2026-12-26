// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createCar, stepCar } from '../src/car.js';
import { arenaOf } from '../src/arena.js';

await RAPIER.init();
const { wide, long } = arenaOf('yard');
const hold = (steer = 0, throttle = 1, brake = 0) => ({ steer, throttle, brake });

// An endless empty floor
function drive(script, seconds) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  const car = createCar(RAPIER, world);
  const log = [];
  for (let t = 0; t < seconds; t += STEP) {
    stepCar(car, script(t), STEP);
    world.step();
    log.push({ t, slip: car.slip, speed: Math.hypot(car.vx, car.vz), along: car.speed, heading: car.heading });
  }
  return { at: (t) => log[Math.min(log.length - 1, Math.round(t / STEP))], log };
}
const flick = (t, side, after) => (t < 3 ? hold() : t < 3.4 ? hold(side, 0, 1) : after);

test('drives straight and reaches a sensible top speed', () => {
  const { log } = drive(() => hold(), 20);
  assert.ok(Math.abs(log.at(-1).heading) < 1e-3);
  assert.ok(log.at(-1).speed > 34 && log.at(-1).speed < 48, `top speed ${log.at(-1).speed}`);
});

test('gentle steering keeps its grip', () => {
  const { log } = drive((t) => hold(t > 3 ? 0.5 : 0), 8);
  assert.ok(Math.max(...log.map((l) => Math.abs(l.slip))) < 0.1);
});

for (const side of [1, -1]) {
  const name = side > 0 ? 'right' : 'left';
  test(`braking into a ${name} turn starts a drift that steering holds`, () => {
    const { at } = drive((t) => flick(t, side, hold(side)), 9);
    for (const t of [4.5, 6, 8.5]) {
      const deg = -side * at(t).slip * 57.3;
      assert.ok(deg > 20 && deg < 50, `slip ${deg} at ${t}s`);
      assert.ok(at(t).speed > 12, `speed ${at(t).speed} at ${t}s`);
    }
  });
  test(`letting go straightens a ${name} drift without a spin`, () => {
    const { at } = drive((t) => flick(t, side, t < 5 ? hold(side) : hold()), 8);
    assert.ok(Math.abs(at(6.2).slip) < 0.08);
    assert.ok(at(8).along > 15);
  });
}

test('the brake stops the car and then backs it up', () => {
  const { at } = drive((t) => (t < 2 ? hold() : hold(0, 0, 1)), 8);
  assert.ok(at(8).along < -5);
});

test('ramming a stack scatters it and costs some speed', () => {
  const sim = createSim(RAPIER);
  const crates = sim.things.filter((t) => t.kind === 'crate' && t.at.x > 0);
  sim.car.body.setTranslation({ x: 40, y: sim.car.body.translation().y, z: 34 }, true); // facing the crates
  let hardest = 0;
  for (let i = 0; i < 3 / STEP; i++) {
    sim.step(hold());
    hardest = Math.max(hardest, sim.bump);
  }
  const moved = crates.filter((t) => Math.hypot(t.body.translation().x - t.at.x, t.body.translation().z - t.at.z) > 1);
  assert.ok(moved.length >= 5, `${moved.length} crates moved`);
  assert.ok(hardest > 0.5);
  sim.reset();
  assert.ok(Math.abs(sim.pose().x) < 0.01);
  assert.ok(crates.every((t) => Math.abs(t.body.translation().x - t.at.x) < 0.01));
});

test('nothing leaves the arena in a minute of wild driving', () => {
  const sim = createSim(RAPIER);
  let seed = 7, input = hold();
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 60 / STEP; i++) {
    if (i % 90 === 0) input = random() < 0.2 ? hold(random() * 2 - 1, 0, 1) : hold(random() * 2 - 1);
    sim.step(input);
    const p = sim.pose();
    assert.ok(Math.abs(p.x) < wide + 1 && Math.abs(p.z) < long + 1, `car at ${p.x}, ${p.z}`);
  }
  for (const t of sim.things) {
    const p = t.body.translation();
    assert.ok(Math.abs(p.x) < wide + 2 && Math.abs(p.z) < long + 2 && p.y > -1, `${t.kind} at ${p.x}, ${p.y}, ${p.z}`);
  }
});
