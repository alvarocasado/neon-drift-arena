import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { placeCar } from '../src/car.js';
import { FIGHT } from '../src/fight.js';
import { MATCH, pitchOf } from '../src/football.js';
import { ARENAS } from '../src/arenas.js';
import { arenaOf } from '../src/arena.js';
import { LASTS, REPLAY, createReplay, standpoint } from '../src/replay.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 }, stand = { drive: () => idle, reset() {}, setSkill() {} };

function begin(place) {
  const sim = createSim(RAPIER, place, () => 0.5), replay = createReplay(sim), heard = [];
  const run = (seconds, until = () => false) => {
    for (let t = 0; t < seconds && !until(); t += STEP) {
      sim.step(idle);
      replay.stepped(sim.racers.map((r) => sim.pose(r)));
      for (const event of sim.news.splice(0)) { heard.push(event); replay.hear(event); }
    }
  };
  run(3.01);
  for (const r of sim.racers) if (r.driver) r.driver = stand;
  return { sim, replay, run, heard };
}
function watch(replay) {
  const seen = [];
  replay.start();
  for (let shown; (shown = replay.move(1 / 60));) seen.push({ ...shown, ball: shown.film.match && { ...shown.film.match.ball.translation() }, gone: shown.film.match?.cheer > 0, out: shown.film.racers.map((r) => r.out > 0) });
  return seen;
}

test('a goal is shown again up to the moment it goes in, without touching the game', () => {
  const { sim, replay, run } = begin('pitch'), { ball } = sim;
  ball.setTranslation({ x: 40, y: 2, z: 0 }, true);
  ball.setLinvel({ x: 30, y: 0, z: 0 }, true);
  run(5, () => sim.match.cheer > 0);
  run(REPLAY.wait);
  assert.ok(replay.ready && replay.waited > REPLAY.wait - 0.05);
  const before = JSON.stringify([ball.translation(), sim.racers.map((r) => sim.pose(r)), sim.match.cheer]);
  const seen = watch(replay);
  assert.equal(JSON.stringify([ball.translation(), sim.racers.map((r) => sim.pose(r)), sim.match.cheer]), before);
  assert.ok(Math.abs(seen.length / 60 - LASTS) < 0.4, `${seen.length / 60} s`);
  const flying = seen.filter((s) => !s.gone);
  assert.ok(flying[0].ball.x < 60 && flying.at(-1).ball.x > 77 && seen.at(-1).gone);
  flying.slice(1).forEach((s, i) => assert.ok(s.ball.x >= flying[i].ball.x && s.ball.x - flying[i].ball.x < 0.6, 'the ball moves smoothly'));
  assert.equal(seen.flatMap((s) => s.events).filter((e) => e.kind === 'goal').length, 1);
  assert.ok(!replay.on && !replay.ready, 'it is shown once');
});

test('there is time for the replay before the next kick-off, and skipping it goes on at once', () => {
  assert.ok(MATCH.cheer > REPLAY.wait + LASTS);
  const { sim, run, heard } = begin('pitch');
  sim.ball.setTranslation({ x: 70, y: 2, z: 0 }, true);
  sim.ball.setLinvel({ x: 30, y: 0, z: 0 }, true);
  run(5, () => sim.match.cheer > 0);
  sim.match.goOn();
  run(0.05);
  assert.ok(heard.some((e) => e.kind === 'kickoff') && !(sim.match.cheer > 0));
});

test('of a fight the last knockout is kept, however long ago it was', () => {
  const { sim, replay, run } = begin('yard'), [you, a, b] = sim.racers;
  placeCar(you.car, { x: 0, z: 0, heading: 0 });
  for (const r of [a, b]) { sim.fight.harm(r, you, FIGHT.health); run(1); }
  run(6);
  assert.equal(replay.event.racer, b);
  const seen = watch(replay), n = sim.racers.indexOf(b);
  assert.ok(!seen[0].out[n] && seen.at(-1).out[n]);
  assert.ok(!b.out, 'and it has long been back in the game');
});

test('nothing to show without a knockout, or in another kind of game', () => {
  for (const place of ['yard', 'arena']) { const { replay, run } = begin(place); run(3); assert.ok(!replay.ready); }
});

test('the camera of a replay stands in the open, wherever it happens', () => {
  for (const arena of [...ARENAS.map(({ id }) => arenaOf(id)), pitchOf()]) {
    let blind = 0, all = 0;
    for (let x = -arena.wide; x < arena.wide; x += 9) for (let z = -arena.long; z < arena.long; z += 9) {
      if (arena.solid(x, z, 2)) continue;
      const at = standpoint(arena, [{ x, z }], [], 13);
      all++;
      if (!arena.sees(at, { x, z })) blind++;
      assert.ok(!arena.solid(at.x, at.z, 0.5), `${arena.name} ${x} ${z}`);
    }
    assert.ok(blind === 0, `${arena.name}: ${blind} of ${all} places can't be seen`);
  }
});
