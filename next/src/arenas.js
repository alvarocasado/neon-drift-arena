// The arenas. To add one, add it here. Free drive always uses the first.
//
// outline: the corners of the outer wall in order around it, as [x, z]. It must bulge outwards everywhere.
// round: pillars as [x, z, radius]. boxes: blocks as [x, z, half width along x, half width along z, height, what it looks like].
// things: loose things as [kind, x, y, z, turn]. pickups: where power-ups wait, as [x, z].
// spawns: where cars start and come back, as [x, z, heading in degrees]. 0 is +z, 90 is +x. The first is yours.
// maze: the drivers look for a way round the walls, and only shoot at what they can see.
const cut = (x, z, corner) => [[x - corner, z], [x, z - corner], [x, corner - z], [x - corner, -z], [corner - x, -z], [-x, corner - z], [-x, z - corner], [corner - x, z]];
const oval = (n, wide, long, from = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + from) / n) * Math.PI * 2; return [Math.sin(a) * wide, Math.cos(a) * long]; });
export const inwards = ([x, z]) => [x, z, (Math.atan2(-x, -z) * 180) / Math.PI];
const four = (x, z) => [[x, z], [-x, z], [x, -z], [-x, -z]];

// A wall of crates to drive through, along z or along x
const pyramid = (px, pz, rows, alongX = false) => Array.from({ length: rows }, (_, row) => Array.from({ length: rows - row }, (_, i) => {
  const off = (i - (rows - 1 - row) / 2) * 1.24;
  return ['crate', px + (alongX ? off : 0), 0.6 + row * 1.2, pz + (alongX ? 0 : off)];
})).flat();
const cluster = (px, pz) => Array.from({ length: 7 }, (_, a) => {
  const r = a ? 1.9 : 0, t = (a / 6) * Math.PI * 2;
  return ['barrel', px + Math.cos(t) * r, 0.8, pz + Math.sin(t) * r];
});

export const ARENAS = [
  { // room for long slides, with four pillars
    id: 'yard', name: 'Neon Yard', look: 'city', color: '#28f0e0',
    outline: cut(95, 62, 26),
    round: [[-46, 0, 7], [46, 0, 7], [0, 26, 3.5], [0, -26, 3.5]],
    boxes: [],
    things: [
      ...pyramid(70, 34, 5), ...pyramid(-70, -34, 5), ...cluster(70, -34), ...cluster(-70, 34),
      // a gate of barrels down the middle, which rewards a tidy slide
      ...[-22, 22].flatMap((x) => [-9, -5.5, 5.5, 9].map((z) => ['barrel', x, 0.8, z])),
      // heavy blocks that shove back
      ...[[24, 44], [-24, 44], [24, -44], [-24, -44]].map(([x, z]) => ['heavy', x, 1.2, z, 0.4]),
    ],
    pickups: [[14, 14], [-14, 14], [14, -14], [-14, -14], [46, 28], [-46, 28], [46, -28], [-46, -28], [0, 48], [0, -48], [78, 0], [-78, 0]],
    spawns: [[-50, -52], [50, 52], [84, -14], [-84, 14], [50, -52], [-50, 52]].map(inwards),
  },
  { // a big open field: nowhere to hide, so speed and aim decide it
    id: 'stadium', name: 'Palmera Stadium', look: 'stadium', color: '#3dffa2', maze: true,
    outline: oval(28, 92, 60),
    round: [],
    boxes: [],
    things: [...four(38, 22).flatMap(([x, z]) => cluster(x, z)), ...pyramid(0, 34, 4, true), ...pyramid(0, -34, 4, true)],
    pickups: [[0, 0], [28, 0], [-28, 0], [62, 0], [-62, 0], ...four(16, 18), ...four(46, 38)],
    spawns: [[-60, -30], [60, 30], [60, -30], [-60, 30], [0, 50], [0, -50]].map(inwards),
  },
  { // lanes between containers: cover, blind corners and ambushes
    id: 'port', name: 'Neon Port', look: 'port', color: '#ffb43d', shore: 100, maze: true,
    outline: cut(86, 66, 12),
    round: [],
    boxes: [
      [-56, -38, 12.2, 3, 2], [-56, -31.6, 12.2, 3, 1], [-14, -40, 3, 12.2, 2], [22, -36, 12.2, 3, 1], [22, -29.6, 12.2, 3, 2], [60, -34, 3, 12.2, 2],
      [-58, 4, 3, 12.2, 1], [-51.6, 4, 3, 12.2, 2], [-22, 0, 12.2, 3, 1], [22, 2, 3, 12.2, 1], [56, 8, 12.2, 3, 2],
      [-40, 40, 12.2, 3, 2], [-2, 36, 3, 12.2, 2], [4.4, 36, 3, 12.2, 1], [40, 40, 12.2, 3, 1],
    ].map(([x, z, hx, hz, stack]) => [x, z, hx, hz, 2.7 * stack, 'container']),
    things: [...cluster(0, -18), ...cluster(38, 22), ...pyramid(-34, -14, 4), ...pyramid(-72, 40, 4, true)],
    pickups: [[0, 14], [40, -8], [-36, 18], [-36, -40], [4, -38], [44, -46], [76, 24], [-76, -10], [22, 52], [-20, 54], [76, -20], [-72, 20]],
    spawns: [[-76, -54, 90], [76, 54, -90], [76, -54, -90], [-76, 56, 90], [4, 0, 90], [-34, 22, 90]],
  },
  { // small, round and close: ramming decides it
    id: 'helipad', name: 'Sky Helipad', look: 'roof', color: '#ff5fae', maze: true,
    outline: oval(24, 56, 56),
    round: [],
    boxes: [[34, 0, 3, 5], [-34, 0, 3, 5], [0, 34, 5, 3], [0, -34, 5, 3]].map((b) => [...b, 1.5, 'vent']),
    things: four(26, 26).flatMap(([x, z]) => cluster(x, z)),
    pickups: [[0, 0], ...oval(6, 20, 20), ...oval(8, 45, 45, 0.5)],
    spawns: [[-28, -36], [28, 36], [36, -28], [-36, 28], [0, 46], [0, -46]].map(inwards),
  },
  { // one long street with parked cars: head-on duels
    id: 'deco', name: 'Deco Drive', look: 'deco', color: '#7fd8ff', shore: 56, maze: true,
    outline: cut(36, 104, 8),
    round: [],
    boxes: [
      ...[-66, -22, 22, 66].map((z) => [-6, z, 1.8, 8, 0.8, 'planter']),
      ...[-88, -80, -54, -46, -10, -2, 34, 42, 78].map((z) => [-24, z, 1.05, 2.5, 1.3, 'car']),
      ...[-78, -40, -32, 2, 10, 46, 54, 86].map((z) => [13, z, 1.05, 2.5, 1.3, 'car']),
    ],
    things: [...cluster(24, -60), ...cluster(24, 28), ...pyramid(-15, 88, 3, true), ...pyramid(3, -96, 3, true)],
    pickups: [[-6, 0], [-6, 44], [-6, -44], [-15, 22], [-15, -66], [4, 66], [4, -22], [24, -84], [24, 0], [24, 60], [-30, -28], [-30, 60], [4, 96]],
    spawns: [[4, -84, 0], [-15, 74, 180], [24, 90, 180], [-15, -90, 0], [24, -20, 0], [-30, 16, 180]],
  },
];
