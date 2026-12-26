import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createDriver } from '../src/driver.js';
import { createHunter } from '../src/hunter.js';
import { createKicker } from '../src/kicker.js';
import { createGuest, createHost, packInput, readInput } from '../src/net.js';

await RAPIER.init();
const idle = { steer: 0, throttle: 0, brake: 0 };
const luck = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const brain = (sim) => {
  const random = luck(9);
  if (sim.track) return createDriver({ track: sim.track, corner: 9, lane: 0, share: 1 });
  if (sim.match) return createKicker({ pitch: sim.arena, ball: sim.ball, side: 1, random });
  return createHunter({ arena: sim.arena, share: 0.9, pickups: sim.pickups, things: sim.things, random });
};

// Two devices, with messages that take 40 to 70 ms and of which one in twenty gets lost.
function together(place, seconds) {
  const humans = [true, true], rnd = luck(77);
  const game = createSim(RAPIER, place, luck(5), { humans, seat: 0 }), copy = createSim(RAPIER, place, luck(6), { humans, seat: 1, ghost: true });
  const host = createHost(game), guest = createGuest(copy), one = brain(game), two = brain(copy);
  const there = [], back = [], told = {}, seen = {}, apart = { own: [], others: [] }, later = [];
  const post = (box, t, message) => { if (rnd() > 0.05) box.push([t + 0.04 + rnd() * 0.03, JSON.stringify(message)]); };
  const collect = (box, t, act) => { for (const letter of box.filter(([at]) => at <= t)) { box.splice(box.indexOf(letter), 1); act(JSON.parse(letter[1])); } };
  const drive = (sim, driver) => (sim.clock < 0 || sim.racers[0].out || sim.racers[0].finish ? idle : driver.drive(sim.racers[0], sim.racers.slice(1), STEP));
  const far = (a, b) => { const p = a.car.body.translation(), q = b.car.body.translation(); return Math.hypot(p.x - q.x, p.z - q.z); };
  for (let f = 0; f < seconds * 60; f++) {
    const t = f / 60;
    let input = idle;
    collect(there, t, ({ n, i }) => host.hear(1, n, i));
    collect(back, t, (m) => guest.follow(m));
    for (let k = 0; k < 2; k++) {
      game.step(drive(game, one));
      host.stepped();
      copy.step(input = drive(copy, two));
      guest.stepped();
    }
    for (const e of game.news.splice(0)) { told[e.kind] = (told[e.kind] ?? 0) + 1; host.tell(e); }
    for (const e of copy.news.splice(0)) seen[e.kind] = (seen[e.kind] ?? 0) + 1;
    post(there, t, { n: guest.steps, i: packInput(input) });
    if (f % 2 === 0) post(back, t, host.pack());
    // Your own car is ahead of the game by the time a message takes.
    const p = copy.racers[0].car.body.translation();
    later.push([p.x, p.z]);
    if (t < 5 || game.bySeat.some((r) => r.out)) continue;
    const q = game.bySeat[1].car.body.translation(), [x, z] = later[f - 3];
    apart.own.push(Math.hypot(q.x - x, q.z - z));
    for (const r of game.bySeat) if (r.seat !== 1) apart.others.push(far(r, copy.bySeat[r.seat]));
  }
  for (const list of Object.values(apart)) list.sort((a, b) => a - b);
  return { game, copy, told, seen, apart };
}

for (const place of ['city', 'yard', 'pitch', 'arena']) {
  test(`a friend sees the same game: ${place}`, () => {
    const { game, copy, told, seen, apart } = together(place, 30);
    for (const [who, list] of Object.entries(apart)) {
      const usual = list[Math.floor(list.length * 0.9)];
      assert.ok(usual < 2.5, `${who}: ${usual.toFixed(1)} m apart`);
    }
    assert.equal(copy.racers[0], copy.bySeat[1]);
    assert.ok(Math.abs(game.clock - copy.clock) < 0.3);
    for (const kind of Object.keys(told)) assert.ok(Math.abs(told[kind] - (seen[kind] ?? 0)) <= 2, `${kind}: ${told[kind]} there, ${seen[kind]} here`);
    assert.equal(game.racers.length, place === 'arena' ? 2 : 4);
  });
}

test('a friend who leaves is replaced by a computer driver', () => {
  const sim = createSim(RAPIER, 'city', luck(3), { humans: [true, true], seat: 0 }), friend = sim.bySeat[1];
  const run = (seconds) => { for (let t = 0; t < seconds; t += STEP) sim.step(idle); };
  run(5);
  assert.ok(friend.car.speed < 1);
  friend.human = false;
  run(4);
  assert.ok(friend.car.speed > 10);
});

test('nonsense from another device is harmless', () => {
  for (const bad of [null, 'x', [], [NaN, 5, -3, 'a'], [{}, [], 9]]) {
    const { steer, throttle, brake } = readInput(bad);
    for (const n of [steer, throttle, brake]) assert.ok(Number.isFinite(n) && Math.abs(n) <= 1);
  }
});
