// The places to drive: the floor, the arena, the roads, the loose things and the city around them.
// The beach has its own file, beach.js, the swamp has glades.js, and so do the Miami arenas, stages.js.
import * as THREE from '../vendor/three.module.js';
import { KINDS } from './arena.js';
import { HOT, picture, flat } from './paint.js';
import { buildBeach, placer } from './beach.js';
import { buildGlades } from './glades.js';
import { STAGES } from './stages.js';
import { ROAD, WALL_HEIGHT } from './track.js';

function buildFloor(scene) {
  const tile = picture(256, 256, (g, w) => {
    g.fillStyle = '#070c16';
    g.fillRect(0, 0, w, w);
    g.strokeStyle = '#1d6f86';
    for (const [width, alpha] of [[14, 0.12], [7, 0.25], [2.5, 1]]) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.strokeRect(0, 0, w, w);
    }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(80, 80);
  tile.anisotropy = 8;
  scene.add(flat(480, 480, new THREE.MeshBasicMaterial({ map: tile }), 0, 0, 0));
}

// The arena's walls and pillars.
function buildWalls(scene, { walls, round, color }) {
  const face = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#0a1220';
    g.fillRect(0, 0, w, h);
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, color);
    f.addColorStop(0.1, color);
    f.addColorStop(0.16, `${color}55`);
    f.addColorStop(0.6, `${color}00`);
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  const side = new THREE.MeshBasicMaterial({ map: face });
  const cap = new THREE.MeshBasicMaterial({ color });
  placer(scene)(new THREE.BoxGeometry(1, 1, 1), [side, side, cap, cap, side, side], walls.map((w) => ({ x: w.x, y: w.h / 2, z: w.z, turn: w.turn, scale: [w.hx * 2, w.h, w.hz * 2] })));
  if (!round.length) return;

  const hot = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#120a18';
    g.fillRect(0, 0, w, h);
    g.fillStyle = HOT;
    for (const y of [0, 44, 88]) g.fillRect(0, y, w, 10);
  });
  const pillarSide = new THREE.MeshBasicMaterial({ map: hot });
  const pillarCap = new THREE.MeshBasicMaterial({ color: '#2a1022' });
  const ring = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.35, depthWrite: false });
  for (const [x, z, r] of round) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 4, 40), [pillarSide, pillarCap, pillarCap]);
    mesh.position.set(x, 2, z);
    scene.add(mesh);
    const line = new THREE.Mesh(new THREE.RingGeometry(r + 7, r + 7.35, 72), ring);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.02, z);
    scene.add(line);
  }
}

