// What the drawing files share: the colours, painted pictures and glowing materials.
import * as THREE from '../vendor/three.module.js';

export const NIGHT = '#05080f', CYAN = '#28f0e0', HOT = '#ff3d7f', AMBER = '#ffb43d', RED = '#ff1f4b';

// Some people ask their device for less movement, so there the camera and the signs stay calm.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Goes through all colours as t goes from 0 to 1, and round again.
const shade = new THREE.Color();
export const rainbow = (t) => `#${shade.setHSL(((t % 1) + 1) % 1, 1, 0.64).getHexString()}`;

export function picture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// A soft round spot. Every light uses this one picture, so it is never thrown away.
export const dot = picture(64, 64, (g) => {
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, '#ffffff');
  f.addColorStop(0.4, '#ffffff70');
  f.addColorStop(1, '#ffffff00');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
});

dot.userData.shared = true;

// Light adds to what is behind it.
const adds = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
export const light = (color, opacity = 1, more) => new THREE.MeshBasicMaterial({ ...adds, color, opacity, ...more });

// A soft light that always faces the camera.
export const halo = (color, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ ...adds, map: dot, color, opacity }));

// Something lying flat on the ground
export function flat(width, length, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

// Clears a part of the scene from memory, except for what others still use.
export const discard = (group) => group.traverse((o) => {
  if (!o.geometry?.userData.shared) o.geometry?.dispose();
  for (const m of [o.material ?? []].flat()) {
    if (!m.map?.userData.shared) m.map?.dispose();
    m.dispose();
  }
});
