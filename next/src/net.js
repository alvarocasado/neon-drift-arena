// What travels between devices when friends play along: how the game is packed, and how a friend's device follows it.
// One device runs the game. The others drive a copy, send their controls, and are nudged to where the game says things are.
import { ITEMS } from './powerups.js';
import { STEP } from './sim.js';
import { DRIFT } from './weapons.js';
import { moveCar, readHeading } from './car.js';
import { clamp, turnTo } from './math.js';

const KINDS = Object.keys(ITEMS);
const GEAR = ['boost', 'safe', 'nitro', 'jam', 'slide', 'held', 'drift'], SCORE = ['health', 'out', 'score', 'falls', 'dealt', 'goals', 'total', 'lapStart', 'bestLap', 'finish', 'laps'];
const FAR = 7;          // metres off at which a car jumps to its place instead of gliding there
const MOVED = 6;        // crates in each message
const PAST = 240;       // steps a friend's device remembers of its own car
const LONGEST = 0.25;   // seconds that others are drawn ahead of what was last heard
const cut = (n) => Math.round(n * 1000) / 1000;
const flag = (b) => (b ? 1 : 0);

export const packInput = ({ steer, throttle, brake, boost, fire, use }) => [cut(steer), cut(throttle), cut(brake), flag(boost), flag(fire), flag(use)];
export function readInput(list) {
  const [steer, throttle, brake, boost, fire, use] = Array.isArray(list) ? list.map((n) => (Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : 0)) : [];
  return { steer: steer ?? 0, throttle: Math.max(0, throttle ?? 0), brake: Math.max(0, brake ?? 0), boost: boost === 1, fire: fire === 1, use: use === 1 };
}

// Anyone can send someone a link to join, so a friend's device checks all it is told before using it. Numbers are kept
// within bounds, because the physics breaks on others, and what doesn't have the right shape is left out.
const NEEDS_RACER = ['hit', 'block', 'shot', 'ram', 'out', 'back', 'use', 'jam', 'pick', 'slip', 'drift'], OTHERS = ['spark', 'burst', 'kick', 'goal', 'kickoff'];
const num = (n, most = 1e9) => (Number.isFinite(n) ? clamp(n, -most, most) : 0);
const nums = (list, length, most) => Array.from({ length }, (_, i) => num(list[i], most));
const rows = (list, most) => (Array.isArray(list) ? list.slice(0, most).filter(Array.isArray) : []);
const place = (x, z) => [num(x, 1000), num(z, 1000)];
function upright(list) { // a rotation has length 1
  const q = nums(list, 4, 1), size = Math.hypot(...q);
  return size > 0.5 ? q.map((n) => n / size) : [0, 0, 0, 1];
}

// How a game starts: who drives which seat, which of them is this device, and in what cars.
export function readRound({ round, seat, humans, cars }, isLook) {
  if (!Number.isInteger(round) || !Array.isArray(humans) || humans.length > 4 || !Number.isInteger(seat) || seat < 1 || seat >= humans.length) return null;
  if (!Array.isArray(cars) || cars.length !== 4 || !cars.every(isLook)) return null;
  return { seat, humans: humans.map(Boolean), cars };
}

