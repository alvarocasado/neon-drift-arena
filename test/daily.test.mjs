import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { bends } from '../src/curve.js';
import { LIMITS, dailyMap, dayIn, dayOf, idOf, isNear, ofDay, slotOf, stamp } from '../src/daily.js';
import { createDriver, lapsOf } from '../src/driver.js';
import { MAPS } from '../src/maps.js';
import { createSim, STEP } from '../src/sim.js';
import { ROAD, trackOf } from '../src/track.js';

await RAPIER.init();
const TODAY = dayOf(new Date(2026, 11, 29)), idle = { steer: 0, throttle: 0, brake: 0 };

function check(day) {
  const { list, count, gap, length, points, rows, loose, shore, look } = trackOf(idOf(day)), say = (what) => `day ${day}: ${what}`;
  assert.ok(length >= LIMITS.short && length <= LIMITS.long, say(`${length} m long`));
  assert.ok(points.flat().every(Number.isInteger), say('whole metres'));
  const bend = bends((i) => list[i], count);
  assert.ok(Math.max(...bend) <= 1 / LIMITS.tight, say('too tight'));
  for (let i = -13; i < 7; i++) assert.ok(bend[(i + count) % count] < 1 / 60, say('the start bends'));
  for (let i = 0; i < count; i++) for (let j = i + 21; j < count && i + count - j > 20; j++) {
    const far = (list[i].x - list[j].x) ** 2 + (list[i].z - list[j].z) ** 2;
    if (far < (ROAD * 2 + 3) ** 2) assert.fail(say(`samples ${i} and ${j} touch`));
  }
  assert.ok(list.every(({ x, z }) => Math.abs(x) < 160 && Math.abs(z) < 160 && !(x > shore - ROAD - 8)), say('off the land'));
  assert.ok((look === 'beach') === shore > 0, say('shore'));
  assert.ok(loose.every(([, at]) => rows.every((row) => Math.abs(row - at) > 0.03)), say('loose things on the power-ups'));
  return points.join();
}

test('two years of roads are sound, and no two are the same', () => {
  const roads = Array.from({ length: 730 }, (_, i) => check(TODAY + i));
  assert.equal(new Set(roads).size, roads.length);
});

test('a device with a wrong clock still gets a road', () => { for (const day of [0, 1, 2, 40000, 999999]) check(day); });

test('a day always has the same road, and the settings take turns', () => {
  assert.deepEqual(dailyMap(TODAY), dailyMap(TODAY));
  // If these points change, friends with different copies of the game get different roads: raise VERSION in party.js.
  assert.equal(dailyMap(TODAY).points.join(' '), '-88,79 -120,47 -136,27 -133,0 -128,-41 -133,-89 -128,-121 -100,-124 -61,-112 -36,-90 -30,-58 -25,-21 8,-8 56,-24 108,-43 134,-38 136,-7 117,37 93,67 62,71 31,74 11,96 -15,124 -49,113');
  assert.equal(new Set([0, 1, 2].map((i) => dailyMap(TODAY + i).look)).size, 3);
  assert.notEqual(dailyMap(TODAY + 2).look, dailyMap(TODAY + 3).look);
});

test('a day changes at midnight where you are, and only a proper id holds one', () => {
  assert.equal(dayOf(new Date(2026, 11, 29, 23, 59)), TODAY);
  assert.equal(dayOf(new Date(2026, 11, 30, 0, 0)), TODAY + 1);
  assert.equal(dayIn(idOf(TODAY)), TODAY);
  assert.equal(dayIn('day-0'), 0);
  for (const odd of ['city', 'day-', 'day--1', 'day-1.5', 'day-1e9', 'day-007', 'day-20816x', 'day-9999999', '', null, undefined, 5, {}, ['day-5', 1]]) assert.equal(dayIn(odd), null, String(odd));
});

test('best times and ghosts only count on their own day', () => {
  const lap = { time: 40, car: 'speedster' }, today = idOf(TODAY), kept = JSON.parse(JSON.stringify(stamp(today, lap)));
  assert.deepEqual([slotOf(today), slotOf(idOf(TODAY + 1)), slotOf('city')], ['daily', 'daily', 'city']);
  assert.equal(ofDay(today, kept).time, 40);
  assert.equal(ofDay(idOf(TODAY + 1), kept), null);
  for (const odd of [null, undefined, lap, 5, 'x']) assert.equal(ofDay(today, odd), null);
  assert.equal(stamp('city', lap), lap);
  assert.equal(ofDay('city', lap), lap);
});

test('a friend can only send a road of about today', () => {
  const now = new Date(2026, 11, 29, 12);
  for (const by of [-2, -1, 0, 1, 2]) assert.ok(isNear(idOf(TODAY + by), now), by);
  for (const odd of [idOf(TODAY + 3), idOf(TODAY - 3), 'day-1e9', 'day--1', `day-${TODAY}x`, `trial-day-${TODAY}`, 'city', TODAY, null, [idOf(TODAY)]]) assert.equal(isNear(odd, now), false, String(odd));
});

// Measured with tools/measure-laps.mjs
const MEASURED = {
  'day-20816': [51.7, 47.6, 44.8, 42.9, 41.4, 40.3, 39.4, 38.6, 38, 37.5, 37, 36.6, 36.2, 35.9],
  'day-20817': [50.3, 46.1, 43.4, 41.4, 39.9, 38.7, 37.7, 36.9, 36.2, 35.6, 35.1, 34.6, 34.3, 34],
  'day-20818': [54.4, 50.1, 47.1, 44.9, 43.2, 41.9, 40.8, 39.9, 39.1, 38.4, 37.9, 37.5, 37.2, 37.1],
  'day-20832': [49.9, 45.7, 42.6, 40.4, 38.7, 37.3, 36.2, 35.3, 34.5, 33.9, 33.4, 33, 32.8, 32.6],
  'day-20841': [51.4, 47.2, 44.4, 42.4, 40.8, 39.6, 38.6, 37.8, 37.1, 36.5, 36, 35.5, 35.1, 34.8],
  'day-20856': [49.8, 45, 41.8, 39.6, 37.9, 36.6, 35.5, 34.6, 33.9, 33.3, 32.8, 32.4, 32.1, 31.8],
};
test('the lap times worked out for a road are close to the measured ones', () => {
  for (const [id, laps] of [...MAPS.map((map) => [map.id, map.laps]), ...Object.entries(MEASURED)]) {
    const got = lapsOf(trackOf(id));
    assert.equal(got.length, laps.length);
    got.forEach((lap, i) => {
      assert.ok(Math.abs(lap / laps[i] - 1) < 0.05, `${id} at level ${i + 3}: ${lap.toFixed(1)} s, measured ${laps[i]}`);
      assert.ok(!i || lap < got[i - 1], 'a higher level is quicker');
    });
  }
});

for (let i = 0; i < 12; i++) {
  test(`${i} days on: everyone finishes a race without leaving the road`, () => {
    const sim = createSim(RAPIER, idOf(TODAY + i)), me = createDriver({ track: sim.track, corner: 11, lane: 0 });
    let out = 0;
    while (sim.clock < 260 && !sim.racers.every((r) => r.finish)) {
      sim.step(sim.clock < 0 ? idle : me.drive(sim.racers[0], sim.racers.slice(1), STEP));
      for (const r of sim.racers) out = Math.max(out, Math.abs(r.at.side));
    }
    assert.ok(sim.racers.every((r) => r.finish), 'everyone finishes');
    assert.ok(out < ROAD + 0.3, `someone was ${out.toFixed(1)} m from the middle`);
  });
}
