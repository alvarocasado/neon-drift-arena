import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, PAINTS, PRIZES, TRAILS, BONUS, ahead, createRewards, goalOf, starsFor } from '../src/rewards.js';
import { MAPS } from '../src/maps.js';
import { CARS } from '../src/vehicles.js';

const device = (start = {}) => {
  const all = { ...start };
  globalThis.window = { localStorage: { getItem: (key) => all[key] ?? null, setItem: (key, value) => { all[key] = String(value); } } };
  return all;
};

test('better places give more stars, and the last gives none', () => {
  assert.deepEqual([0, 1, 2, 3].map((place) => starsFor(place)), [3, 2, 1, 0]);
  assert.deepEqual([0, 1].map((place) => starsFor(place, true)), [3, 1]);
});

test('the first win unlocks something, and prizes never share a number of stars', () => {
  assert.equal(PRIZES[0].stars, starsFor(0));
  assert.equal(new Set(PRIZES.map(({ stars }) => stars)).size, PAINTS.length + TRAILS.length - 2);
  assert.equal(new Set(COLORS.map(({ color }) => color)).size, COLORS.length, 'every colour is different');
});

test('stars add up, unlock, and are still there next time', () => {
  const all = device();
  let mine = createRewards();
  assert.equal(mine.pick('paint', 1), false, 'still locked');
  assert.equal(mine.color(2), 2);
  assert.deepEqual(mine.earn(3).fresh.map(({ id }) => id), ['lime']);
  assert.ok(mine.pick('paint', 1));
  assert.equal(COLORS[mine.color(2)].color, PAINTS[1].color);
  mine = createRewards();
  assert.deepEqual([mine.stars, mine.on.paint, mine.on.trail], [3, 1, 0]);
  assert.equal(mine.earn(0).fresh.length, 0);
  assert.deepEqual(mine.earn(12).fresh.map(({ id }) => id), ['aqua', 'blue', 'candy'], 'several at once');
  assert.equal(all['neon-drift-stars'], '15');
});

test('going through them skips what is locked', () => {
  device({ 'neon-drift-stars': '6' });
  const mine = createRewards(), seen = [];
  for (let i = 0; i < 3; i++) { mine.cycle('paint'); seen.push(mine.on.paint); }
  assert.deepEqual(seen, [1, 0, 1]);
});

test('every day another map has the star, and all of them get their turn', () => {
  const maps = Array.from({ length: 400 }, (_, i) => goalOf(new Date(2026, 11, 29 + i, i % 24)));
  maps.slice(1).forEach(({ day, map }, i) => { assert.equal(day, maps[i].day + 1); assert.notEqual(map, maps[i].map); });
  assert.equal(new Set(maps.slice(0, MAPS.length).map(({ map }) => map)).size, MAPS.length);
  assert.deepEqual(goalOf(new Date(2026, 11, 29, 0, 0)), goalOf(new Date(2026, 11, 29, 23, 59)));
});

test('the goal of a day counts once, also after closing the game', () => {
  device();
  const evening = new Date(2026, 11, 29, 23, 58), morning = new Date(2026, 11, 30, 0, 3);
  let mine = createRewards();
  const goal = mine.goal(evening);
  assert.equal(mine.reach(goal), BONUS);
  assert.equal(mine.reach(goal), 0);
  mine = createRewards();
  assert.equal(mine.goal(evening), null);
  assert.equal(mine.reach(goal), 0);
  assert.equal(mine.reach(mine.goal(morning)), BONUS);
  assert.equal(mine.reach(null), 0);
});

test('odd things on the device do no harm', () => {
  for (const stars of ['-5', 'many', '', 'NaN']) {
    device({ 'neon-drift-stars': stars, 'neon-drift-paint': 'rainbow', 'neon-drift-trail': '__proto__', 'neon-drift-daily': stars });
    assert.ok(createRewards().goal());
    const mine = createRewards();
    assert.deepEqual([mine.stars, mine.on.paint, mine.on.trail], [0, 0, 0], stars);
  }
});

test('the way to the next prize', () => {
  assert.deepEqual([ahead(0).prize.id, ahead(0).share], ['lime', 0]);
  assert.equal(ahead(8).share, 0.5);
  assert.equal(ahead(PRIZES.at(-1).stars), null);
  assert.equal(CARS.length + PAINTS.length - 1, COLORS.length);
});
