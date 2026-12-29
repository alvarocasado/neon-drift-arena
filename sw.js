// Keeps a copy of the game on the device so an installed copy opens offline.
// Our own files are checked for changes first, so a new version shows up on the next load.
// Add new files to FILES. Raise VERSION when anything in vendor/ changes.
const VERSION = 'v3';
const CACHE = `neon-drift-arena-${VERSION}`;
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'src/main.js', 'src/sim.js', 'src/car.js', 'src/arena.js', 'src/arenas.js', 'src/ball.js', 'src/net.js', 'src/party.js', 'src/replay.js', 'src/portal.js', 'src/football.js', 'src/kicker.js', 'src/track.js', 'src/curve.js', 'src/maps.js', 'src/daily.js', 'src/lap.js', 'src/driver.js', 'src/fight.js', 'src/hunter.js', 'src/weapons.js', 'src/powerups.js',
  'src/view.js', 'src/scenery.js', 'src/beach.js', 'src/glades.js', 'src/stages.js', 'src/effects.js', 'src/cars.js', 'src/vehicles.js', 'src/paint.js',
  'src/hud.js', 'src/menu.js', 'src/help.js', 'src/icons.js', 'src/rewards.js', 'src/input.js', 'src/remote.js', 'src/link.js', 'src/finder.js', 'src/awake.js', 'src/cheer.js', 'src/sound.js', 'src/music.js', 'src/songs.js', 'src/synth.js', 'src/band.js', 'src/math.js', 'src/page.js', 'src/screen.js',
  'joystick/', 'joystick/phone.js',
  'vendor/three.module.js', 'vendor/three.core.js', 'vendor/rapier.mjs', 'vendor/peerjs.min.js', 'vendor/qrcode.js',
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
