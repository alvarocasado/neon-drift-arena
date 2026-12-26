// The vehicles, drawn by the code itself: simple shapes of our own with glowing edges. They all
// drive the same: this file is only about looks. Forward is +z, sizes are metres.
import * as THREE from '../vendor/three.module.js';

// A shape is a row of slices from nose to tail. A slice is [z, points], where the points run up one
// side from the sill to the middle of the top; the other side is its mirror image.
// glow: which edges shine. ['along', p] follows point p from nose to tail, ['round', s] goes round
// slice s. Both can end with the first and last slice or point to use. A shape marked pair stands
// beside the middle, once on each side, and its points go all the way round.
const VEHICLES = {
  speedster: { // a needle between two blades
    name: 'Speedster', color: '#28f0e0',
    shapes: [
      { slices: [
        [1.95, [[0.1, 0.24], [0.16, 0.3], [0.08, 0.36], [0, 0.37]]],
        [0.9, [[0.3, 0.18], [0.42, 0.36], [0.28, 0.54], [0, 0.58]]],
        [-0.6, [[0.4, 0.18], [0.54, 0.42], [0.36, 0.68], [0, 0.72]]],
        [-2.0, [[0.28, 0.34], [0.36, 0.5], [0.24, 0.64], [0, 0.66]]],
      ], glow: [['along', 2, 0, 1]] },
      { glass: true, slices: [
        [1.15, [[0.14, 0.5], [0.08, 0.54], [0, 0.55]]],
        [0.2, [[0.32, 0.6], [0.19, 0.88], [0, 0.93]]],
        [-0.6, [[0.33, 0.66], [0.18, 0.92], [0, 0.98]]],
        [-1.9, [[0.12, 0.62], [0.05, 0.67], [0, 0.68]]],
      ], glow: [] },
      { pair: true, slices: [
        [2.3, [[0.8, 0.2], [0.82, 0.27], [0.7, 0.3], [0.68, 0.2]]],
        [1.4, [[0.86, 0.3], [0.9, 0.6], [0.62, 0.74], [0.54, 0.3]]],
        [0.1, [[0.82, 0.18], [0.94, 0.4], [0.64, 0.5], [0.58, 0.18]]],
        [-1.35, [[0.86, 0.3], [0.92, 0.68], [0.6, 0.86], [0.52, 0.3]]],
        [-2.25, [[0.84, 0.62], [0.9, 0.8], [0.72, 0.96], [0.68, 0.7]]],
      ], glow: [['along', 2], ['along', 1], ['round', 4]] },
    ],
    plates: [ // floor and tail between the blades
      [[0.7, 0.24, 1.75], [0, 0.24, 1.85], [0, 0.22, 1.35], [0.62, 0.22, 1.3]],
      [[0.62, 0.3, 0.3], [0.3, 0.3, 0.4], [0.3, 0.34, -1.5], [0.6, 0.34, -1.4]],
      [[0.72, 0.8, -1.85], [0, 0.8, -1.7], [0, 0.84, -2.05], [0.72, 0.84, -2.2]],
    ],
    wheels: { x: 0.86, z: [1.35, -1.35], r: 0.37, w: 0.3 },
    front: { y: 0.24, z: 1.86, x: 0.66 }, back: { y: 0.82, z: -2.16, x: 0.66 },
  },
  bruiser: { // six wheels, a flat armoured hull and a low turret with a slit to look through
    name: 'Bruiser', color: '#ff3d7f',
    shapes: [
      { slices: [
        [2.25, [[0.62, 0.52], [0.72, 0.62], [0.66, 0.72], [0, 0.72]]],
        [1.3, [[0.74, 0.34], [0.94, 0.72], [0.74, 1.06], [0, 1.06]]],
        [-1.35, [[0.74, 0.34], [1.02, 0.76], [0.8, 1.12], [0, 1.12]]],
        [-2.2, [[0.62, 0.5], [0.86, 0.8], [0.7, 1.0], [0, 1.0]]],
      ], glow: [['along', 1], ['along', 2, 0, 1], ['round', 1, 1, 3], ['round', 2, 1, 3], ['round', 3, 0, 3], ['round', 0, 0, 3]] },
      { slices: [
        [0.8, [[0.34, 1.06], [0.4, 1.1], [0.36, 1.14], [0, 1.14]]],
        [0.25, [[0.62, 1.08], [0.72, 1.26], [0.5, 1.5], [0, 1.5]]],
        [-0.75, [[0.62, 1.1], [0.72, 1.28], [0.5, 1.52], [0, 1.52]]],
        [-1.3, [[0.34, 1.1], [0.42, 1.2], [0.34, 1.34], [0, 1.34]]],
      ], glow: [['along', 2, 1, 2], ['round', 1, 2, 3], ['round', 2, 2, 3]] },
    ],
    bars: [[[0.24, 1.25, 0.64], [-0.24, 1.25, 0.64]]],
    pipes: [[[0.52, 1.0, -1.35], [0.58, 1.62, -1.62]]],
    wheels: { x: 0.96, z: [1.42, 0.02, -1.38], r: 0.52, w: 0.42 },
    front: { y: 0.63, z: 2.27, x: 0.5 }, back: { y: 0.82, z: -2.22, x: 0.62 },
  },
  buggy: { // a pod in a cage, on four big wheels
    name: 'Buggy', color: '#ffb43d',
    shapes: [
      { slices: [
        [1.95, [[0.22, 0.4], [0.3, 0.48], [0.22, 0.56], [0, 0.57]]],
        [0.9, [[0.42, 0.32], [0.54, 0.54], [0.44, 0.76], [0, 0.78]]],
        [-0.5, [[0.5, 0.32], [0.64, 0.58], [0.56, 0.84], [0, 0.84]]],
        [-1.3, [[0.46, 0.38], [0.58, 0.64], [0.5, 0.96], [0, 0.98]]],
        [-1.85, [[0.3, 0.52], [0.4, 0.68], [0.34, 0.86], [0, 0.88]]],
      ], glow: [['along', 1], ['round', 0, 0, 3], ['round', 4, 0, 3]] },
      { glass: true, slices: [
        [0.8, [[0.4, 0.74], [0.3, 0.78], [0, 0.79]]],
        [0.2, [[0.46, 0.8], [0.36, 1.06], [0, 1.08]]],
        [-0.55, [[0.48, 0.84], [0.38, 1.1], [0, 1.12]]],
        [-0.8, [[0.48, 0.86], [0.42, 0.9], [0, 0.9]]],
      ], glow: [] },
    ],
    // the cage over the seats and the arms that hold the wheels
    bars: [
      [[0.5, 0.78, 0.85], [0.44, 1.38, 0.05]], [[0.44, 1.38, 0.05], [0.44, 1.4, -0.75]], [[0.44, 1.4, -0.75], [0.44, 0.92, -1.55]],
      [[0.44, 1.38, 0.05], [-0.44, 1.38, 0.05]], [[0.44, 1.4, -0.75], [-0.44, 1.4, -0.75]],
    ],
    arms: [[[0.36, 0.5, 1.5], [0.86, 0.44, 1.35]], [[0.42, 0.44, 0.95], [0.86, 0.44, 1.35]], [[0.5, 0.52, -0.9], [0.86, 0.46, -1.35]], [[0.42, 0.62, -1.6], [0.86, 0.46, -1.35]]],
    wheels: { x: 0.98, z: [1.35, -1.35], r: 0.46, w: 0.36 },
    front: { y: 0.48, z: 1.97, x: 0.2 }, back: { y: 0.7, z: -1.87, x: 0.3 },
  },
  phantom: { // an arrowhead with two fins
    name: 'Phantom', color: '#8a6bff',
    shapes: [
      { slices: [
        [2.35, [[0.08, 0.26], [0.12, 0.3], [0.06, 0.34], [0, 0.35]]],
        [0.9, [[0.5, 0.18], [0.66, 0.36], [0.44, 0.6], [0, 0.66]]],
        [-0.5, [[0.72, 0.18], [0.96, 0.42], [0.56, 0.78], [0, 0.94]]],
        [-1.55, [[0.8, 0.24], [1.08, 0.5], [0.6, 0.8], [0, 0.9]]],
        [-2.05, [[0.6, 0.4], [0.94, 0.54], [0.5, 0.72], [0, 0.76]]],
      ], glow: [['along', 1], ['along', 3, 0, 3], ['round', 4, 0, 3]] },
      { glass: true, slices: [
        [1.05, [[0.26, 0.6], [0.14, 0.64], [0, 0.65]]],
        [0.1, [[0.42, 0.74], [0.2, 0.98], [0, 1.02]]],
        [-0.9, [[0.36, 0.84], [0.16, 1.02], [0, 1.05]]],
        [-1.5, [[0.2, 0.84], [0.1, 0.9], [0, 0.91]]],
      ], glow: [] },
    ],
    fins: [[[0.72, 0.66, -0.95], [0.86, 0.6, -2.0], [0.98, 1.18, -2.25], [0.9, 1.16, -1.8]]],
    wheels: { x: 0.84, z: [1.35, -1.35], r: 0.38, w: 0.3 },
    front: { y: 0.3, z: 2.37, x: 0.08 }, back: { y: 0.58, z: -2.07, x: 0.6 },
  },
};
export const CARS = Object.entries(VEHICLES).map(([id, { name, color }]) => ({ id, name, color }));