// The road, its walls and the start line, each as one long ribbon along the track.
function buildRoad(scene, track) {
  const n = track.count, { list, color: calmColor } = track;
  // from and to give the two edges of the ribbon, as [metres to the right, height above the road].
  // A height can also be a function of the sample, and then it counts from the ground.
  const ribbon = (from, to, material, tint) => {
    const pos = [], uv = [], idx = [], color = [], c = new THREE.Color();
    // Paint and light on the road lie a bit higher on a ramp, where a bend makes the pieces of road uneven.
    const painted = from[1] > 0.012 && from[1] < 0.03;
    for (let i = 0; i <= n; i++) {
      for (const [k, [side, y]] of [from, to].entries()) {
        const p = track.spot(i, side);
        pos.push(p.x, typeof y === 'function' ? y(i % n) : p.y + y + (painted ? Math.min(1, p.y) * 0.06 : 0), p.z);
        uv.push(i / 2, k);
        c.set(tint ? tint(i % n) : '#ffffff');
        color.push(c.r, c.g, c.b);
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, ...material }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  };

  ribbon([-ROAD - 0.6, 0.012], [ROAD + 0.6, 0.012], { color: '#0b111d' });
  const dash = picture(8, 64, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w / 2, h); });
  dash.wrapS = THREE.RepeatWrapping;
  ribbon([-0.12, 0.018], [0.12, 0.018], { map: dash, color: '#2b6f85', transparent: true, depthWrite: false });

  const face = picture(8, 128, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#ffffff');
    f.addColorStop(0.14, '#ffffff');
    f.addColorStop(0.2, '#5a5a5a');
    f.addColorStop(1, '#0c0c0c');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  face.wrapS = THREE.RepeatWrapping;
  // The outside wall turns pink where the road bends hard, so you can read a corner early.
  const warn = (side) => (i) => {
    const a = list[(i - 4 + n) % n], b = list[(i + 4) % n];
    const bend = a.tx * b.tz - a.tz * b.tx;
    return bend * -side > 0.42 ? HOT : calmColor;
  };
  for (const side of [-1, 1]) {
    ribbon([side * ROAD, 0], [side * ROAD, WALL_HEIGHT], { map: face }, warn(side));
    ribbon([side * ROAD, WALL_HEIGHT], [side * (ROAD + 0.5), WALL_HEIGHT], {}, warn(side));
    ribbon([side * (ROAD - 0.9), 0.02], [side * ROAD, 0.02], { transparent: true, opacity: 0.16, depthWrite: false }, warn(side));
  }

  // Light that hangs in the air over the walls and spills on the road.
  const haze = picture(8, 64, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#000000');
    f.addColorStop(1, '#ffffff');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  haze.wrapS = THREE.RepeatWrapping;
  const air = { map: haze, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  for (const side of [-1, 1]) {
    ribbon([side * (ROAD + 0.25), WALL_HEIGHT], [side * (ROAD + 0.25), WALL_HEIGHT + 1.7], { ...air, opacity: 0.32 }, warn(side));
    ribbon([side * ROAD, 0.016], [side * (ROAD - 5), 0.016], { ...air, opacity: 0.22 }, warn(side));
  }

  if (track.bridge) buildBridge(scene, track, ribbon, face);

  const at = list[0], line = new THREE.Group();
  const flag = picture(256, 32, (g, w, h) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#0b111d' : '#eafcff';
      g.fillRect((x * w) / 16, (y * h) / 2, w / 16, h / 2);
    }
  });
  const check = new THREE.MeshBasicMaterial({ map: flag });
  const floor = flat(ROAD * 2, 2.2, check, 0, 0.024, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD * 2 + 2, 1.1, 0.3), check);
  beam.position.y = 7;
  line.add(floor, beam);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 0.4), new THREE.MeshBasicMaterial({ color: calmColor }));
    post.position.set(side * (ROAD + 0.8), 3.75, 0);
    line.add(post);
  }
  line.position.set(at.x, at.y, at.z);
  line.rotation.y = Math.atan2(at.tx, at.tz);
  scene.add(line);
}

// What holds the bridge up: solid ramps, a deck you can drive under, and pillars beside the lower road.
function buildBridge(scene, track, ribbon, face) {
  const { list, color } = track, OPEN = 4.5; // from this height on there is air below
  const bottom = (i) => (list[i].y > OPEN ? list[i].y - 0.9 : 0);
  const dim = `#${new THREE.Color(color).multiplyScalar(0.55).getHexString()}`;
  for (const side of [-1, 1]) ribbon([side * (ROAD + 0.5), bottom], [side * (ROAD + 0.5), (i) => list[i].y + (list[i].y ? WALL_HEIGHT : 0)], { map: face }, () => dim);
  ribbon([-ROAD - 0.5, bottom], [ROAD + 0.5, bottom], { color: '#0d0a16' });
  const pillar = new THREE.BoxGeometry(1, 1, 1), stone = new THREE.MeshBasicMaterial({ color: '#1a1426' }), lit = new THREE.MeshBasicMaterial({ color });
  const below = list.filter((p) => p.deck === 2);
  list.forEach((p, i) => {
    if (i % 5 || p.y <= OPEN) return;
    for (const side of [-1, 1]) {
      const at = track.spot(i, side * (ROAD - 0.6)), high = bottom(i);
      if (below.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < ROAD + 2)) continue;
      for (const [material, wide] of [[stone, 1.2], [lit, 0.2]]) {
        const post = new THREE.Mesh(pillar, material);
        post.scale.set(wide, high, wide);
        post.position.set(at.x - p.tz * side * (wide < 1 ? 0.62 : 0), high / 2, at.z + p.tx * side * (wide < 1 ? 0.62 : 0));
        scene.add(post);
      }
    }
  });
}

