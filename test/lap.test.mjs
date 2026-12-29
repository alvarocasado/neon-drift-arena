import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, LAPS, STEP } from '../src/sim.js';
import { createDriver } from '../src/driver.js';
import { readLap, trialOf } from '../src/lap.js';
import { MAPS } from '../src/maps.js';
import { ROAD, trackOf } from '../src/track.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };

// Drives a whole game, and gives the laps that became the ghost. watch is called after every step.
function drive(sim, corner, watch = () => {}) {
  const me = createDriver({ track: sim.track, corner, lane: 0 }), you = sim.racers[0], saved = [];
  you.vehicle = 'buggy';
  sim.reset();
  while (!you.finish && sim.clock < 260) {
    sim.step(sim.clock < 0 ? idle : me.drive(you, sim.racers.slice(1), STEP));
    for (const event of sim.news.splice(0)) if (event.kind === 'lap' && event.saved) saved.push(JSON.parse(JSON.stringify(event.saved)));
    watch(sim);
  }
  assert.ok(you.finish);
  return saved;
}

for (const map of MAPS) {
  test(`${map.name}: the ghost drives your best lap again`, () => {
    const sim = createSim(RAPIER, trialOf(map.id)), { track } = sim;
    let on = [];
    const laps = [];
    const saved = drive(sim, 9, () => {
      const you = sim.racers[0];
      if (sim.times.length > laps.length) { laps.push(on); on = []; }
      if (you.laps >= 0 && !you.finish) on.push({ ...sim.pose(), far: you.total - you.laps * track.length, t: sim.clock - you.lapStart });
      assert.ok(Math.abs(you.at.side) < ROAD + 0.3);
    });
    assert.equal(sim.racers.length, 1);
    assert.equal(sim.times.length, LAPS);
    assert.ok(Math.max(...sim.times) - Math.min(...sim.times) < 3, `every lap starts at speed: ${sim.times}`);
    const best = Math.min(...sim.times), lap = readLap(track, saved.at(-1));
    assert.equal(lap.time, best);
    assert.equal(sim.record.time, best);
    assert.ok(JSON.stringify(saved.at(-1)).length < 20000, 'small enough to keep');
    for (const real of laps[sim.times.indexOf(best)]) {
      const p = lap.pose(real.t);
      assert.ok(Math.hypot(p.x - real.x, p.z - real.z) < 0.6, `${Math.hypot(p.x - real.x, p.z - real.z)} m off after ${real.t} s`);
      assert.ok(Math.abs(p.y - real.y) < 0.3 && Math.abs(p.climb - real.climb) < 0.12);
      assert.ok(Math.abs(lap.timeAt(real.far) - real.t) < 0.12);
    }
  });
}

test('the gap to the ghost, and beating it', () => {
  const sim = createSim(RAPIER, trialOf('sprint'));
  assert.equal(sim.ghostPose(), null, 'no ghost before the first lap');
  sim.setRecord(drive(sim, 6).at(-1));
  const slow = sim.record.time, gaps = [];
  const saved = drive(sim, 12, () => { if (sim.racers[0].laps === 0) gaps.push(sim.behind()); });
  assert.equal(sim.toBeat, slow);
  assert.ok(Math.abs(gaps[0]) < 0.1, 'level at the line');
  assert.ok(Math.abs(gaps.at(-1) - (sim.times[0] - slow)) < 0.1 && gaps.at(-1) < -1, 'the gap at the line is the difference between the laps');
  assert.ok(saved.length && sim.record.time < slow);
  const quick = sim.record;
  assert.equal(drive(sim, 5).length, 0);
  assert.equal(sim.record, quick, 'a slower lap changes nothing');
});

test('ghost mode leaves the drivers of a race alone, and has only nitro', () => {
  const sim = createSim(RAPIER, trialOf('city')), kinds = new Set();
  sim.setRaces([8, 8]);
  drive(sim, 12, () => { for (const { kind } of sim.pickups) if (kind) kinds.add(kind); });
  assert.deepEqual(sim.races, [8, 8]);
  assert.deepEqual([...kinds], ['nitro']);
});

test('a race also makes a ghost, but not from its standing start', () => {
  const sim = createSim(RAPIER, 'sprint'), saved = drive(sim, 9);
  assert.ok(saved.length);
  assert.equal(sim.ghostPose(), null);
  assert.equal(sim.record.time, Math.min(...sim.times.slice(1)));
});

test('a broken lap, or one from another map, is no ghost', () => {
  const sim = createSim(RAPIER, trialOf('sprint')), good = drive(sim, 9).at(-1), track = trackOf('sprint');
  assert.ok(readLap(track, good));
  for (const bad of [null, undefined, 'x', 7, [], {}, { ...good, time: NaN }, { ...good, time: good.time + 1 }, { ...good, car: 'constructor' }, { ...good, path: good.path.slice(3) },
    { ...good, path: good.path.map(() => null) }, { ...good, path: good.path.map(() => 1e9) }, { ...good, path: good.path.map(() => 0) }]) assert.equal(readLap(track, bad), null);
  assert.equal(readLap(trackOf('city'), good), null);
});