// One picture of the game, made safe for this copy of it. Null when it can't be one.
export function readGame(m, sim) {
  const count = sim.bySeat.length, seated = (n) => Number.isInteger(n) && n >= 0 && n < count;
  if (!m || !Number.isFinite(m.s) || !Array.isArray(m.r) || m.r.length !== count || !m.r.every((r) => Array.isArray(r) && r.slice(0, 5).filter(Array.isArray).length === 5)) return null;
  if (sim.match && !(Array.isArray(m.g) && Array.isArray(m.g[0]) && Array.isArray(m.l))) return null;
  return {
    s: num(m.s), c: num(m.c, 1e5),
    r: m.r.map(([spot, input, gear, extra, score, ack]) => [[...place(spot[0], spot[1]), ...nums(spot.slice(2), 4, 1000)], input, nums(gear, GEAR.length, 1000),
      nums(extra, 2), nums(score, SCORE.length), Array.isArray(ack) ? nums(ack, 2) : 0]),
    p: Array.isArray(m.p) ? m.p.slice(0, sim.pickups.length).map((kind) => (Number.isInteger(kind) && kind < KINDS.length ? kind : -1)) : [],
    b: rows(m.b, 100).filter((s) => seated(s[4])).map((s) => [...place(s[0], s[1]), num(s[2], 1000), num(s[3], 1000), s[4]]),
    m: rows(m.m, 100).filter((s) => seated(s[3])).map((s) => [...place(s[0], s[1]), num(s[2], 1000), s[3], seated(s[4]) ? s[4] : -1]),
    o: rows(m.o, 100).map((s) => [...place(s[0], s[1]), num(s[2], 1000), num(s[3], 1000)]),
    f: m.f,
    g: sim.match ? [nums(m.g[0], 2, 1000), ...nums(m.g.slice(1), 7, 1000)] : 0,
    l: sim.match ? [...nums(m.l, 9, 1000), ...upright(m.l.slice(9))] : 0,
    t: rows(m.t, 20).filter(([n]) => Number.isInteger(n)).map((t) => [t[0], ...nums(t.slice(1), 3, 1e5), ...upright(t.slice(4)), ...nums(t.slice(8), 3, 1e5)]),
    e: rows(m.e, 300).filter(([id, kind, , , , racer, , , , team]) => Number.isFinite(id) && (NEEDS_RACER.includes(kind) ? seated(racer) : OTHERS.includes(kind)) && (kind !== 'goal' || team === 0 || team === 1))
      .map(([id, kind, x, y, z, racer, by, item, size, team, at]) => [id, kind, ...nums([x, y, z], 3, 1000), racer, by, KINDS.includes(item) ? item : 0, kind === 'drift' ? clamp(Math.round(num(size)), 1, DRIFT.length) : num(size, 1000), team, num(at)]),
  };
}

// The device that runs the game. steps counts them, and every friend's controls are remembered with the step they arrived at.
export function createHost(sim) {
  const heard = {}, events = [];
  let steps = 0, event = 0, crate = 0;
  return {
    stepped() { steps++; },
    // n: the friend's own count of steps when it sent this
    hear(seat, n, input) {
      const r = sim.bySeat[seat];
      if (!r?.human || !(n > (heard[seat]?.n ?? -1))) return;
      heard[seat] = { n, at: steps };
      r.input = readInput(input);
    },
    tell({ racer, by, ...what }) {
      const { kind, x, y, z, item, size, team } = what;
      events.push([++event, kind, cut(x ?? 0), cut(y ?? 0), cut(z ?? 0), racer?.seat ?? -1, by?.seat ?? -1, item ?? 0, cut(size ?? 0), team ?? -1, steps]);
    },
    pack() {
      while (events.length && steps - events[0].at(-1) > 90) events.shift(); // told often enough
      const { fight, match, ball, things } = sim, crates = [];
      for (let i = 0; i < things.length && crates.length < MOVED; i++) {
        const n = (crate + i) % things.length, { body, kind } = things[n];
        if (kind === 'ball' || body.isSleeping() && Math.random() > 0.1) continue;
        const p = body.translation(), q = body.rotation(), v = body.linvel();
        crates.push([n, p.x, p.y, p.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z].map(cut));
      }
      crate = things.length ? (crate + MOVED) % things.length : 0;
      return {
        s: steps, c: cut(sim.clock),
        r: sim.bySeat.map((r) => {
          const p = r.car.body.translation(), v = r.car.body.linvel(), h = heard[r.seat];
          return [[p.x, p.z, readHeading(r.car.body), v.x, v.z, r.car.body.angvel().y].map(cut), packInput({ ...r.last, boost: r.gear.boosting }), GEAR.map((k) => cut(r.gear[k])),
            [flag(r.gear.shield), KINDS.indexOf(r.gear.item)], SCORE.map((k) => cut(r[k])), h ? [h.n, h.at] : 0];
        }),
        p: sim.pickups.map((p) => (p.gone > 0 ? -1 : KINDS.indexOf(p.kind))),
        b: sim.shots.map((s) => [cut(s.x), cut(s.z), cut(s.vx), cut(s.vz), s.by.seat]),
        m: sim.missiles.map((m) => [cut(m.x), cut(m.z), cut(m.heading), m.by.seat, sim.bySeat.findIndex((r) => r.car.body === m.aim)]),
        o: sim.slicks.map((s) => [cut(s.x), cut(s.z), cut(s.life), cut(s.age)]),
        f: fight ? flag(fight.over) : 0,
        g: match ? [match.score, cut(match.cheer), cut(match.ready), match.last, match.scorer?.seat ?? -1, flag(match.own), flag(match.extra), flag(match.over)] : 0,
        l: ball ? [ball.translation(), ball.linvel(), ball.angvel(), ball.rotation()].flatMap((v) => ('w' in v ? [v.x, v.y, v.z, v.w] : [v.x, v.y, v.z]).map(cut)) : 0,
        t: crates,
        e: events,
      };
    },
  };
}

