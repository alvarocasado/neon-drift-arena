// Turns the points of a map into a road: a closed loop with walls, and the line the computer drivers follow.
import { addThings, decks, pushWall } from './arena.js';
import { clamp } from './math.js';
import { MAPS } from './maps.js';

export const ROAD = 9;      // half width, metres
const GAP = 3;              // rough metres between samples
export const WALL_HEIGHT = 1.4;
const RAMP = 58, FLAT = 24, NEAR = 42; // metres of ramp, half the level part of the bridge, and how far around the crossing the two roads are kept apart

const wrap = (i, n) => ((i % n) + n) % n;

function curve(points) {
  // A Catmull-Rom curve through the points, then sampled again at even distances.
  const n = points.length, fine = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[wrap(i + k, n)]);
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      fine.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t
        + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
    }
  }
  const far = [0];
  for (let i = 0; i < fine.length; i++) {
    const p = fine[i], q = fine[(i + 1) % fine.length];
    far.push(far[i] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const length = far.at(-1), count = Math.round(length / GAP), gap = length / count;
  const list = [];
  for (let i = 0, k = 0; i < count; i++) {
    while (far[k + 1] < i * gap) k++;
    const t = (i * gap - far[k]) / (far[k + 1] - far[k]), p = fine[k], q = fine[(k + 1) % fine.length];
    list.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t });
  }
  list.forEach((p, i) => {
    const a = list[wrap(i - 1, count)], b = list[wrap(i + 1, count)], d = Math.hypot(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / d;
    p.tz = (b.z - a.z) / d;
  });
  return { list, length, gap };
}

// How sharply a path bends at each point, as one over the radius.
function bends(at, count, step = 3) {
  return Array.from({ length: count }, (_, i) => {
    const a = at(wrap(i - step, count)), b = at(i), c = at(wrap(i + step, count));
    const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
    return (2 * Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x))) / Math.max(1e-6, ab * bc * ca);
  });
}

// Where the road crosses over itself, as the samples [below, above].
function crossing({ list, gap }) {
  const count = list.length;
  let best = [0, 0], found = Infinity;
  for (let i = 0; i < count; i++) for (let j = i + Math.round(60 / gap); j < count && i + count - j > 60 / gap; j++) {
    const d = Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z);
    if (d < found) { found = d; best = [i, j]; }
  }
  return best;
}

// Gives every sample its height y, and which roads it belongs to around a bridge: 1 above, 2 below, 3 both.
function raise({ list, gap }, height) {
  for (const p of list) { p.y = 0; p.deck = 3; }
  if (!height) return;
  const [below, above] = crossing({ list, gap }), count = list.length;
  list.forEach((p, i) => {
    const far = (k) => Math.min(wrap(i - k, count), wrap(k - i, count)) * gap;
    const t = clamp(1 - (far(above) - FLAT) / RAMP, 0, 1);
    p.y = height * t * t * (3 - 2 * t);
    if (far(above) < NEAR) p.deck = 1;
    if (far(below) < NEAR) p.deck = 2;
  });
}

