import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createKicker } from '../src/kicker.js';
import { placeCar } from '../src/car.js';
import { MATCH } from '../src/football.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };
const luck = (seed = 3) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (sim, input, seconds) => { for (let t = 0; t < seconds; t += STEP) sim.step(input); };

// Kicked off, with the other three standing still in the corners.
function kickOff() {
  const sim = createSim(RAPIER, 'pitch', luck()), [you, ...rest] = sim.racers;
  run(sim, idle, 3.01);
  for (const r of rest) r.driver = { drive: () => idle, reset() {}, setSkill() {} };
  rest.forEach((r, i) => placeCar(r.car, { x: i ? 50 : -50, z: i === 2 ? 38 : -38, heading: 0 }));
  return { sim, you, match: sim.match };
}
const push = (sim) => { for (let t = 0; t < 6 && !sim.match.stopped; t += STEP) sim.step({ ...idle, throttle: 1 }); };
const shoot = ({ ball }, x, speed) => { ball.setTranslation({ x, y: 2, z: 0 }, true); ball.setLinvel({ x: speed, y: 0, z: 0 }, true); };

test('a ball you push into the pink goal is your goal, and then everyone starts again', () => {
  const { sim, you, match } = kickOff();
  placeCar(you.car, { x: 50, z: 0, heading: Math.PI / 2 });
  shoot(match, 58, 0);
  push(sim);
  assert.deepEqual(match.score, [1, 0]);
  assert.ok(match.scorer === you && you.goals === 1 && !match.own && match.stopped);
  assert.ok(sim.news.some((e) => e.kind === 'goal' && e.team === 0));
  const { clock } = sim;
  run(sim, idle, MATCH.cheer + 0.1);
  const p = match.ball.translation(), q = you.car.body.translation();
  assert.ok(Math.hypot(p.x, p.z) < 0.5 && Math.hypot(q.x - you.start.x, q.z - you.start.z) < 1);
  assert.ok(sim.clock === clock, 'the clock stands still after a goal');
});

test('a ball only you touched in your own goal is an own goal', () => {
  const { sim, you, match } = kickOff();
  placeCar(you.car, { x: -50, z: 0, heading: -Math.PI / 2 });
  shoot(match, -58, 0);
  push(sim);
  assert.deepEqual(match.score, [0, 1]);
  assert.ok(match.own && you.goals === 0);
});

test('a shot moves the ball, and goes past your team mate', () => {
  const { sim, you, match } = kickOff(), mate = sim.racers.find((r) => r !== you && r.team === you.team);
  placeCar(you.car, { x: -10, z: 0, heading: Math.PI / 2 });
  placeCar(mate.car, { x: 0, z: 0, heading: 0 });
  shoot(match, 12, 0);
  run(sim, { ...idle, fire: true }, 0.6);
  assert.ok(match.ball.linvel().x > 2);
  assert.ok(Math.hypot(mate.car.vx, mate.car.vz) < 0.5);
});

test('time ends a match that has a winner, and after a draw the next goal does', () => {
  for (const early of [true, false]) {
    const { sim, you, match } = kickOff();
    if (early) { shoot(match, 70, 30); run(sim, idle, 1 + MATCH.cheer + MATCH.ready); }
    run(sim, idle, MATCH.lasts);
    assert.equal(match.over, early);
    if (!early) {
      assert.ok(match.extra);
      shoot(match, -70, -30);
      run(sim, idle, 1 + MATCH.cheer);
      assert.ok(match.over);
    }
    assert.equal(sim.order()[0].team, early ? you.team : 1);
  }
});

for (const [skill, seed] of [[0.3, 5], [0.9, 11]]) {
  test(`computer drivers of skill ${skill} play a whole match, with goals and nobody stuck`, () => {
    const random = luck(seed), sim = createSim(RAPIER, 'pitch', random), { match } = sim;
    const you = createKicker({ pitch: sim.arena, ball: match.ball, side: 1, random }), still = sim.racers.map(() => 0);
    sim.setSkill(skill);
    you.setSkill(skill);
    let steps = 0, longest = 0;
    while (!match.over && steps++ < 600 / STEP) {
      sim.step(sim.clock < 0 ? idle : you.drive(sim.racers[0], sim.racers.slice(1), STEP));
      sim.news.length = 0;
      const p = match.ball.translation();
      assert.ok(Math.abs(p.x) < 86 && Math.abs(p.z) < 46 && p.y > 1, 'the ball stays in');
      sim.racers.forEach((r, i) => {
        const p = r.car.body.translation();
        assert.ok(sim.arena.solid(p.x, p.z) === false || match.stopped, `${r.name} left the pitch`);
        still[i] = match.stopped || sim.clock < 0 || Math.hypot(r.car.vx, r.car.vz) > 1.5 ? 0 : still[i] + STEP;
        longest = Math.max(longest, still[i]);
      });
    }
    assert.ok(match.over && match.score[0] + match.score[1] > 0);
    assert.ok(longest < 25, `someone stood still for ${longest.toFixed(0)} s`);
  });
}