// A dark face with a glowing rim. The glow is painted, which costs phones nothing.
const rim = (color) => picture(128, 128, (g, w) => {
  g.fillStyle = '#0a101c';
  g.fillRect(0, 0, w, w);
  g.strokeStyle = color;
  for (const [width, alpha] of [[34, 0.1], [22, 0.18], [12, 0.45], [6, 1]]) {
    g.globalAlpha = alpha;
    g.lineWidth = width;
    g.strokeRect(0, 0, w, w);
  }
});

// The crates, barrels and blocks. The function it returns moves them to where the physics has them.
export function buildThings(scene, things) {
  const groups = [];
  for (const [name, kind] of Object.entries(KINDS)) {
    const list = things.filter((t) => t.kind === name);
    if (!list.length) continue;
    const [x, y, z] = kind.size;
    const shape = kind.round ? new THREE.CylinderGeometry(x, x, y * 2, 18) : new THREE.BoxGeometry(x * 2, y * 2, z * 2);
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ map: rim(kind.color) }), list.length);
    mesh.frustumCulled = false;
    scene.add(mesh);
    groups.push({ mesh, list, name });
  }
  const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), q = new THREE.Quaternion();
  return (from = things) => {
    for (const { mesh, list, name } of groups) {
      (from === things ? list : from.filter((t) => t.kind === name)).forEach(({ body }, i) => {
        mesh.setMatrixAt(i, m.compose(at.copy(body.translation()), q.copy(body.rotation()), one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

// A city at night all around, with the last light of the day behind it.
function buildCity(scene) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const skyline = picture(2048, 256, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#05080f');
    f.addColorStop(0.55, '#170d2c');
    f.addColorStop(0.82, '#4a1450');
    f.addColorStop(1, '#a02a5c');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    for (const [shade, low, high] of [['#160f2a', 50, 150], ['#0a0b18', 20, 100]]) {
      for (let x = 0; x < w;) {
        const wide = 18 + rnd() * 34, tall = low + rnd() ** 2 * (high - low), top = h - tall;
        g.fillStyle = shade;
        g.fillRect(x, top, wide, tall);
        const color = ['#28f0e0', '#ff3d7f', '#ffcf7a', '#8fb7ff'][Math.floor(rnd() * 4)];
        g.fillStyle = color;
        for (let a = x + 4; a < x + wide - 4; a += 5) for (let b = top + 6; b < h - 4; b += 7) {
          if (rnd() < 0.24) { g.globalAlpha = 0.25 + rnd() * 0.5; g.fillRect(a, b, 2, 3); }
        }
        g.globalAlpha = 0.9;
        if (rnd() < 0.35) g.fillRect(x, top, wide, 1.5);
        g.globalAlpha = 1;
        x += wide + rnd() * 10;
      }
    }
  });
  skyline.wrapS = THREE.RepeatWrapping;
  skyline.repeat.set(2, 1);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(230, 230, 46, 48, 1, true), new THREE.MeshBasicMaterial({ map: skyline, side: THREE.BackSide, fog: false, depthWrite: false }));
  city.position.y = 22;
  city.renderOrder = -1;
  scene.add(city);
  return city;
}

// Builds everything that stands around in a place. Returns a function that keeps the far things around you.
export function buildPlace(stage, sim) {
  if (sim.track) buildRoad(stage, sim.track);
  if (sim.track?.look === 'beach') return buildBeach(stage, sim.track);
  if (sim.track?.look === 'glades') return buildGlades(stage, sim.track);
  if (STAGES[sim.arena?.look]) return STAGES[sim.arena.look](stage, sim.arena);
  if (sim.arena) buildWalls(stage, sim.arena);
  buildFloor(stage);
  const city = buildCity(stage);
  return ({ x, z }) => { city.position.x = x; city.position.z = z; };
}
