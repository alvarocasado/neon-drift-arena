import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { BOOST, DRIFT, driftLevel } from '../src/weapons.js';
import { createGuest, createHost, readGame } from '../src/net.js';

await RAPIER.init();
const go = { steer: 0, throttle: 1, brake: 0 };

// Speed up in free drive, drift for this long, and straighten up. during is called on every step of the drift.
function drift(seconds, during = () => {}, room = 0) {
  const sim = createSim(RAPIER, 'arena'), [you] = sim.racers, { gear, car } = you, paid = [];
  const step = (input) => { sim.step(input); paid.push(...sim.news.splice(0).filter((e) => e.kind === 'drift')); };
  for (let t = 0; t < 1.6; t += STEP) step(go);
  gear.boost = 0;
  let most = 0;
  for (let t = 0; most < seconds && t < 6; t += STEP) {
    step(t < 0.3 ? { steer: 1, throttle: 0, brake: 1 } : { ...go, steer: 1 });
    most = Math.max(most, gear.drift);
    during(you);
  }
  const before = gear.boost = Math.min(gear.boost, room);
  for (let t = 0; t < 1 && (car.drift || gear.drift); t += STEP) step(go);
  return { you, paid, most, got: gear.boost - before };
}

test('a longer drift earns more boost', () => {
  const [short, one, two, three] = [0.3, 0.8, 1.5, 2.5].map((s) => drift(s));
  assert.equal(short.paid.length, 0);
  [one, two, three].forEach((d, i) => {
    assert.ok(d.most >= DRIFT[i].held, `held ${d.most}`);
    assert.deepEqual(d.paid.map((e) => e.size), [i + 1]);
    assert.ok(d.got >= DRIFT[i].earns, `got ${d.got}`);
    assert.equal(d.you.gear.drift, 0);
  });
});

test('a drift can fill the meter past full, up to a limit', () => {
  const { you, paid } = drift(1.5, ({ gear }) => { gear.boost = 0.95; }, 0.95);
  assert.equal(paid.length, 1);
  assert.ok(you.gear.boost > 1.2 && you.gear.boost <= BOOST.most, `${you.gear.boost}`);
  const { you: full } = drift(1.5, ({ gear }) => { gear.boost = 1.45; }, 1.45);
  assert.equal(full.gear.boost, BOOST.most);
});

test('a crash loses what the drift had earned', () => {
  let hit = false;
  const { paid } = drift(1.5, (you) => {
    if (hit || you.gear.drift < 1.5) return;
    hit = true;
    you.bump = 5;
  });
  assert.ok(hit);
  assert.equal(paid.length, 0);
});

test('the computer drivers get no reward', () => {
  const { paid, most } = drift(1.5, (you) => { you.human = false; });
  assert.equal(paid.length, 0);
  assert.ok(most < 0.1);
});

test('the steps of the reward go up', () => {
  assert.deepEqual([0, ...DRIFT.map((d) => d.held)].map(driftLevel), [0, 1, 2, 3]);
});

test("a friend's device sees the reward, and never a size that makes no sense", () => {
  const party = { humans: [true, true], seat: 0 };
  const game = createSim(RAPIER, 'city', Math.random, party), copy = createSim(RAPIER, 'city', Math.random, { ...party, seat: 1, ghost: true });
  const host = createHost(game), you = game.bySeat[1];
  you.gear.drift = 1.2;
  for (const size of [2, 1e6, NaN]) host.tell({ kind: 'drift', x: 0, y: 0, z: 0, racer: you, size });
  const m = readGame(JSON.parse(JSON.stringify(host.pack())), copy);
  assert.deepEqual(m.e.map((e) => e[8]), [2, 3, 1]);
  createGuest(copy).follow(host.pack());
  assert.equal(copy.racers[0].gear.drift, 1.2);
});
