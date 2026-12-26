// The five cars you can see. They all drive the same: this file is only about looks.
// The files are made by tools/pack-car.mjs. Who made the models: cars/CREDITS.md.
import * as THREE from '../vendor/three.module.js';

export const CARS = [
  { id: 'supercar', name: 'Supercar' },
  { id: 'muscle', name: 'Muscle car' },
  { id: 'rally', name: 'Rally car' },
  { id: 'suv', name: 'SUV' },
  { id: 'sedan', name: 'Sedan' },
];
// Yours first, then the others in turn for the computer drivers.
export const lineup = (mine, count) => {
  const from = Math.max(0, CARS.findIndex((c) => c.id === mine));
  return Array.from({ length: count }, (_, i) => CARS[(from + i) % CARS.length].id);
};

const LENGTH = 4.4; // the longest a car may look, to match the shape that bumps into things
const shapes = {};

async function loadShape(id) {
  const reply = await fetch(`cars/${id}.bin`);
  if (!reply.ok) throw new Error(`Could not load cars/${id}.bin`);
  const file = await reply.arrayBuffer(), size = new DataView(file).getUint32(0, true), data = 4 + size;
  const { wheels, parts } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)));
  const geometry = {};
  let front = 0, back = 0;
  for (const [name, p] of Object.entries(parts)) {
    const g = geometry[name] = new THREE.BufferGeometry();
    const place = new THREE.InterleavedBuffer(new Int16Array(file, data + p.position, p.points * 4), 4);
    const normal = new THREE.InterleavedBuffer(new Int8Array(file, data + p.normal, p.points * 4), 4);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(place, 3, 0, true));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(normal, 3, 0, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(file, data + p.index, p.corners), 1));
    g.userData = { size: p.size, shared: true };
    g.computeBoundingBox();
    if (name === 'paint' || name === 'trim') {
      front = Math.max(front, g.boundingBox.max.z * p.size);
      back = Math.min(back, g.boundingBox.min.z * p.size);
    }
  }
  // Put the middle of the wheels in the middle of the car, where the driving expects it.
  const at = Object.values(wheels), middle = at.reduce((sum, w) => sum + w[2], 0) / at.length;
  const radius = geometry.tyre.boundingBox.max.y * geometry.tyre.userData.size;
  shapes[id] = { geometry, wheels: at, middle, radius, scale: Math.min(1, LENGTH / (front - back)), front, back };
}
export const loadCars = () => Promise.all(CARS.map(({ id }) => loadShape(id)));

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

const metal = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Two broad stripes over the car and a light flank, worked out from where a point is on the body.
function livery(material, second) {
  second = new THREE.Color(second);
  material.onBeforeCompile = (s) => {
    s.uniforms.second = { value: second };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nuniform vec3 second;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float side = abs(vBody.x), edge = fwidth(side), slope = vBody.y + vBody.z * 0.22, soft = fwidth(slope);
        float stripes = smoothstep(0.035 - edge, 0.035, side) * (1.0 - smoothstep(0.12, 0.12 + edge, side));
        float flank = 1.0 - smoothstep(0.21, 0.21 + soft, slope);
        diffuseColor.rgb = mix(diffuseColor.rgb, second, max(stripes * step(0.2, slope), flank));`);
  };
  material.customProgramCacheKey = () => 'livery';
  return material;
}

// paint: the colour of the body. light: true when that is a pale one, so stripes need a strong colour.
export function buildBody(id, { paint, light, reflect }) {
  const { geometry, wheels: at, middle, radius, scale, front, back } = shapes[id];
  const shell = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(scale);
  body.position.z = -middle * scale;
  shell.add(body);

  const looks = {
    paint: Object.assign(metal(paint, 0.24, 0.55), { side: THREE.DoubleSide }), // so nothing shines through the door gaps
    trim: metal('#0b0e14', 0.5, 0.2),
    glass: metal('#04070c', 0.06, 0.6),
    chrome: metal('#c9d3de', 0.16, 1),
    head: new THREE.MeshBasicMaterial({ color: '#eaf6ff' }),
    tail: new THREE.MeshBasicMaterial({ color: '#a80f2c' }),
    rim: metal('#b9c4d2', 0.25, 0.95),
    tyre: metal('#101319', 0.75, 0),
  };
  for (const m of Object.values(looks)) if (m.isMeshStandardMaterial) { m.envMap = reflect; m.envMapIntensity = 1.1; }
  if (id === 'rally') { livery(looks.paint, light ? '#d3123f' : '#e6edf5'); looks.rim.color.set('#e9eef5'); }

  const part = (name, into) => {
    if (!geometry[name]) return;
    const mesh = new THREE.Mesh(geometry[name], looks[name]);
    mesh.scale.setScalar(geometry[name].userData.size);
    into.add(mesh);
  };
  for (const name of ['paint', 'trim', 'glass', 'chrome', 'head', 'tail']) part(name, body);

  if (id === 'rally') {
    const add = (g, look, x, y, z) => { const m = new THREE.Mesh(g, look); m.position.set(x, y, z); body.add(m); return m; };
    const lamp = new THREE.CylinderGeometry(0.105, 0.085, 0.09, 20).rotateX(Math.PI / 2), lens = new THREE.CircleGeometry(0.09, 20);
    for (const x of [-0.42, -0.15, 0.15, 0.42]) { add(lamp, looks.trim, x, 0.76, 1.8); add(lens, looks.head, x, 0.76, 1.85); }
    add(new THREE.BoxGeometry(1.1, 0.035, 0.05), looks.trim, 0, 0.655, 1.78);
    add(new THREE.BoxGeometry(1.5, 0.035, 0.34), looks.trim, 0, 1.6, -1.8).rotation.x = 0.14;
    for (const x of [-0.75, 0.75]) add(new THREE.BoxGeometry(0.03, 0.14, 0.36), looks.paint, x, 1.59, -1.8);
    for (const x of [-0.45, 0.45]) add(new THREE.BoxGeometry(0.04, 0.24, 0.16), looks.trim, x, 1.49, -1.74);
    for (const x of [-0.8, 0.8]) for (const z of [0.86, -1.72]) add(new THREE.BoxGeometry(0.26, 0.3, 0.02), looks.trim, x, 0.24, z);
  }

  const wheels = at.map(([x, y, z]) => {
    const w = new THREE.Group(), roll = new THREE.Group(), side = new THREE.Group();
    part('rim', side);
    part('tyre', side);
    if (x < 0) side.rotation.y = Math.PI; // one wheel is stored, facing left
    roll.add(side);
    w.add(roll);
    w.scale.setScalar(scale);
    w.position.set(x * scale, radius * scale, (z - middle) * scale);
    return { w, roll, front: z > middle };
  });
  return {
    shell, wheels, looks, radius: radius * scale,
    lamps: { front: (front - middle) * scale, back: (back - middle) * scale, y: { supercar: 0.62, muscle: 0.68, rally: 0.7, suv: 0.82, sedan: 0.66 }[id] * scale },
    tail: { supercar: 0.96, muscle: 0.83, rally: 0.88, suv: 0.98, sedan: 0.9 }[id] * scale,
  };
}
