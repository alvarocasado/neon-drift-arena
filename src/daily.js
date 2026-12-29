// The race map of the day. The day alone decides its road, so everyone gets the same one without a server.
// Like curve.js this only uses sums, products and square roots, or two devices could end up on different roads.
import { bends, curve, wrap } from './curve.js';

// What makes a good road, in metres. All much like the maps in maps.js. turns: all bends together, in
// radians, so no day is just a round.
export const LIMITS = { short: 850, long: 1050, apart: 23, tight: 13, turns: 12, reach: 150 };
// The colours keep clear of pink, which warns of a bend.
const LOOKS = [{ look: 'city', color: '#3dffa2' }, { look: 'beach', color: '#5fb4ff' }, { look: 'glades', color: '#ffd35a' }];
const SIDE = 7;                  // the road goes around a block of squares, at most this many across and deep
const BEHIND = 42, AHEAD = 24;   // around the start line the road is about straight for this long
const STRAIGHT = 1 / 90;

// The day where the player is, as a number that goes up by one at midnight
export const dayOf = (now = new Date()) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5;
export const idOf = (day) => `day-${day}`;
export function dayIn(id) {
  const day = typeof id === 'string' && /^day-(\d{1,6})$/.exec(id)?.[1];
  return day && String(Number(day)) === day ? Number(day) : null;
}

// A friend may be a day ahead or behind, so a road from their device can be of a day close to ours, and of no other.
export const isNear = (id, now = new Date()) => { const day = dayIn(id); return day !== null && Math.abs(day - dayOf(now)) <= 2; };

// All days share one place on this device for your best times and your ghost, so a new day takes over from the one before.
// stamp writes down which day something is from, and ofDay gives nothing when it is from another one.
export const slotOf = (map) => (dayIn(map) === null ? map : 'daily');
export const stamp = (map, what) => (dayIn(map) === null ? what : { ...what, day: dayIn(map) });
export const ofDay = (map, what) => (dayIn(map) === null || what?.day === dayIn(map) ? what : null);

function dice(day, turn) {
  let seed = 1 + (day * 48611 + turn * 7919) % 2147483646;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) next();
  return next;
}

// A block of squares that grew at random, without holes and without corners that only touch. Then its outline is one loop.
const AROUND = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
function grow(rnd, edges) {
  const middle = (SIDE - 1) / 2, full = new Set([middle * SIDE + middle]);
  const has = (x, y) => x >= 0 && y >= 0 && x < SIDE && y < SIDE && full.has(y * SIDE + x);
  const sides = (x, y) => [0, 2, 4, 6].filter((k) => has(x + AROUND[k][0], y + AROUND[k][1])).length;
  let outline = 4;
  for (let i = 0; i < 400 && outline !== edges; i++) {
    const x = Math.floor(rnd() * SIDE), y = Math.floor(rnd() * SIDE), touching = sides(x, y);
    if (has(x, y) || !touching || outline + 4 - 2 * touching > edges) continue;
    const ring = AROUND.map(([a, b]) => has(x + a, y + b));
    if (ring.filter((on, k) => on && !ring[(k + 1) % 8]).length !== 1) continue; // it would close a hole
    full.add(y * SIDE + x);
    outline += 4 - 2 * touching;
  }
  return outline === edges ? has : null;
}

// The middles of the outline's edges, in driving order
function outlineOf(has) {
  const next = new Map(), key = (x, y) => y * (SIDE + 1) + x;
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    if (!has(x, y)) continue;
    for (const [out, from, to] of [[has(x, y - 1), [x, y], [x + 1, y]], [has(x + 1, y), [x + 1, y], [x + 1, y + 1]], [has(x, y + 1), [x + 1, y + 1], [x, y + 1]], [has(x - 1, y), [x, y + 1], [x, y]]]) {
      if (!out) next.set(key(...from), to);
    }
  }
  const [first] = next.keys(), points = [];
  let at = [first % (SIDE + 1), Math.floor(first / (SIDE + 1))];
  do {
    const to = next.get(key(...at));
    points.push([(at[0] + to[0]) / 2, (at[1] + to[1]) / 2]);
    at = to;
  } while (key(...at) !== first);
  return points;
}

