// Keeps a copy of the game on the device so an installed copy opens offline.
// Our own files are checked for changes first, so a new version shows up on the next load.
// Add new files to FILES. Raise VERSION when anything in vendor/ changes.
const VERSION = 'v2';
const CACHE = `neon-drift-arena-${VERSION}`;
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'src/main.js', 'src/sim.js', 'src/car.js', 'src/arena.js', 'src/track.js', 'src/driver.js', 'src/weapons.js', 'src/cars.js', 'src/sound.js', 'src/powerups.js', 'src/hud.js', 'src/remote.js', 'src/link.js', 'src/awake.js',
  'joystick/', 'joystick/phone.js', 'src/view.js', 'src/input.js',
  'vendor/three.module.js', 'vendor/three.core.js', 'vendor/GLTFLoader.js', 'vendor/BufferGeometryUtils.js', 'vendor/SkeletonUtils.js', 'vendor/rapier.mjs', 'vendor/peerjs.min.js', 'vendor/qrcode.js',
  'cars/supercar.glb', 'cars/muscle.glb', 'cars/rally.glb', 'cars/suv.glb', 'cars/sedan.glb',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('neon-drift-arena-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved && url.pathname.includes('/vendor/')) return saved;
    try {
      const fresh = await fetch(request.url, { cache: 'no-cache' });
      if (fresh.ok) await cache.put(url.origin + url.pathname, fresh.clone()); // without ?s=, so each code isn't kept
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
