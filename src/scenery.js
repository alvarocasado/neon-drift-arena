// Everything around the cars: the floor, both places to drive, the loose things and the city.
import * as THREE from '../vendor/three.module.js';
import { PILLARS, KINDS, walls } from './arena.js';
import { NIGHT, CYAN, HOT, picture, flat } from './paint.js';
import { TRACK, ROAD, WALL_HEIGHT } from './track.js';

export function buildFloor(scene) {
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
export function buildWalls(scene) {
  const face = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#0a1220';
    g.fillRect(0, 0, w, h);
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#28f0e0');
    f.addColorStop(0.1, '#28f0e0');
    f.addColorStop(0.16, '#28f0e055');
    f.addColorStop(0.6, '#28f0e000');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
  });
  const side = new THREE.MeshBasicMaterial({ map: face });
  const cap = new THREE.MeshBasicMaterial({ color: CYAN });
  for (const w of walls()) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.hx * 2, w.h, w.hz * 2), [side, side, cap, cap, side, side]);
    mesh.position.set(w.x, w.h / 2, w.z);
    mesh.rotation.y = w.turn;
    scene.add(mesh);
  }

  const hot = picture(64, 128, (g, w, h) => {
    g.fillStyle = '#120a18';
    g.fillRect(0, 0, w, h);
    g.fillStyle = HOT;
    for (const y of [0, 44, 88]) g.fillRect(0, y, w, 10);
  });
  const pillarSide = new THREE.MeshBasicMaterial({ map: hot });
  const pillarCap = new THREE.MeshBasicMaterial({ color: '#2a1022' });
  const ring = new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.35, depthWrite: false });
  for (const p of PILLARS) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 4, 40), [pillarSide, pillarCap, pillarCap]);
    mesh.position.set(p.x, 2, p.z);
    scene.add(mesh);
    const line = new THREE.Mesh(new THREE.RingGeometry(p.r + 7, p.r + 7.35, 72), ring);
    line.rotation.x = -Math.PI / 2;
    line.position.set(p.x, 0.02, p.z);
    scene.add(line);
  }
}

// The road, its walls and the start line, each as one long ribbon along the track.
export function buildRoad(scene) {
  const n = TRACK.count;
  // from and to give the two edges of the ribbon at sample i, as [metres to the right, height]
  const ribbon = (from, to, material, tint) => {
    const pos = [], uv = [], idx = [], color = [], c = new THREE.Color();
    for (let i = 0; i <= n; i++) {
      for (const [k, [side, y]] of [from, to].entries()) {
        const p = TRACK.spot(i, side);
        pos.push(p.x, y, p.z);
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
    const a = TRACK.list[(i - 4 + n) % n], b = TRACK.list[(i + 4) % n];
    const bend = a.tx * b.tz - a.tz * b.tx;
    return bend * -side > 0.42 ? HOT : CYAN;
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

  const at = TRACK.list[0], line = new THREE.Group();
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
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.5, 0.4), new THREE.MeshBasicMaterial({ color: CYAN }));
    post.position.set(side * (ROAD + 0.8), 3.75, 0);
    line.add(post);
  }
  line.position.set(at.x, 0, at.z);
  line.rotation.y = Math.atan2(at.tx, at.tz);
  scene.add(line);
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
    groups.push({ mesh, list });
  }
  const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), q = new THREE.Quaternion();
  return () => {
    for (const { mesh, list } of groups) {
      list.forEach(({ body }, i) => {
        mesh.setMatrixAt(i, m.compose(at.copy(body.translation()), q.copy(body.rotation()), one));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

// A city at night all around, with the last light of the day behind it.
export function buildCity(scene) {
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
