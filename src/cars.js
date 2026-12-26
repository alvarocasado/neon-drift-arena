// The five cars you can see. They all drive the same: this file is only about looks.
// lampY, tailY: how high the lights are, in metres.
// The files are made by tools/pack-car.mjs. Who made the models: cars/CREDITS.md.
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const CARS = [
  { id: 'supercar', name: 'Supercar', lampY: 0.62, tailY: 0.68 },
  { id: 'muscle', name: 'Muscle car', lampY: 0.62, tailY: 0.75 },
  { id: 'rally', name: 'Rally car', lampY: 0.75, tailY: 0.72 },
  { id: 'suv', name: 'SUV', lampY: 1.35, tailY: 1.15 },
  { id: 'sedan', name: 'Sedan', lampY: 0.7, tailY: 0.78 },
];
// Yours first, then the others in turn for the computer drivers.
export const lineup = (mine, count) => {
  const from = Math.max(0, CARS.findIndex((c) => c.id === mine));
  return Array.from({ length: count }, (_, i) => CARS[(from + i) % CARS.length].id);
};

const LENGTH = 4.4; // the longest a car may look, to match the shape that bumps into things
const shapes = {};

// The pieces in a file are named after what they are: paint, tint, glow, glass, head, tail, plain,
// and wheelFL, wheelFR, wheelRL, wheelRR. The bottom of the tyres is at height 0.
async function loadShape(id, loader) {
  const { scene } = await loader.loadAsync(`cars/${id}.glb`);
  const box = new THREE.Box3().setFromObject(scene), pieces = [], at = {};
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const [, kind, which] = o.name.match(/^(wheel|[a-z]+)(FL|FR|RL|RR)?/);
    if (which) at[which] = o.position.clone();
    o.geometry.userData.shared = true;
    for (const map of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[map]) { o.material[map].anisotropy = 4; o.material[map].userData.shared = true; }
    if (id === 'suv' && which) o.material.color.setScalar(0.55); // its tyres are pale with dust in the file
    pieces.push({ kind, which, geometry: o.geometry, material: o.material, position: o.position, scale: o.scale });
  });
  // Put the middle of the wheels in the middle of the car, where the driving expects it.
  const middle = (at.FL.z + at.RL.z) / 2, scale = Math.min(1, LENGTH / (box.max.z - box.min.z));
  shapes[id] = { pieces, at, middle, scale, front: box.max.z, back: box.min.z };
}
export function loadCars() {
  const loader = new GLTFLoader();
  return Promise.all(CARS.map(({ id }) => loadShape(id, loader)));
}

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

