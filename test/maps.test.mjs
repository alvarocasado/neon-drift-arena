import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createDriver } from '../src/driver.js';
import { MAPS } from '../src/maps.js';
import { trace, trackOf, ROAD } from '../src/track.js';
import { placeCar } from '../src/car.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };

for (const map of MAPS) {
  test(`${map.name}: the road is sound`, () => {
    const track = trackOf(map.id), { list, count, gap, laps } = track;
    // Two parts of the road only come close where one is on the bridge and the other under it.
    list.forEach((a, i) => list.forEach((b, j) => {
      if (Math.min(Math.abs(i - j), count - Math.abs(i - j)) * gap < 60 || !(a.deck & b.deck)) return;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > ROAD * 2 + 3, `samples ${i} and ${j} touch`);
    }));
    for (const at of [0, ...map.rows, ...map.loose.map(([, share]) => share)]) assert.equal(track.spot(Math.round(at * count), 0).y, 0, `${at} is on a ramp`);
    assert.ok(laps.length === 14 && laps.every((lap, i) => !i || lap < laps[i - 1]), 'a higher level is quicker');
  });

  test(`${map.name}: everyone finishes a race without leaving the road`, () => {
    const sim = createSim(RAPIER, map.id), me = createDriver({ track: sim.track, corner: 11, lane: 0 });
    let out = 0;
    while (sim.clock < 260 && !sim.racers.every((r) => r.finish)) {
      sim.step(sim.clock < 0 ? idle : me.drive(sim.racers[0], sim.racers.slice(1), STEP));
      for (const r of sim.racers) out = Math.max(out, Math.abs(r.at.side));
    }
    assert.ok(sim.racers.every((r) => r.finish), 'everyone finishes');
    assert.ok(out < ROAD + 0.3, `someone was ${out.toFixed(1)} m from the middle`);
  });
}

test('a car on the bridge and one under it pass each other', () => {
  const sim = createSim(RAPIER, 'bridge'), { track, racers: [you, them] } = sim, { list } = track;
  while (sim.clock < 0) sim.step(idle);
  let low, high, near = Infinity;
  list.forEach((a, i) => list.forEach((b, j) => {
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (a.deck === 2 && b.deck === 1 && d < near) { near = d; low = i; high = j; }
  }));
  assert.ok(track.apart({ index: low }, { index: high }) && list[high].y > 6 && list[low].y === 0);
  const put = (r, i) => {
    const p = list[(i + list.length) % list.length];
    placeCar(r.car, { x: p.x, z: p.z, heading: Math.atan2(p.tx, p.tz) });
    r.car.body.setLinvel({ x: p.tx * 25, y: 0, z: p.tz * 25 }, true);
    r.at = trace(track, r.car);
  };
  sim.racers.slice(2).forEach((r, i) => put(r, 10 + i * 5));
  put(you, low - 6);
  put(them, high - 7);
  let close = Infinity, bump = 0;
  for (let t = 0; t < 1.4; t += STEP) {
    sim.step(idle);
    bump = Math.max(bump, sim.bump);
    const a = sim.pose(you), b = sim.pose(them);
    close = Math.min(close, Math.hypot(a.x - b.x, a.z - b.z));
  }
  assert.ok(close < 2, `they came within ${close.toFixed(1)} m`);
  assert.ok(bump < 1, `bump ${bump}`);
});
