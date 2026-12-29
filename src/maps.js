// The race maps. To add one, add it here and measure its laps (see README).
//
// points: the middle of the road in driving order, as [x, z]. The start line is at the first one.
// rows: where the rows of power-ups are, as shares of a lap. loose: the same for the loose things.
// laps: seconds one lap takes a driver on its own, at level 3, 4, 5 and so on up to 16.
// bridge: metres the road rises where it crosses itself, the second time it gets there.
export const MAPS = [
  {
    id: 'city', name: 'City Loop', look: 'city', color: '#28f0e0',
    points: [
      [-20, -84], [40, -84], [98, -78], [134, -42], [118, 0], [68, 4], [28, -26], [-18, -22],
      [-24, 20], [24, 44], [70, 52], [82, 88], [36, 104], [-40, 98], [-104, 80], [-134, 32], [-124, -36], [-84, -78],
    ],
    rows: [0.09, 0.27, 0.49, 0.67, 0.87],
    loose: [['crate', 0.17], ['crate', 0.36], ['crate', 0.45], ['barrel', 0.56], ['barrel', 0.76]],
    laps: [57.3, 51.2, 47.2, 44.5, 42.4, 40.8, 39.6, 38.7, 38, 37.3, 36.5, 35.9, 35.6, 35.4],
  },
  {
    id: 'sprint', name: 'Ocean Sprint', look: 'beach', color: '#28f0e0', shore: 146,
    points: [
      [122, -40], [122, 40], [116, 112], [72, 150], [14, 138], [-14, 92], [-50, 58],
      [-96, 34], [-112, -20], [-84, -72], [-30, -92], [10, -128], [62, -158], [108, -124],
    ],
    rows: [0.08, 0.24, 0.42, 0.61, 0.84],
    loose: [['barrel', 0.2], ['crate', 0.33], ['barrel', 0.55], ['crate', 0.72]],
    laps: [43.6, 39.5, 36.8, 34.9, 33.5, 32.4, 31.4, 30.6, 30, 29.5, 29, 28.7, 28.4, 28.1],
  },
  {
    id: 'twist', name: 'Palm Twist', look: 'beach', color: '#a98bff', shore: 142,
    points: [
      [118, -30], [118, 30], [104, 78], [62, 90], [38, 56], [58, 18], [34, -10], [2, 10], [-2, 56], [-34, 88], [-74, 72],
      [-78, 30], [-46, 2], [-54, -38], [-96, -52], [-100, -94], [-56, -112], [-14, -92], [-2, -54], [34, -52], [48, -92], [90, -104],
    ],
    rows: [0.07, 0.25, 0.43, 0.62, 0.79, 0.93],
    loose: [['barrel', 0.13], ['crate', 0.31], ['barrel', 0.5], ['crate', 0.7]],
    laps: [71, 62.9, 57.5, 54, 51.5, 49.6, 48.2, 47.1, 46.1, 45.4, 44.8, 44.5, 44.4, 44.3],
  },
  {
    id: 'bridge', name: 'Sunset Bridge', look: 'beach', color: '#ffb43d', shore: 150, bridge: 6.5,
    points: [
      [126, -20], [126, 44], [96, 92], [44, 84], [8, 34], [-26, -14], [-62, -62], [-112, -74],
      [-142, -34], [-136, 18], [-98, 46], [-50, 30], [-8, 2], [36, -32], [48, -80], [92, -100],
    ],
    rows: [0.07, 0.24, 0.45, 0.58, 0.9],
    loose: [['crate', 0.16], ['barrel', 0.47], ['crate', 0.53], ['barrel', 0.86]],
    laps: [51.3, 46, 42.5, 40, 38.2, 36.9, 35.9, 35, 34.3, 33.7, 33.2, 32.8, 32.5, 32.2],
  },
  {
    id: 'glades', name: 'Glow Glades', look: 'glades', color: '#b4ff3a',
    points: [
      [-30, 118], [28, 122], [82, 104], [104, 58], [74, 22], [26, 18], [6, -14], [34, -44], [88, -40], [122, -72],
      [104, -118], [48, -128], [-8, -108], [-44, -72], [-46, -24], [-84, 0], [-122, -26], [-150, 12], [-132, 64], [-88, 84],
    ],
    rows: [0.08, 0.25, 0.44, 0.63, 0.85],
    loose: [['barrel', 0.16], ['crate', 0.34], ['barrel', 0.54], ['crate', 0.74]],
    laps: [65.4, 58, 53.2, 49.9, 47.6, 45.8, 44.4, 43.2, 42.3, 41.6, 41, 40.5, 40.3, 40.2],
  },
];
