// The game's end of the phone joysticks: shows a QR code, then listens to the phones. Every phone is one player.
import { HOME, ROOM, CODE, LONG, cleanCode, drawQr, loadScript, newCode, peerOptions, testPort } from './link.js';
import { BUSY, fill, pic, slots } from './icons.js';
import { clamp } from './math.js';
import { $, kept, tab } from './page.js';

const CODE_KEY = 'neon-drift-code', HOME_KEY = 'neon-drift-home';
const SILENCE = 1500; // ms without a word from the phone before it counts as gone

const MOST = 2; // phones
const RETRY = 10000; // ms before asking for our own long code again
const PRESSES = { most: 4, each: 125 }; // buttons a phone can press at once, and ms until it can press one more

// onChange hears about a phone that comes or goes, onPress about a button that player n pressed.
export function createRemote({ onPress, onChange }) {
  const fresh = () => ({ on: false, steer: 0, brake: false, boost: false, fire: false, use: false, delay: null, id: null, line: null, heard: 0, newest: 0, trips: [], screen: {}, held: '', left: PRESSES.most, pressed: 0 });
  const remote = { players: Array.from({ length: MOST }, fresh), most: MOST, get count() { return remote.players.filter((p) => p.on).length; }, show, open, hold, close, wait, forget, get known() { return Boolean(home); } };
  const { players } = remote;
  let peer = null, code = '';
  // The long code that phones which were here before find this screen by. There is none until the first phone comes.
  let home = cleanCode(kept.get(HOME_KEY), LONG), door = null, waiting = false;
  if (home.length !== LONG) home = '';

  const say = (...parts) => fill($('link'), ...parts);
  const send = (p, message) => { if (p.line?.open) p.line.send(message); };
  const calm = (p) => Object.assign(p, { steer: 0, brake: false, boost: false, fire: false, use: false });
  const connected = () => {
    const { count } = remote, slow = Math.max(...players.map((p) => (p.on ? p.delay ?? 0 : 0)));
    return [slots('phone', count, remote.most), slow > 0 && `${slow} ms`]; // the empty one is for a friend who plays on this screen too
  };

  function show(n, screen) { const p = players[n]; p.screen = screen; calm(p); send(p, { screen }); }

  // Which power-up the car holds, for the picture on the phone's button.
  function hold(n, name) { const p = players[n]; if (name !== p.held) { p.held = name; send(p, { held: name }); } }

  // When the first player's phone is gone for good, the second one becomes the first.
  function close() {
    if (players[0].on || !players[1].on) return false;
    const first = { ...players[0] };
    Object.assign(players[0], players[1]);
    Object.assign(players[1], first);
    return true;
  }

  async function open() {
    if (remote.count) say(connected());
    if (peer && !peer.destroyed) { if (peer.disconnected) peer.reconnect(); return; }
    say(BUSY);
    try {
      await Promise.all([loadScript('vendor/peerjs.min.js'), loadScript('vendor/qrcode.js')]);
      meet();
    } catch { say(pic('lost')); }
  }

  function meet() {
    code ||= tab.get(CODE_KEY) ?? '';
    if (code.length !== CODE) code = newCode();
    tab.set(CODE_KEY, code);
    const p = peer = new window.Peer(ROOM + code, peerOptions);
    p.on('open', () => {
      const page = new URL('joystick/', location.href.split(/[?#]/)[0]), link = new URL(page);
      link.searchParams.set('s', code);
      if (testPort) link.searchParams.set('ps', testPort);
      drawQr($('qr'), link.href);
      fill($('typed'), pic('web'), `${page.host}${page.pathname}`, { b: code });
      if (!remote.count) say(BUSY, slots('phone', 0, remote.most));
    });
    answer(p, () => p === peer);
    p.on('error', (e) => {
      if (p !== peer) return;
      if (e.type === 'unavailable-id') { // our own code can stay taken for a moment after a reload
        p.destroy();
        code = '';
        tab.remove(CODE_KEY);
        meet();
      } else if (!remote.count) say(BUSY, pic('lost'));
    });
  }

  function answer(p, current) {
    p.on('connection', (c) => {
      c.on('data', (m) => listen(c, m));
      c.on('close', () => { const gone = players.find((o) => o.line === c); if (gone) lose(gone); });
    });
    p.on('disconnected', () => setTimeout(() => { if (current() && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
  }

  // From now on, be there for the phones that know this screen. Without any, nothing goes over the network.
  function wait() { waiting = true; openDoor(); }
  async function openDoor() {
    if (!waiting || !home || (door && !door.destroyed)) return;
    try { await loadScript('vendor/peerjs.min.js'); } catch { return; }
    if (!home || (door && !door.destroyed)) return;
    const p = door = new window.Peer(HOME + home, peerOptions);
    answer(p, () => p === door);
    // The code is taken while the game is open in another tab, and for a moment after a reload. Then we try again later.
    p.on('error', (e) => { if (e.type === 'unavailable-id') p.destroy(); });
  }
  setInterval(() => { if (navigator.onLine) openDoor(); }, RETRY);

  // Tells a phone how to find this screen the next time.
  function introduce(p) {
    if (!home) {
      home = newCode(LONG);
      kept.set(HOME_KEY, home);
    }
    if (kept.get(HOME_KEY) !== home) return; // nothing is kept here, or another tab changed it
    send(p, { home, kind: matchMedia('(pointer: coarse)').matches ? 'tablet' : 'laptop' });
    wait();
  }

  // Phones that were here before no longer find this screen, until they scan again.
  function forget() {
    home = '';
    kept.remove(HOME_KEY);
    door?.destroy();
    door = null;
  }

  // A finger never gets near this limit. It is there for a device that floods the game with presses.
  function mayPress(p) {
    const time = performance.now();
    p.left = Math.min(PRESSES.most, p.left + (time - p.pressed) / PRESSES.each);
    p.pressed = time;
    if (p.left < 1) return false;
    p.left--;
    return true;
  }

  function listen(c, m) {
    if (!m || typeof m !== 'object') return;
    if (m.knock) return c.send({ here: true, free: players.slice(0, remote.most).some((p) => !p.on) });
    if (m.hello) {
      // A phone that was here before gets its own place back.
      const id = typeof m.id === 'string' && m.id.length <= 40 ? m.id : null;
      // One connection is one phone, whatever it calls itself.
      const known = players.find((p) => p.line === c) || (id && players.find((p) => p.id === id)), p = known || players.slice(0, remote.most).find((o) => !o.on);
      if (!p) return c.send({ full: true });
      const back = p.on;
      Object.assign(p, { id, line: c, newest: 0, trips: [], delay: null, heard: performance.now(), on: true });
      say(connected());
      introduce(p);
      if (back) send(p, { screen: p.screen }); else onChange(players.indexOf(p), true);
      return;
    }
    const p = players.find((o) => o.line === c);
    if (!p) return;
    p.heard = performance.now();
    if (!p.on) { p.on = true; onChange(players.indexOf(p), true); }
    if (m.n > p.newest) { // messages may arrive out of order, and only the latest one matters
      p.newest = m.n;
      p.steer = clamp(Number(m.s) || 0, -1, 1);
      p.brake = m.b === 1;
      p.boost = m.x === 1;
      p.fire = m.f === 1;
      p.use = m.u === 1;
    }
    if (typeof m.press === 'string' && mayPress(p)) onPress(m.press, players.indexOf(p));
    if (Number.isFinite(m.pong)) {
      p.trips = [...p.trips.slice(-14), performance.now() - m.pong];
      p.delay = Math.round([...p.trips].sort((a, b) => a - b)[p.trips.length >> 1] / 2);
      if (!$('pair').hidden) say(connected());
    }
  }

  function lose(p) {
    if (!p.on) return;
    p.on = false;
    calm(p);
    say(remote.count ? connected() : [pic('lost'), slots('phone', 0, remote.most)]);
    onChange(players.indexOf(p), false);
  }

  setInterval(() => {
    for (const p of [...players]) {
      if (!p.on) continue;
      if (performance.now() - p.heard > SILENCE) lose(p);
      else send(p, { ping: performance.now(), held: p.held });
    }
  }, 400);
  // A page left in the background stops its timers, so don't count that time as silence.
  document.addEventListener('visibilitychange', () => { for (const p of players) p.heard = performance.now(); });
  return remote;
}
