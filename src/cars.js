// Builds the vehicles from the points in vehicles.js, with their lights, flames and shield.
import * as THREE from '../vendor/three.module.js';
import { CYAN, AMBER, RED, dot, flat, halo, light } from './paint.js';
import { VEHICLES } from './vehicles.js';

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

  // A wheel faces +x: a many-sided drum with a glowing ring and five glowing spokes
  const { r, w } = car.wheels, tyre = new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).toNonIndexed(), rim = pile();
  tyre.computeVertexNormals();
  const on = (angle, far, x) => [x, Math.cos(angle) * far, Math.sin(angle) * far];
  for (const x of [w / 2 + 0.01, -w / 2 - 0.01]) {
    for (let i = 0; i < 18; i++) rim.bar(on(i * Math.PI / 9, r * 0.74, x), on((i + 1) * Math.PI / 9, r * 0.74, x), 0.03);
    for (let i = 0; i < 5; i++) rim.bar(on(i * Math.PI * 2 / 5, r * 0.2, x), on(i * Math.PI * 2 / 5, r * 0.7, x), 0.045);
  }
  tyre.userData.shared = true;
  return built[id] = { body: body.done(), glass: glass.done(), core: core.done(), haze: hazeOf(lines), front: front.done(), back: back.done(), tyre, rim: rim.done() };
}

// The vehicle itself, without the lights around it.
function buildBody(id, reflect, color) {
  const car = VEHICLES[id], shape = shapesOf(id), neon = new THREE.Color(color), shell = new THREE.Group();
  const solid = (color, roughness, metalness, shine) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: reflect, envMapIntensity: shine });
  const bright = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const edges = bright(neon), stop = bright('#d8102f'), dark = solid('#0b0e14', 0.55, 0.3, 0.8);
  const metal = solid('#1b2230', 0.34, 0.65, 1.3), haze = hazeOn(neon), white = new THREE.Color('#ffffff');
  const add = (to, geometry, material) => to.add(new THREE.Mesh(geometry, material));
  add(shell, shape.body, metal);
  add(shell, shape.glass, solid('#05070b', 0.06, 0.9, 1.5));
  add(shell, shape.core, edges);
  add(shell, shape.haze, haze);
  add(shell, shape.front, bright('#f2f8ff'));
  add(shell, shape.back, stop);

  // Give it another colour. The haze shares neon itself.
  const paint = (color) => {
    neon.set(color);
    metal.color.set('#1b2230').lerp(neon, 0.1);
    edges.color.copy(neon).lerp(white, 0.14);
  };
  paint(color);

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
    shell, wheels, paint, radius: r,
    brake: (on) => stop.color.set(on ? '#ff8a9c' : '#d8102f'),
    lamps: { front: car.front.z, back: car.back.z, y: car.front.y, x: car.front.x },
    tail: { y: car.back.y, x: car.back.x },
  };
}

// The car of the ghost: the vehicle in pale light, which you can see and drive through.
export function buildGhost(id, reflect) {
  const { car, wheels, radius } = buildCar(id, reflect, '#a994ff'), all = new Map(), hazes = new Map();
  car.traverse(({ material }) => {
    if (!material) return;
    if (material.isShaderMaterial) return hazes.set(material.uniforms.color.value, material.uniforms.color.value.clone());
    all.set(material, material.opacity * 0.4);
    Object.assign(material, { transparent: true, depthWrite: false });
  });
  return {
    car, wheels, radius,
    // From 1 for all of it to 0 for nothing
    fade(share) {
      for (const [material, opacity] of all) material.opacity = opacity * share;
      for (const [color, full] of hazes) color.copy(full).multiplyScalar(share);
    },
  };
}

// A whole car, ready to drive: the vehicle, its glow and shadow on the road, flames and shield.
export function buildCar(id, reflect, color = VEHICLES[id].color) {
  const car = new THREE.Group();
  car.rotation.order = 'YXZ'; // turn first, then tip up or down a ramp
  const { shell, wheels, brake, paint, radius, lamps, tail } = buildBody(id, reflect, color);
  car.add(shell, ...wheels.map(({ w }) => w));

  const pool = (w, l, material, z, y = 0.04) => {
    const mesh = flat(w, l, material, 0, y, z);
    car.add(mesh);
    return mesh;
  };
  const under = pool(4.8, 7.4, light(color, 0.75, { map: dot }), 0).material; // neon under the car
  // and the car's own shadow on top of that, so it stands on the road
  pool(3, 6, new THREE.MeshBasicMaterial({ map: dot, color: '#000000', transparent: true, opacity: 0.95, depthWrite: false }), 0, 0.05).renderOrder = 1;
  pool(5.5, 13, light('#cfe6ff', 0.2, { map: dot }), lamps.front + 5.4); // headlights on the road

  const lamp = (color, x, y, z, w, h, opacity) => {
    const glow = halo(color, opacity);
    glow.position.set(x, y, z);
    glow.scale.set(w, h, 1);
    shell.add(glow);
    return glow.material;
  };
  for (const x of [-lamps.x, lamps.x]) lamp('#dcefff', x, lamps.y, lamps.front - 0.05, 0.8, 0.8, 0.5);
  const stop = [-tail.x, tail.x].map((x) => lamp(RED, x, tail.y, lamps.back - 0.05, 1.3, 0.8, 0.45));

  // Two flames that show while boosting
  const flames = new THREE.Group(), fire = new THREE.ConeGeometry(0.24, 2.4, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.2);
  for (const x of [-0.45, 0.45]) {
    const flame = new THREE.Mesh(fire, light(AMBER, 0.85, { side: THREE.DoubleSide }));
    flame.position.set(x, 0.5, -2.1);
    flames.add(flame);
  }
  flames.visible = false;
  car.add(flames);

  const shield = new THREE.Mesh(new THREE.SphereGeometry(2.7, 24, 12), light(CYAN, 0.16));
  const edge = new THREE.Mesh(new THREE.RingGeometry(2.62, 2.8, 48), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.1;
  shield.scale.y = 0.7;
  const bubble = new THREE.Group();
  bubble.add(shield, edge);
  bubble.visible = false;
  car.add(bubble);

  return {
    car, shell, wheels, radius, lamps, tail, flames, bubble,
    paint(next) { paint(next); under.color.set(next); },
    brake(on) {
      brake(on);
      for (const glow of stop) glow.opacity = on ? 1 : 0.45;
    },
  };
}