// Yours first, then the others in turn for the computer drivers.
export const lineup = (mine, count) => {
  const from = Math.max(0, CARS.findIndex((c) => c.id === mine));
  return Array.from({ length: count }, (_, i) => CARS[(from + i) % CARS.length]);
};

// What shiny things reflect: a dark hall with neon tubes and a soft light above.
export function reflections(renderer) {
  const hall = new THREE.Scene(), box = new THREE.BoxGeometry();
  const add = (color, power, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    hall.add(m);
  };
  add('#0a1322', 1, 0, 0, 0, 60, 24, 60);
  add('#05080f', 1, 0, -4, 0, 60, 0.2, 60);
  add('#dcefff', 5, 0, 11, 0, 9, 0.2, 26);
  add('#dcefff', 2.5, -14, 8, 0, 3, 0.2, 40);
  add('#dcefff', 2.5, 14, 8, 0, 3, 0.2, 40);
  for (const x of [-28, 28]) add('#28f0e0', 4, x, 1, 0, 0.3, 1.2, 56);
  for (const z of [-28, 28]) add('#ff3d7f', 4, 0, 1.6, z, 56, 1, 0.3);
  const maker = new THREE.PMREMGenerator(renderer), { texture } = maker.fromScene(hall, 0.02);
  maker.dispose();
  return texture;
}

