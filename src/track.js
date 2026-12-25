// The race track: a closed loop with walls, and the line the computer drivers follow.
import { pushWall, addThings } from './arena.js';

// The middle of the road, in driving order. The start line is at the first point.
const POINTS = [
  [-20, -84], [40, -84], [98, -78], [134, -42], [118, 0], [68, 4], [28, -26], [-18, -22],
  [-24, 20], [24, 44], [70, 52], [82, 88], [36, 104], [-40, 98], [-104, 80], [-134, 32], [-124, -36], [-84, -78],
];
export const ROAD = 9;      // half width, metres
const GAP = 3;              // rough metres between samples
const WALL = 1.4;

const wrap = (i, n) => ((i % n) + n) % n;

function curve() {
  // A Catmull-Rom curve through the points, then sampled again at even distances.
  const n = POINTS.length, fine = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => POINTS[wrap(i + k, n)]);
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

function makeTrack() {
  const { list, length, gap } = curve();
  const count = list.length;
  // A place on the road: `side` metres to the right of the middle.
  const spot = (i, side) => { const p = list[wrap(i, count)]; return { x: p.x - p.tz * side, z: p.z + p.tx * side }; };

  // Racing line: pull a band tight inside the road, which cuts the corners the way a driver would.
  const line = new Array(count).fill(0);
  for (let round = 0; round < 500; round++) {
    for (let i = 0; i < count; i++) {
      const p = list[i], a = spot(i - 4, line[wrap(i - 4, count)]), b = spot(i + 4, line[wrap(i + 4, count)]);
      const want = ((a.x + b.x) / 2 - p.x) * -p.tz + ((a.z + b.z) / 2 - p.z) * p.tx;
      line[i] += (Math.max(-ROAD + 3.2, Math.min(ROAD - 3.2, want)) - line[i]) * 0.4;
    }
  }
  const bend = bends((i) => spot(i, line[i]), count);

  return {
    list, length, gap, count, spot, line, bend,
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
export const TRACK = makeTrack();

// Starting places, two by two behind the line. Place 0 is the front.
export function grid(place) {
  const back = 9 + place * 7, i = TRACK.count - Math.round(back / TRACK.gap), p = TRACK.list[i];
  return { ...TRACK.spot(i, place % 2 ? 3.6 : -3.6), heading: Math.atan2(p.tx, p.tz) };
}

// Loose things at the edges, on the outside of corners, where only a wide slide meets them.
function layout() {
  const things = [];
  const row = (kind, at, side, n) => {
    const i = Math.round(at * TRACK.count);
    for (let k = 0; k < n; k++) {
      const p = TRACK.list[wrap(i + k, TRACK.count)];
      things.push({ kind, ...TRACK.spot(i + k, side), y: kind === 'barrel' ? 0.8 : 0.6, turn: Math.atan2(p.tx, p.tz) });
    }
  };
  for (const at of [0.17, 0.36, 0.45, 0.56, 0.76]) {
    const i = Math.round(at * TRACK.count), a = TRACK.list[i], b = TRACK.list[wrap(i + 4, TRACK.count)];
    const right = a.tx * b.tz - a.tz * b.tx > 0; // which way the road bends here
    row(at < 0.5 ? 'crate' : 'barrel', at, (right ? -1 : 1) * (ROAD - 1), 5);
  }
  return things;
}

export function buildTrack(RAPIER, world) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(260, 1, 260).setTranslation(0, -1, 0).setFriction(0.7));
  for (const side of [-1, 1]) {
    for (let i = 0; i < TRACK.count; i++) {
      const a = TRACK.spot(i, side * (ROAD + 1)), b = TRACK.spot(i + 1, side * (ROAD + 1));
      pushWall(RAPIER, world, {
        x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hx: Math.hypot(b.x - a.x, b.z - a.z) / 2 + 0.05, hz: 1, h: WALL,
        turn: -Math.atan2(b.z - a.z, b.x - a.x),
      });
    }
  }
  return addThings(RAPIER, world, layout());
}
export const WALL_HEIGHT = WALL;
