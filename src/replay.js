// Slow-motion replays: the last moments before a goal, or before the last knockout of a fight, seen from beside it.
// The game itself never stops for one. While it is on, only the picture is an older one, so it works the same with friends.
import { STEP } from './sim.js';
import { clamp, turnTo } from './math.js';

export const REPLAY = {
  wait: 1.1,   // seconds after a goal before its replay begins
  lead: 1.5,   // seconds of play before the moment
  tail: 0.3,   // and after it
  slow: 0.5,   // how fast it goes
  close: 0.4,  // seconds before the moment when it goes slower still
  slower: 0.3, // and how fast that is
  sure: 0.5,   // seconds before a tap skips it, so a thumb that was still playing doesn't
};
export const LASTS = (REPLAY.lead - REPLAY.close) / REPLAY.slow + (REPLAY.close + REPLAY.tail) / REPLAY.slower; // seconds to watch it

const EACH = 3; // steps between two pictures
const FAR = 6;  // metres between two pictures that nobody drives, so it jumped
const SHOWN = ['hit', 'spark', 'burst', 'block', 'ram', 'kick', 'out', 'goal'];
const CAR = ['steer', 'speed', 'pull', 'side', 'sliding', 'slip', 'vx', 'vz'], GEAR = ['boosting', 'nitro', 'shield', 'jam', 'safe', 'drift'];
const pick = (from, keys) => Object.fromEntries(keys.map((k) => [k, from[k]]));

// The place to watch from: beside where it ends, where nothing stands in the way for most of the time.
// spots: where the thing to watch is over time, other: where the one who did it is.
export function standpoint(arena, spots, other, far) {
  const end = spots.at(-1), start = spots[0], way = Math.atan2(end.x - start.x, end.z - start.z);
  let best = null, most = -Infinity;
  for (const reach of [far, far * 0.65, far * 0.4]) for (let i = 0; i < 16; i++) {
    const turn = (i / 16) * Math.PI * 2, at = { x: end.x + Math.sin(turn) * reach, z: end.z + Math.cos(turn) * reach };
    if (arena.solid(at.x, at.z, 1.5)) continue;
    let score = Math.abs(Math.sin(turn - way)) * 0.25 + (reach / far) * 0.2; // from the side, and not too close
    const seen = (list, worth) => { for (const p of list) score += arena.sees(at, p) ? worth / list.length : 0; };
    seen(spots, 1);
    seen(other, 0.4);
    if (arena.sees(at, end)) score += 0.8;
    if (Math.min(...spots.map((p) => Math.hypot(p.x - at.x, p.z - at.z))) < 4) score -= 0.5; // it would drive through the camera
    if (score > most) { most = score; best = at; }
  }
  return best ?? { x: end.x, z: end.z - 1 }; // from right above
}

