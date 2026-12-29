// What car football adds to the stadium: the goals, the ball, and an arrow by your car that points to it.
import * as THREE from '../vendor/three.module.js';
import { BALL, GOAL, TEAMS } from './football.js';
import { dot, flat, halo, light, picture } from './paint.js';

const GOLD = '#ffe08a';

function buildGoals(stage, { wide }) {
  const net = picture(64, 64, (g, w) => {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.strokeRect(0, 0, w, w);
  });
  net.wrapS = net.wrapT = THREE.RepeatWrapping;
  const { half, high, deep } = GOAL;
  TEAMS.forEach(({ color }, team) => {
    const goal = new THREE.Group(), bright = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const bar = (w, h, d, x, y, z) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bright);
      mesh.position.set(x, y, z);
      goal.add(mesh);
    };
    // Built for the goal at +x, and turned round for the other.
    for (const z of [-half - 0.5, half + 0.5]) { bar(0.8, high + 0.5, 1, 0, high / 2 + 0.25, z); bar(0.2, 0.2, 1, deep, 0.1, z); bar(deep, 0.2, 0.2, deep / 2, high, z); bar(0.2, high, 0.2, deep, high / 2, z); }
    bar(0.8, 0.8, half * 2 + 2, 0, high + 0.4, 0);
    bar(0.2, 0.2, half * 2, deep, high, 0);
    const mesh = (w, h, place) => {
      const map = net.clone();
      map.repeat.set(w / 1.2, h / 1.2);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), light(color, 0.3, { map, side: THREE.DoubleSide }));
      place(sheet);
      goal.add(sheet);
    };
    mesh(half * 2, high, (m) => { m.position.set(deep, high / 2, 0); m.rotation.y = Math.PI / 2; });
    mesh(deep, half * 2, (m) => { m.position.set(deep / 2, high, 0); m.rotation.x = Math.PI / 2; });
    for (const side of [-1, 1]) mesh(deep, high, (m) => m.position.set(deep / 2, high / 2, side * half));
    goal.add(flat(deep, half * 2, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.25) }), deep / 2, 0.03, 0));
    goal.add(flat(34, half * 4, light(color, 0.4, { map: dot }), -2, 0.035, 0));
    goal.position.x = team ? wide : -wide;
    goal.rotation.y = team ? 0 : Math.PI;
    stage.add(goal);
  });
}

// The classic ball: dark patches round the twelve corners of an icosahedron, and seams halfway between them.
function skin() {
  const corners = [], phi = (1 + Math.sqrt(5)) / 2, size = Math.hypot(1, phi);
  for (const a of [-1, 1]) for (const b of [-phi, phi]) corners.push([0, a, b], [a, b, 0], [b, 0, a]);
  return picture(512, 256, (g, w, h) => {
    const image = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const up = Math.PI * (y / h), round = 2 * Math.PI * (x / w), px = Math.sin(up) * Math.cos(round), py = Math.cos(up), pz = Math.sin(up) * Math.sin(round);
      let near = -1, next = -1;
      for (const [cx, cy, cz] of corners) {
        const d = (px * cx + py * cy + pz * cz) / size;
        if (d > near) { next = near; near = d; } else if (d > next) next = d;
      }
      const [r, gr, b] = near > 0.945 ? [18, 24, 48] : near > 0.925 ? [255, 190, 70] : near - next < 0.018 ? [255, 200, 100] : [235, 245, 255];
      image.data.set([r, gr, b, 255], (y * w + x) * 4);
    }
    g.putImageData(image, 0, 0);
  });
}

// Returns a function that puts them where the match has them. late: seconds the picture runs behind the game. playing: false behind the menu. camera: whose view it is.
export function buildFootball(stage, { arena, match }) {
  buildGoals(stage, arena);
  const map = skin(), ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 32, 20), new THREE.MeshStandardMaterial({ transparent: true, map, roughness: 0.6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45 }));
  const glow = halo(GOLD, 0.35), pool = flat(9, 9, light(GOLD, 0.5, { map: dot }), 0, 0.05, 0);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.95, 40).rotateX(-Math.PI / 2), light(GOLD, 0.8)); // on the ground, right under the ball
  glow.scale.setScalar(9);
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.75, 0], [0, 0.35], [0.75, 0], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(Math.PI / 2), light(GOLD, 0.95, { side: THREE.DoubleSide }));
  stage.add(ball, glow, pool, ring, arrow);
  // from: the match to show, which is another one in a replay
  return ({ x, y, z }, late, playing, camera, from = match) => {
    const p = from.ball.translation(), v = from.ball.linvel(), there = from.cheer <= 0;
    for (const part of [ball, glow, pool, ring]) part.visible = there;
    ball.position.set(p.x - v.x * late, Math.max(BALL.r, p.y - v.y * late), p.z - v.z * late);
    ball.quaternion.copy(from.ball.rotation());
    // Right in front of the camera it would hide everything, so there you look through it.
    const near = camera.position.distanceTo(ball.position);
    ball.material.opacity = THREE.MathUtils.clamp((near - 3) / 5, 0.2, 1);
    glow.material.opacity = 0.35 * ball.material.opacity;
    glow.position.copy(ball.position);
    pool.position.set(ball.position.x, 0.05, ball.position.z);
    ring.position.set(ball.position.x, 0.06, ball.position.z);
    const dx = ball.position.x - x, dz = ball.position.z - z, far = Math.hypot(dx, dz);
    arrow.visible = playing && there && far > 10;
    arrow.position.set(x + (dx / far) * 3.6, y + 0.12, z + (dz / far) * 3.6);
    arrow.rotation.y = Math.atan2(dx, dz);
  };
}