// A friend's device, with a ghost of the same game.
export function createGuest(sim) {
  const past = [], you = sim.racers[0];
  let steps = 0, newest = -1, event = null, offset = null; // offset: the game's count of steps when it hears our step 0

  const where = (r) => { const p = r.car.body.translation(), v = r.car.body.linvel(); return { x: p.x, z: p.z, heading: readHeading(r.car.body), vx: v.x, vz: v.z, spin: r.car.body.angvel().y }; };
  // Glide part of the way, or jump when it is too far. Returns whether it jumped.
  function correct(r, off, share) {
    const now = where(r), jump = Math.hypot(off.x, off.z) > FAR, k = jump ? 1 : share;
    moveCar(r.car, { x: now.x + off.x * k, z: now.z + off.z * k, heading: now.heading + off.heading * k, vx: now.vx + off.vx * k, vz: now.vz + off.vz * k, spin: now.spin + off.spin * k });
    if (jump && r === you) past.length = 0;
    return jump;
  }
  const between = (from, to) => ({ x: to.x - from.x, z: to.z - from.z, heading: turnTo(from.heading, to.heading), vx: to.vx - from.vx, vz: to.vz - from.vz, spin: to.spin - from.spin });
  const at = (x, z) => sim.track?.locate(x, z);
  const refill = (list, from, make) => list.splice(0, list.length, ...from.map(make));

  return {
    get steps() { return steps; },
    stepped() { past[steps++ % PAST] = { step: steps - 1, ...where(you) }; },

    // Returns the racers that jumped, by their place in sim.racers.
    follow(told) {
      const m = told?.s > newest ? readGame(told, sim) : null;
      if (!m) return [];
      newest = m.s;
      const jumped = [];
      const mine = m.r[you.seat]?.[5];
      if (mine) {
        const next = mine[1] - mine[0];
        offset = offset === null || Math.abs(next - offset) > 40 ? next : offset + (next - offset) * 0.06;
      }
      // How far this device is ahead of what it just heard
      const lead = offset === null ? 0 : Math.min(LONGEST, Math.max(0, (steps + offset - m.s) * STEP));
      if (Math.abs(m.c + (sim.match?.stopped ? 0 : lead) - sim.clock) > 0.1) sim.clock = m.c + lead;
      else sim.clock += (m.c + lead - sim.clock) * 0.05;

      m.r.forEach(([spot, input, gear, [shield, item], score, ack], seat) => {
        const r = sim.bySeat[seat];
        if (!r) return;
        const wasOut = r.out;
        GEAR.forEach((k, i) => { r.gear[k] = gear[i]; });
        SCORE.forEach((k, i) => { r[k] = score[i]; });
        Object.assign(r.gear, { shield: shield === 1, item: KINDS[item] ?? null });
        r.car.body.setEnabled(!r.out);
        if (r.out) r.gear.boosting = false;
        const [x, z, heading, vx, vz, spin] = spot, told = { x, z, heading, vx, vz, spin };
        if (r === you) {
          // Compare with where this car was at that step. A device too slow to keep up may not have got there yet.
          const step = Math.min(steps - 1, Math.round(m.s - offset)), then = past[((step % PAST) + PAST) % PAST], off = between(then?.step === step ? then : where(r), told);
          const fresh = !ack || wasOut || r.out;
          if (correct(r, off, fresh ? 1 : 0.12) || fresh) jumped.push(0); else shift(off, 0.12);
        } else {
          r.input = readInput(input);
          const still = r.out || sim.clock < 0 || sim.match?.stopped ? 0 : lead;
          if (correct(r, between(where(r), { ...told, x: x + vx * still, z: z + vz * still, heading: heading + spin * still * 0.8 }), 0.3)) jumped.push(sim.racers.indexOf(r));
        }
      });

      m.p.forEach((kind, i) => { const p = sim.pickups[i]; if (p) { p.gone = kind < 0 ? 1 : 0; if (kind >= 0) p.kind = KINDS[kind]; } });
      const early = Math.min(lead, 0.12);
      refill(sim.shots, m.b, ([x, z, vx, vz, by]) => ({ x: x + vx * early, z: z + vz * early, vx, vz, by: sim.bySeat[by], at: at(x, z) }));
      refill(sim.missiles, m.m, ([x, z, h, by, aim]) => ({ x, z, heading: h, by: sim.bySeat[by], aim: sim.bySeat[aim]?.car.body, at: at(x, z) }));
      refill(sim.slicks, m.o, ([x, z, life, age]) => ({ x, z, life, age, at: at(x, z) }));

      if (sim.fight) sim.fight.over = m.f === 1;
      if (sim.match) {
        const [score, cheer, ready, last, scorer, own, extra, over] = m.g;
        Object.assign(sim.match, { score, cheer, ready, last, scorer: sim.bySeat[scorer] ?? null, own: own === 1, extra: extra === 1, over: over === 1 });
        roll(sim.ball, m.l, lead, sim.match);
      }
      for (const [n, ...to] of m.t) {
        const body = sim.things[n]?.body;
        if (!body) continue;
        const p = body.translation();
        if (Math.hypot(p.x - to[0], p.y - to[1], p.z - to[2]) < 0.25) continue;
        body.setTranslation({ x: to[0], y: to[1], z: to[2] }, true);
        body.setRotation({ x: to[3], y: to[4], z: to[5], w: to[6] }, true);
        body.setLinvel({ x: to[7], y: to[8], z: to[9] }, true);
      }
      // Every event is told several times, in case a message gets lost.
      if (event === null) event = m.e.length ? m.e[0][0] - 1 : 0;
      for (const [id, kind, x, y, z, racer, by, item, size, team] of m.e) {
        if (id <= event) continue;
        event = id;
        sim.news.push({ kind, x, y, z, racer: sim.bySeat[racer], by: sim.bySeat[by], item, size, team });
      }
      return jumped;
    },
  };

  // The past moves along with a correction, or the same mistake would be corrected again and again.
  function shift(off, k) {
    for (const p of past) if (p) { p.x += off.x * k; p.z += off.z * k; p.heading += off.heading * k; p.vx += off.vx * k; p.vz += off.vz * k; p.spin += off.spin * k; }
  }

  function roll(ball, [x, y, z, vx, vy, vz, wx, wy, wz, qx, qy, qz, qw], lead, match) {
    ball.setEnabled(match.cheer <= 0);
    const t = match.stopped ? 0 : lead, p = ball.translation(), v = ball.linvel(), to = { x: x + vx * t, y, z: z + vz * t };
    const k = Math.hypot(to.x - p.x, to.z - p.z) > FAR ? 1 : 0.3;
    ball.setTranslation({ x: p.x + (to.x - p.x) * k, y: p.y + (to.y - p.y) * k, z: p.z + (to.z - p.z) * k }, true);
    ball.setLinvel({ x: v.x + (vx - v.x) * k, y: v.y + (vy - v.y) * k, z: v.z + (vz - v.z) * k }, true);
    ball.setAngvel({ x: wx, y: wy, z: wz }, true);
    if (k === 1) ball.setRotation({ x: qx, y: qy, z: qz, w: qw }, true);
  }
}