export function createReplay(sim) {
  const wanted = Boolean(sim.fight || sim.match), seats = sim.racers;
  let steps = 0, pictures = [], events = [], moment = null, clip = null, showing = null;

  const take = (poses) => ({
    t: steps * STEP,
    poses,
    racers: seats.map((r) => ({ car: pick(r.car, CAR), gear: pick(r.gear, GEAR), out: r.out })),
    ball: sim.ball && { ...sim.ball.translation(), turn: sim.ball.rotation(), gone: sim.match.cheer > 0 },
    things: sim.things.filter(({ kind }) => kind !== 'ball').map(({ body }) => ({ at: body.translation(), turn: body.rotation() })),
    shots: sim.shots.map((s) => ({ ...s })), missiles: sim.missiles.map((s) => ({ ...s })), slicks: sim.slicks.map((s) => ({ ...s })),
  });

  // What the drawing needs to know, in the shape of the game itself. See draw in view.js.
  const film = Object.create(sim), still = { x: 0, y: 0, z: 0 };
  Object.assign(film, { racers: seats.map((r) => Object.create(r)), shots: [], missiles: [], slicks: [] });
  let ball = null, things = [];
  if (sim.match) film.match = Object.assign(Object.create(sim.match), { cheer: 0, ball: { translation: () => ball, linvel: () => still, rotation: () => ball.turn } });
  let n = 0;
  film.things = sim.things.map((thing) => {
    if (thing.kind === 'ball') return thing;
    const i = n++;
    return { kind: thing.kind, body: { translation: () => things[i].at, rotation: () => things[i].turn } };
  });

  const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < FAR;

  // Puts the film at a time, and gives where everyone is.
  function wind(list, time) {
    let i = list.findIndex((p) => p.t > time);
    if (i < 0) i = list.length - 1;
    const b = list[i], a = list[Math.max(0, i - 1)], t = b === a ? 0 : clamp((time - a.t) / (b.t - a.t), 0, 1), late = time - a.t;
    a.racers.forEach((r, seat) => Object.assign(film.racers[seat], r));
    // A shot flies straight, so where it was and how fast it went is enough.
    film.shots = a.shots.map((s) => ({ ...s, x: s.x + s.vx * late, z: s.z + s.vz * late }));
    film.missiles = a.missiles.map((s, k) => (b.missiles[k] && near(s, b.missiles[k]) ? { ...s, x: s.x + (b.missiles[k].x - s.x) * t, z: s.z + (b.missiles[k].z - s.z) * t } : s));
    film.slicks = a.slicks;
    things = b.things.map((to, k) => ({ at: between(a.things[k].at, to.at, t), turn: to.turn }));
    if (a.ball) {
      ball = { ...(near(a.ball, b.ball) ? between(a.ball, b.ball, t) : a.ball), turn: (t < 0.5 ? a : b).ball.turn };
      film.match.cheer = a.ball.gone ? 1 : 0;
    }
    return a.poses.map((p, seat) => {
      const q = b.poses[seat];
      return near(p, q) ? { ...between(p, q, t), climb: 0, heading: p.heading + turnTo(p.heading, q.heading) * t } : p;
    });
  }

  // Cuts the moment out of what is kept, once what comes after it is there too.
  function cut() {
    const { event, at } = moment, list = pictures.filter((p) => p.t >= at - REPLAY.lead && p.t <= at + REPLAY.tail + EACH * STEP);
    moment = null;
    if (list.length < 10) return;
    const goal = event.kind === 'goal', one = seats.indexOf(event.racer), by = seats.indexOf(goal ? sim.match.scorer : event.by);
    clip = { event, at, list, goal, one, by, events: events.filter((e) => e.t >= list[0].t && e.t <= at + REPLAY.tail) };
  }

  const replay = {
    get on() { return Boolean(showing); },
    get ready() { return Boolean(clip) && !showing; },
    get fresh() { return showing?.seen === 0; }, // nothing of it was drawn yet
    get waited() { return clip ? steps * STEP - clip.at : 0; }, // seconds since the moment
    get event() { return clip?.event; },
    clear() { pictures = []; events = []; moment = clip = showing = null; },

    // After every step of the game
    stepped(poses) {
      if (!wanted) return;
      if (++steps % EACH) return;
      pictures.push(take(poses));
      while (pictures[0].t < steps * STEP - REPLAY.lead - REPLAY.tail - 0.2) pictures.shift();
      if (moment && steps * STEP >= moment.at + REPLAY.tail) cut();
    },
    hear(event) {
      if (!wanted || !SHOWN.includes(event.kind)) return;
      const t = steps * STEP;
      events = [...events.filter((e) => e.t > t - REPLAY.lead - 1), { t, event }];
      if (event.kind !== 'goal' && event.kind !== 'out') return;
      if (moment && t > moment.at) cut(); // two in a moment: the first one is kept until the second is there
      moment = { event, at: t };
    },

    start() {
      const { list, goal, one, by } = clip, last = list.findLast((p) => p.t <= clip.at) ?? list[0];
      const upTo = list.filter((p) => p.t <= last.t), what = (p) => (goal ? p.ball : p.poses[one]);
      const { x, z } = standpoint(sim.arena, upTo.map(what), by < 0 ? [] : upTo.map((p) => p.poses[by]), goal ? 20 : 13);
      showing = { time: list[0].t, seen: 0, end: what(last), from: { x, y: goal ? 5 : 4.6, z } };
    },
    // A tap. Gives whether it counts.
    get sure() { return Boolean(showing) && showing.seen > REPLAY.sure; },
    stop() { showing = clip = null; },

    // Plays on. Gives what to draw and what just happened in it, or null at the end.
    move(dt) {
      const { list, at, goal, one } = clip, was = showing.time, rate = was < at - REPLAY.close ? REPLAY.slow : REPLAY.slower;
      showing.time += dt * rate;
      showing.seen += dt;
      if (showing.time >= Math.min(at + REPLAY.tail, list.at(-1).t)) { replay.stop(); return null; }
      const poses = wind(list, showing.time), over = showing.time >= at;
      return {
        film, poses, dt: dt * rate, from: showing.from,
        at: over ? showing.end : goal ? ball : poses[one],
        events: clip.events.filter(({ t }) => t <= showing.time && (t > was || (t === was && was === list[0].t))).map(({ event }) => event),
      };
    },
  };
  return replay;
}
