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
    if (name.startsWith('paint') || name === 'trim') {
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

// The second body colour (on a pale car, on a bright car), the third, and the wheels.
const COLOURS = {
  rally: { second: ['#12161d', '#12161d'], third: '#c4102e', wheel: '#c9ced6', lens: '#0a0f16' },
  suv: { second: ['#0b0e14', '#0b0e14'], wheel: '#59626d' },
};

const metal = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// paint: the colour of the body. light: true when that is a pale one, so the second colour is a strong one.
export function buildBody(id, { paint, light, reflect }) {
  const { geometry, wheels: at, middle, radius, scale, front, back } = shapes[id];
  const shell = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(scale);
  body.position.z = -middle * scale;
  shell.add(body);

  const { second, third, wheel, lens } = COLOURS[id] ?? {};
  const looks = {
    paint: Object.assign(metal(paint, 0.24, 0.55), { side: THREE.DoubleSide }), // so nothing shines through the door gaps
    paint2: metal(second?.[light ? 0 : 1] ?? '#0b0e14', 0.24, 0.4),
    paint3: metal(third ?? '#0b0e14', 0.3, 0.3),
    trim: metal('#0b0e14', 0.5, 0.2),
    glass: metal('#04070c', 0.06, 0.6),
    chrome: metal('#c9d3de', 0.16, 1),
    head: new THREE.MeshBasicMaterial({ color: '#eaf6ff' }),
    tail: new THREE.MeshBasicMaterial({ color: '#a80f2c' }),
    lens: metal(lens ?? '#aebccb', 0.08, 0.7),
    red: Object.assign(metal('#5c0614', 0.08, 0.2), { emissive: new THREE.Color('#30020a') }),
    rim: metal(wheel ?? '#b9c4d2', 0.25, 0.95),
    tyre: metal('#101319', 0.75, 0),
  };
  for (const m of Object.values(looks)) if (m.isMeshStandardMaterial) { m.envMap = reflect; m.envMapIntensity = 1.1; }

  const part = (name, into) => {
    if (!geometry[name]) return;
    const mesh = new THREE.Mesh(geometry[name], looks[name]);
    mesh.scale.setScalar(geometry[name].userData.size);
    into.add(mesh);
  };
  for (const name of ['paint', 'paint2', 'paint3', 'trim', 'glass', 'chrome', 'head', 'lens', 'tail', 'red']) part(name, body);

  if (id === 'rally') {
    // Two small lights in each dark headlamp
    const lamp = new THREE.CircleGeometry(0.036, 20);
    for (const x of [0.53, 0.64]) for (const side of [-1, 1]) {
      const m = new THREE.Mesh(lamp, looks.head);
      m.position.set(x * side, 0.62, 1.972);
      m.rotation.x = -0.5;
      body.add(m);
    }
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
    lamps: { front: (front - middle) * scale, back: (back - middle) * scale, y: { supercar: 0.62, muscle: 0.68, rally: 0.62, suv: 0.88, sedan: 0.66 }[id] * scale },
    tail: { supercar: 0.96, muscle: 0.83, rally: 0.8, suv: 1.0, sedan: 0.9 }[id] * scale,
  };
}