// The rally car's stickers, painted on a picture of its side and laid over the body from the left
// and the right. The number is ours; there are no real sponsors.
let stickers;
function drawStickers() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 384;
  // Bands that sweep up from the front wheel to the back of the roof. x runs from nose to tail.
  const band = (color, low, high) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 268 - low); g.bezierCurveTo(330, 262 - low, 560, 236 - low, 1024, 60 - low * 1.5);
    g.lineTo(1024, 60 - high * 1.5); g.bezierCurveTo(560, 236 - high, 330, 262 - high, 0, 268 - high);
    g.fill();
  };
  band('#0d2350', -46, 0);
  band('#c3122b', 6, 26);
  band('#0d2350', 32, 38);
  g.fillStyle = '#f4f6f8';
  g.beginPath(); g.roundRect(452, 158, 104, 100, 10); g.fill();
  g.fillStyle = '#10141c';
  g.font = '900 92px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('7', 504, 212);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;
  return t;
}
// For pictures that hold the body paint too: where the picture is see-through, the car's own paint
// shows, clean and varnished. The red lamps in the picture shine with "glow".
function overPaint(material, paint, glow) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { paint: { value: new THREE.Color(paint) }, glow });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 paint;\nuniform float glow;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float painted = 1.0 - diffuseColor.a;
        vec3 lamp = diffuseColor.rgb * diffuseColor.a * smoothstep(0.1, 0.3, diffuseColor.r - 3.0 * max(diffuseColor.g, diffuseColor.b));
        diffuseColor = vec4(mix(diffuseColor.rgb, paint, painted), 1.0);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, painted);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.5, painted);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp * glow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= painted;');
  };
  material.customProgramCacheKey = () => 'overPaint';
}
function livery(material, { position, scale }, front, back) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { stickers: { value: stickers ??= drawStickers() }, at: { value: position }, size: { value: scale }, ends: { value: new THREE.Vector2(front, back) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nvarying vec3 vFace;\nuniform vec3 at;\nuniform vec3 size;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position * size + at;\nvFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nvarying vec3 vFace;\nuniform sampler2D stickers;\nuniform vec2 ends;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 face = abs(normalize(vFace));
        float along = (ends.x - vBody.z) / (ends.x - ends.y);
        // the picture is seen from the car's left; on the right, only the number is turned back
        float u = vBody.x < 0.0 && abs(along - 0.492) < 0.051 ? 0.984 - along : along;
        vec4 side = texture2D(stickers, vec2(u, vBody.y / 1.5));
        float x = abs(vBody.x), soft = fwidth(x);
        float bonnet = smoothstep(0.1 - soft, 0.1, x) * (1.0 - smoothstep(0.24, 0.24 + soft, x));
        diffuseColor.rgb = mix(diffuseColor.rgb, side.rgb, side.a * step(0.55, face.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.53, 0.006, 0.024), bonnet * step(0.6, face.y) * step(along, 0.72));`);
  };
  material.customProgramCacheKey = () => 'livery';
}

// paint: the colour of the body.
export function buildBody(id, { paint, reflect }) {
  const { pieces, at, middle, scale, front, back } = shapes[id], { lampY, tailY } = CARS.find((c) => c.id === id);
  const shell = new THREE.Group(), body = new THREE.Group(), made = new Map(), stops = [], glow = { value: 1 };
  body.scale.setScalar(scale);
  body.position.z = -middle * scale;
  shell.add(body);

  // Car paint: colour with a little metal in it, under a layer of clear varnish.
  const varnish = () => new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.5, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.04 });
  const look = ({ kind, material: from, position, scale: size }) => {
    const key = kind === 'paint' ? kind : from.uuid;
    if (made.has(key)) return made.get(key);
    let m;
    if (kind === 'paint') {
      m = varnish();
      m.aoMap = from.aoMap;
      if (id === 'rally') livery(m, { position, scale: size }, front, back);
    } else if (kind === 'tint' || kind === 'glow') {
      m = varnish();
      const { map, normalMap, roughnessMap, metalnessMap, aoMap } = from;
      Object.assign(m, { color: new THREE.Color('#ffffff'), map, normalMap, roughnessMap, metalnessMap, aoMap, roughness: from.roughness, metalness: from.metalness });
      overPaint(m, paint, glow);
    } else {
      m = from.clone();
      if (kind === 'glass') Object.assign(m, { color: new THREE.Color('#0a1016'), roughness: 0.03, metalness: 0.2, opacity: 0.55, transparent: true, depthWrite: false });
      if (kind === 'head') Object.assign(m, { emissive: new THREE.Color('#dcebff'), emissiveMap: m.map, emissiveIntensity: 0.9 });
      if (kind === 'tail') { Object.assign(m, { emissive: new THREE.Color('#ff1430'), emissiveMap: m.map }); stops.push(m); }
    }
    m.envMap = reflect;
    m.envMapIntensity = kind === 'wheel' ? 2.4 : 1.1; // wheels sit in the dark and would hardly show
    made.set(key, m);
    return m;
  };
  const wheels = Object.entries(at).map(([which, p]) => {
    const w = new THREE.Group(), roll = new THREE.Group();
    w.add(roll);
    w.scale.setScalar(scale);
    w.position.set(p.x * scale, p.y * scale, (p.z - middle) * scale);
    return { w, roll, which, front: which[0] === 'F' };
  });
  for (const piece of pieces) {
    const mesh = new THREE.Mesh(piece.geometry, look(piece)), { which } = piece;
    mesh.scale.copy(piece.scale);
    if (which) wheels.find((w) => w.which === which).roll.add(mesh);
    else { mesh.position.copy(piece.position); body.add(mesh); }
  }
  return {
    shell, wheels, radius: at.RL.y * scale,
    brake: (on) => { for (const m of stops) m.emissiveIntensity = on ? 2.2 : 0.7; glow.value = on ? 5 : 1.6; },
    lamps: { front: (front - middle) * scale, back: (back - middle) * scale, y: lampY * scale },
    tail: tailY * scale,
  };
}