// Collects triangles and hands them back as one flat-shaded mesh shape.
function pile() {
  const points = [];
  const tri = (...corners) => { for (const p of corners) points.push(...p); };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  // A straight bar of thickness r between two points
  const bar = (a, b, r) => {
    const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), long = way.length();
    if (long < 0.001) return;
    const box = new THREE.BoxGeometry(r, r, long + r).toNonIndexed(), at = box.getAttribute('position'), v = new THREE.Vector3();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.normalize());
    from.addScaledVector(way, long / 2);
    for (let i = 0; i < at.count; i++) points.push(...v.fromBufferAttribute(at, i).applyQuaternion(turn).add(from));
    box.dispose();
  };
  const done = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.computeVertexNormals();
    g.userData.shared = true;
    return g;
  };
  return { quad, tri, bar, done };
}
const flip = ([x, y, z]) => [-x, y, z];

// The soft light around the glowing edges: for each edge a flat strip that always faces the camera.
function hazeOf(lines) {
  const g = new THREE.BufferGeometry(), from = [], to = [], corner = [], index = [];
  lines.forEach(([a, b], n) => {
    for (const c of [[0, -1], [1, -1], [1, 1], [0, 1]]) { from.push(...a); to.push(...b); corner.push(...c); }
    index.push(...[0, 1, 2, 0, 2, 3].map((i) => n * 4 + i));
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(from, 3));
  g.setAttribute('to', new THREE.Float32BufferAttribute(to, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  g.setIndex(index);
  g.userData.shared = true;
  return g;
}
const hazeOn = (color) => new THREE.ShaderMaterial({
  uniforms: { color: { value: color }, wide: { value: 0.24 } },
  vertexShader: `
    attribute vec3 to; attribute vec2 corner; uniform float wide;
    varying vec2 at; varying float size, far;
    void main() {
      vec3 a = (modelViewMatrix * vec4(position, 1.)).xyz, b = (modelViewMatrix * vec4(to, 1.)).xyz;
      size = distance(a, b);
      vec3 way = (b - a) / size, side = normalize(cross(way, a + b));
      at = vec2(mix(-wide, size + wide, corner.x), corner.y * wide);
      vec3 p = a + way * at.x + side * at.y;
      far = length(p);
      gl_Position = projectionMatrix * vec4(p * (1. - .12 / far), 1.); // a little forward, so the body doesn't cut it
    }`,
  fragmentShader: `
    uniform vec3 color; uniform float wide;
    varying vec2 at; varying float size, far;
    void main() {
      float near = max(0., 1. - length(vec2(max(max(-at.x, at.x - size), 0.), at.y)) / wide);
      gl_FragColor = vec4(color * near * near * .6 * smoothstep(190., 70., far), 1.);
      #include <colorspace_fragment>
    }`,
  // Keep the brighter of the two, so crossing strips don't add up to bright knots
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
  blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
});

// Builds the shapes of one vehicle. Done once, then shared by everyone who drives it.
const built = {};
function shapesOf(id) {
  if (built[id]) return built[id];
  const car = VEHICLES[id], body = pile(), glass = pile(), lines = [], front = pile(), back = pile();
  const both = (a, b) => { lines.push([a, b], [flip(a), flip(b)]); };
  // A flat piece that is seen from both sides, with its mirror image on the other side of the car
  const plate = (a, b, c, d) => { for (const [p, q, r, s] of [[a, b, c, d], [a, b, c, d].map(flip)]) { body.quad(p, q, r, s); body.quad(s, r, q, p); } };

  for (const { slices, glow, pair, glass: clear } of car.shapes) {
    const { quad, tri } = clear ? glass : body, count = slices[0][1].length, last = slices.length - 1, sides = pair ? count : count - 1;
    const at = (s, p) => [...slices[s][1][p % count], slices[s][0]];
    for (let s = 0; s < last; s++) {
      for (let p = 0; p < sides; p++) {
        const [a, b, c, d] = [at(s, p), at(s, p + 1), at(s + 1, p + 1), at(s + 1, p)];
        quad(d, c, b, a);
        quad(...[a, b, c, d].map(flip));
      }
      const [a, b] = [at(s, 0), at(s + 1, 0)];
      if (!pair) quad(a, flip(a), flip(b), b); // underneath
    }
    for (const s of [0, last]) { // close the nose and the tail
      const middle = pair ? at(s, 0) : [0, slices[s][1][0][1], slices[s][0]];
      for (let p = 0; p < sides; p++) {
        const side = [middle, at(s, p), at(s, p + 1)], other = side.map(flip);
        tri(...(s ? side.reverse() : side));
        tri(...(s ? other : other.reverse()));
      }
    }
    for (const [way, n, from = 0, to] of glow) {
      if (way === 'along') for (let s = from; s < (to ?? last); s++) both(at(s, n), at(s + 1, n));
      else for (let p = from; p < (to ?? sides); p++) both(at(n, p), at(n, p + 1));
    }
  }
  for (const corners of car.plates ?? []) plate(...corners);
  for (const [a, b, c, d] of car.fins ?? []) { plate(a, b, c, d); both(b, c); both(c, d); both(d, a); }
  for (const [a, b] of car.bars ?? []) both(a, b);
  for (const [a, b] of car.arms ?? []) { body.bar(a, b, 0.07); body.bar(flip(a), flip(b), 0.07); }
  for (const [a, b] of car.pipes ?? []) { body.bar(a, b, 0.15); body.bar(flip(a), flip(b), 0.15); }

  for (const [where, lamp] of [[front, car.front], [back, car.back]]) where.bar([-lamp.x, lamp.y, lamp.z], [lamp.x, lamp.y, lamp.z], 0.07);

  const core = pile();
  for (const [a, b] of lines) core.bar(a, b, 0.035);

  // A wheel faces +x: a many-sided drum with a glowing ring and three glowing spokes
  const { r, w } = car.wheels, tyre = new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).toNonIndexed(), rim = pile();
  tyre.computeVertexNormals();
  const on = (angle, far, x) => [x, Math.cos(angle) * far, Math.sin(angle) * far];
  for (const x of [w / 2 + 0.01, -w / 2 - 0.01]) {
    for (let i = 0; i < 18; i++) rim.bar(on(i * Math.PI / 9, r * 0.74, x), on((i + 1) * Math.PI / 9, r * 0.74, x), 0.03);
    for (let i = 0; i < 3; i++) rim.bar(on(i * Math.PI * 2 / 3, r * 0.2, x), on(i * Math.PI * 2 / 3, r * 0.7, x), 0.045);
  }
  tyre.userData.shared = true;
  return built[id] = { body: body.done(), glass: glass.done(), core: core.done(), haze: hazeOf(lines), front: front.done(), back: back.done(), tyre, rim: rim.done() };
}

export function buildBody(id, { reflect }) {
  const car = VEHICLES[id], shape = shapesOf(id), neon = new THREE.Color(car.color), shell = new THREE.Group();
  const solid = (color, roughness, metalness, shine) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: reflect, envMapIntensity: shine });
  const bright = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const edges = bright(neon.clone().lerp(new THREE.Color('#ffffff'), 0.14)), stop = bright('#d8102f'), dark = solid('#0b0e14', 0.55, 0.3, 0.8);
  const add = (to, geometry, material) => to.add(new THREE.Mesh(geometry, material));
  add(shell, shape.body, solid(new THREE.Color('#1b2230').lerp(neon, 0.1), 0.34, 0.65, 1.3));
  add(shell, shape.glass, solid('#05070b', 0.06, 0.9, 1.5));
  add(shell, shape.core, edges);
  add(shell, shape.haze, hazeOn(neon));
  add(shell, shape.front, bright('#f2f8ff'));
  add(shell, shape.back, stop);

  const { x, z, r } = car.wheels;
  const wheels = z.flatMap((along) => [[x, along], [-x, along]]).map(([side, along]) => {
    const w = new THREE.Group(), roll = new THREE.Group();
    w.add(roll);
    w.position.set(side, r, along);
    add(roll, shape.tyre, dark);
    add(roll, shape.rim, edges);
    return { w, roll, front: along === z[0] };
  });
  return {
    shell, wheels, radius: r,
    brake: (on) => stop.color.set(on ? '#ff8a9c' : '#d8102f'),
    lamps: { front: car.front.z, back: car.back.z, y: car.front.y, x: car.front.x },
    tail: { y: car.back.y, x: car.back.x },
  };
}
