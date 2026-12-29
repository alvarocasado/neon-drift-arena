// The middle of a road: a smooth closed curve through a list of points.
// The road of the day has to come out the same on every device. So this only uses sums, products and square roots, as browsers
// may differ in the last digits of anything else.
const GAP = 3; // rough metres between samples

export const wrap = (i, n) => ((i % n) + n) % n;
const long = (x, z) => Math.sqrt(x * x + z * z);

export function curve(points) {
  // A Catmull-Rom curve through the points, then sampled again at even distances.
  const n = points.length, fine = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[wrap(i + k, n)]);
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      fine.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t
        + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
    }
  }
  const far = [0];
  for (let i = 0; i < fine.length; i++) {
    const p = fine[i], q = fine[(i + 1) % fine.length];
    far.push(far[i] + long(q[0] - p[0], q[1] - p[1]));
  }
  const length = far.at(-1), count = Math.round(length / GAP), gap = length / count;
  const list = [];
  for (let i = 0, k = 0; i < count; i++) {
    while (far[k + 1] < i * gap) k++;
    const t = (i * gap - far[k]) / (far[k + 1] - far[k]), p = fine[k], q = fine[(k + 1) % fine.length];
    list.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t });
  }
  list.forEach((p, i) => {
    const a = list[wrap(i - 1, count)], b = list[wrap(i + 1, count)], d = long(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / d;
    p.tz = (b.z - a.z) / d;
  });
  return { list, length, gap };
}

// How sharply a path bends at each point, as one over the radius.
export function bends(at, count, step = 3) {
  return Array.from({ length: count }, (_, i) => {
    const a = at(wrap(i - step, count)), b = at(i), c = at(wrap(i + step, count));
    const ab = long(b.x - a.x, b.z - a.z), bc = long(c.x - b.x, c.z - b.z), ca = long(a.x - c.x, a.z - c.z);
    return (2 * Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x))) / Math.max(1e-6, ab * bc * ca);
  });
}
