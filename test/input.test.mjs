import test from 'node:test';
import assert from 'node:assert/strict';
import { under } from '../src/input.js';

// The diamond of the right thumb, as on an iPhone on its side
const r = 38, side = 58;
const spots = { brake: { x: -side, y: 0, r }, boost: { x: 0, y: side, r }, fire: { x: side, y: 0, r }, use: { x: 0, y: -side, r } };

test('a thumb on a button presses only that one', () => {
  for (const [name, { x, y }] of Object.entries(spots)) {
    for (const [dx, dy] of [[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]]) assert.deepEqual(under(spots, x + dx, y + dy), [name]);
  }
});

test('a thumb between boost and fire presses both, and between other buttons never two', () => {
  assert.deepEqual(under(spots, side / 2, side / 2), ['boost', 'fire']);
  for (const [x, y] of [[-1, 1], [-1, -1], [1, -1]]) assert.equal(under(spots, (x * side) / 2, (y * side) / 2).length, 1);
});

test('a thumb in the middle of the diamond or far away presses nothing', () => {
  assert.deepEqual(under(spots, 0, 0), []);
  assert.deepEqual(under(spots, 300, 0), []);
});