// One try at a road, or null when it is not good enough.
function attempt(rnd) {
  const has = grow(rnd, 18 + 2 * Math.floor(rnd() * 4));
  if (!has) return null;
  let points = outlineOf(has).map(([x, z]) => [x + (rnd() - 0.5) * 0.4, z + (rnd() - 0.5) * 0.4]);
  // Every point goes some way towards its neighbours, which rounds the tight bends.
  points = points.map((p, i) => p.map((v, q) => v * 0.4 + (points[wrap(i - 1, points.length)][q] + points[wrap(i + 1, points.length)][q]) * 0.3));
  if (rnd() < 0.5) points.reverse();

  // Turn it, stretch it to a good length, and put it in the middle
  const half = rnd() * 0.8 - 0.4, cos = (1 - half * half) / (1 + half * half), sin = (2 * half) / (1 + half * half);
  points = points.map(([x, z]) => [x * cos - z * sin, x * sin + z * cos]);
  const size = (LIMITS.short + 30 + rnd() * (LIMITS.long - LIMITS.short - 60)) / curve(points.map(([x, z]) => [x * 50, z * 50])).length * 50;
  const center = [0, 1].map((q) => { const all = points.map((p) => p[q]); return (Math.min(...all) + Math.max(...all)) / 2; });
  points = points.map((p) => p.map((v, q) => Math.round((v - center[q]) * size)));

  let road = curve(points);
  if (!sound(road)) return null;
  // The start goes to the place with the longest straight around it. That place becomes the first point.
  const { list, gap } = road, count = list.length, bend = bends((i) => list[i], count);
  let from = -1, most = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i], near = list.reduce((best, p, k) => (far(p, x, z) < far(list[best], x, z) ? k : best), 0);
    let back = 0, on = 0;
    while (back < count && bend[wrap(near - back, count)] < STRAIGHT) back++;
    while (on < count && bend[wrap(near + on, count)] < STRAIGHT) on++;
    if (back * gap >= BEHIND && on * gap >= AHEAD && back + on > most) { most = back + on; from = i; }
  }
  if (from < 0) return null;
  points = [...points.slice(from), ...points.slice(0, from)];
  road = curve(points);
  return sound(road) ? { points, road } : null;
}

const far = (p, x, z) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);

function sound({ list, length, gap }) {
  const { short, long, apart, tight, turns, reach } = LIMITS, count = list.length;
  if (length < short || length > long) return false;
  if (list.some(({ x, z }) => Math.abs(x) > reach || Math.abs(z) > reach)) return false;
  const bend = bends((i) => list[i], count);
  if (bend.some((b) => b > 1 / tight) || bend.reduce((sum, b) => sum + b * gap, 0) < turns) return false;
  const skip = Math.ceil(60 / gap);
  for (let i = 0; i < count; i++) for (let j = i + skip; j < count && i + count - j >= skip; j++) {
    if (far(list[i], list[j].x, list[j].z) < apart * apart) return false;
  }
  return true;
}

// The map of a day, in the same form as those in maps.js
export function dailyMap(day) {
  let found = null;
  for (let turn = 0; !found; turn++) found = attempt(dice(day, turn));
  const { points, road: { list } } = found, count = list.length, bend = bends((i) => list[i], count);
  // Loose things stand in the sharpest bend of each stretch between two rows of power-ups.
  const sharpest = (a, b) => {
    let best = Math.ceil(a * count);
    for (let i = best; i < b * count; i++) if (bend[i] > bend[best]) best = i;
    return best / count;
  };
  const look = LOOKS[day % LOOKS.length], rows = [0.08, 0.26, 0.44, 0.62, 0.83];
  return {
    id: idOf(day), day, date: new Date(day * 864e5).getUTCDate(), name: 'Daily track', ...look, points, rows,
    ...(look.look === 'beach' && { shore: Math.ceil(Math.max(...list.map(({ x }) => x))) + 23 }),
    loose: rows.slice(1).map((row, i) => [(day + i) % 2 ? 'crate' : 'barrel', sharpest(rows[i] + 0.04, row - 0.04)]),
  };
}
