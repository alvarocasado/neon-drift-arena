import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from '../src/sim.js';
import { createDriver } from '../src/driver.js';
import { createHunter } from '../src/hunter.js';
import { createKicker } from '../src/kicker.js';
import { createGuest, createHost, packInput, readGame, readInput, readRound } from '../src/net.js';
import { isLook } from '../src/rewards.js';
import { readScreen } from '../src/screen.js';
import { MAPS } from '../src/maps.js';
import { ARENAS } from '../src/arenas.js';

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

// Every number that is told is the same after the check, give or take the rounding of a rotation.
const close = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => close(v, b[i]))
  : a && typeof a === 'object' ? Object.keys(a).every((key) => close(a[key], b[key])) : a === b || Math.abs(a - b) < 0.002);

test('the check of what a friend is told leaves a real game as it is', () => {
  for (const place of ['arena', 'pitch', ...MAPS.map(({ id }) => id), ...ARENAS.map(({ id }) => id)]) {
    const game = createSim(RAPIER, place, luck(5), { humans: [true, true], seat: 0 }), host = createHost(game), one = brain(game);
    for (let f = 0; f < 20 * 120; f++) {
      game.step(game.clock < 0 || game.racers[0].out ? idle : one.drive(game.racers[0], game.racers.slice(1), STEP));
      host.stepped();
      for (const e of game.news.splice(0)) host.tell(e);
      if (f % 40) continue;
      const told = JSON.parse(JSON.stringify(host.pack())), read = readGame(told, game);
      for (const key of Object.keys(told)) assert.ok(close(told[key], read[key]), `${place}, ${key}: ${JSON.stringify(told[key])} became ${JSON.stringify(read[key])}`);
    }
  }
});

test('a friend survives whatever the other device says', () => {
  const random = luck(41), pick = (list) => list[Math.floor(random() * list.length)];
  const junk = () => pick([null, undefined, NaN, Infinity, -1, 0.5, 99, 1e308, -1e308, 'x', '__proto__', 'length', true, {}, [], [[]], [null], Array(3).fill('y')]);
  // Swap a few parts of a real message for junk, at any depth.
  const spoil = (value, chance) => (random() < chance ? junk() : Array.isArray(value) ? value.map((v) => spoil(v, chance))
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, v]) => [key, spoil(v, chance)])) : value);
  for (const place of ['city', 'yard', 'pitch', 'arena']) {
    const humans = [true, true], game = createSim(RAPIER, place, luck(5), { humans, seat: 0 }), copy = createSim(RAPIER, place, luck(6), { humans, seat: 1, ghost: true });
    const host = createHost(game), guest = createGuest(copy);
    for (const bad of [junk(), {}, { s: 1 }, { s: 1, r: [] }, { s: 1, r: [1, 2, 3, 4] }]) assert.deepEqual(guest.follow(bad), []);
    for (let i = 1; i < 1500; i++) {
      game.step(idle);
      host.stepped();
      const m = spoil(host.pack(), pick([0.002, 0.02, 0.3]));
      if (m && typeof m === 'object') m.s = i;
      guest.follow(m);
      copy.step(idle);
      guest.stepped();
      for (const { kind, racer, team } of copy.news.splice(0)) assert.ok(kind === 'goal' ? team === 0 || team === 1 : racer || ['spark', 'burst', 'kick', 'kickoff'].includes(kind));
      for (const s of [...copy.shots, ...copy.missiles]) assert.ok(s.by);
      for (const r of copy.racers) for (const n of Object.values(copy.pose(r))) assert.ok(Number.isFinite(n));
    }
  }
});

test('a game only starts with seats and cars that exist', () => {
  const cars = [[0, 0, 0], [1, 8, 5], [2, 2, 0], [3, 3, 0]], good = { round: 5, seat: 1, humans: [true, true, false, false], cars };
  assert.deepEqual(readRound(good, isLook), { seat: 1, humans: good.humans, cars });
  for (const bad of [{ round: {} }, { round: null }, { seat: 4 }, { seat: 0 }, { seat: 1.5 }, { seat: '1' }, { humans: 'xx' }, { humans: Array(9).fill(true) }, { cars: [] }, { cars: [[], [], [], []] }, { cars: [...cars.slice(1), [4, 0, 0]] }, { cars: [...cars.slice(1), [0, 9, 0]] }, { cars: [...cars.slice(1), [0, 0, 6]] }, { cars: [...cars.slice(1), [0, 0]] }, { cars: null }]) {
    assert.equal(readRound({ ...good, ...bad }, isLook), null, JSON.stringify(bad));
  }
});

test('a phone only shows what a game would ask it to', () => {
  const real = { driving: false, icon: 'pause', title: '', who: 'P1', color: '#28f0e0', buttons: [['resume', '', 'play'], ['choose', 'City Loop', 'check']] };
  assert.deepEqual(readScreen(real), real);
  for (const bad of [null, 5, 'x']) assert.equal(readScreen(bad), null);
  for (const bad of [{}, [], { buttons: 'x' }, { buttons: [null, 5, [], [{}]] }]) assert.deepEqual(readScreen(bad).buttons, []);
  const flood = readScreen({ title: 'x'.repeat(9999), icon: 'constructor', color: 'url(x)', buttons: Array(500).fill(['a', 'b'.repeat(999), '<img>']) });
  assert.ok(flood.title.length <= 40 && flood.icon === '' && flood.color === '' && flood.buttons.length <= 8 && flood.buttons[0][1].length <= 40 && flood.buttons[0][2] === '');
});