function makeTrack(map) {
  const { list, length, gap } = curve(map.points);
  raise({ list, gap }, map.bridge);
  const count = list.length;
  // A place on the road: `side` metres to the right of the middle.
  const spot = (i, side) => { const p = list[wrap(i, count)]; return { x: p.x - p.tz * side, y: p.y, z: p.z + p.tx * side }; };

  // Racing line: pull a band tight inside the road, which cuts the corners the way a driver would.
  const line = new Array(count).fill(0);
  for (let round = 0; round < 500; round++) {
    for (let i = 0; i < count; i++) {
      const p = list[i], a = spot(i - 4, line[wrap(i - 4, count)]), b = spot(i + 4, line[wrap(i + 4, count)]);
      const want = ((a.x + b.x) / 2 - p.x) * -p.tz + ((a.z + b.z) / 2 - p.z) * p.tx;
      line[i] += (clamp(want, -ROAD + 3.2, ROAD - 3.2) - line[i]) * 0.4;
    }
  }
  const bend = bends((i) => spot(i, line[i]), count);

  return {
    ...map, list, length, gap, count, spot, line, bend,
    // How high the road is at a place that locate() found, and how much it climbs there per metre.
    height({ index, along }) {
      const here = list[index], past = along / gap - index, next = list[wrap(index + (past < 0 ? -1 : 1), count)];
      return here.y + (next.y - here.y) * Math.abs(past);
    },
    slope: ({ index }) => (list[wrap(index + 1, count)].y - list[wrap(index - 1, count)].y) / (gap * 2),
    // Whether one is on the bridge and the other under it.
    apart: (a, b) => !(list[a.index].deck & list[b.index].deck),

    // Nearest place on the road. Searching only near the last place means nobody can skip a part of the lap.
    locate(x, z, near = null) {
      let best = 0, found = Infinity;
      const from = near === null ? 0 : near - 8, to = near === null ? count : near + 9;
      for (let i = from; i < to; i++) {
        const p = list[wrap(i, count)], d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < found) { found = d; best = wrap(i, count); }
      }
      const p = list[best], dx = x - p.x, dz = z - p.z;
      return { index: best, along: best * gap + dx * p.tx + dz * p.tz, side: dx * -p.tz + dz * p.tx };
    },
  };
}

const made = {};
export const trackOf = (id) => (made[id] ??= makeTrack(MAPS.find((map) => map.id === id))); // made the first time it is needed

// Where a car is on the road, given where it was. On a bridge it only touches what is up there with it.
export function trace(track, { body }, old = null) {
  const p = body.translation(), at = track.locate(p.x, p.z, old?.index), { deck } = track.list[at.index];
  if (deck !== (old && track.list[old.index].deck)) body.collider(0).setCollisionGroups(decks(deck));
  return at;
}

// Starting places, two by two behind the line. Place 0 is the front.
export function grid(track, place) {
  const back = 9 + place * 7, i = track.count - Math.round(back / track.gap), p = track.list[i];
  return { ...track.spot(i, place % 2 ? 3.6 : -3.6), heading: Math.atan2(p.tx, p.tz) };
}

// In ghost mode you start this far back, alone, so that the first lap also starts at full speed.
const RUN_UP = 110;
export function runUp(track) {
  const i = track.count - Math.round(RUN_UP / track.gap), p = track.list[i];
  return { ...track.spot(i, 0), heading: Math.atan2(p.tx, p.tz) };
}

// Loose things at the edges, on the outside of corners, where only a wide slide meets them.
function layout(track) {
  const things = [];
  const row = (kind, at, side, n) => {
    const i = Math.round(at * track.count);
    for (let k = 0; k < n; k++) {
      const p = track.list[wrap(i + k, track.count)];
      things.push({ kind, ...track.spot(i + k, side), y: kind === 'barrel' ? 0.8 : 0.6, turn: Math.atan2(p.tx, p.tz) });
    }
  };
  for (const [kind, at] of track.loose) {
    const i = Math.round(at * track.count), a = track.list[i], b = track.list[wrap(i + 4, track.count)];
    const right = a.tx * b.tz - a.tz * b.tx > 0; // which way the road bends here
    row(kind, at, (right ? -1 : 1) * (ROAD - 1), 5);
  }
  return things;
}

export function buildTrack(RAPIER, world, track) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(280, 1, 280).setTranslation(0, -1, 0).setFriction(0.7));
  for (const side of [-1, 1]) {
    for (let i = 0; i < track.count; i++) {
      const a = track.spot(i, side * (ROAD + 1)), b = track.spot(i + 1, side * (ROAD + 1));
      pushWall(RAPIER, world, {
        x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hx: Math.hypot(b.x - a.x, b.z - a.z) / 2 + 0.05, hz: 1,
        turn: -Math.atan2(b.z - a.z, b.x - a.x), deck: track.list[i].deck,
      });
    }
  }
  return addThings(RAPIER, world, layout(track));
}
