// The game's end of the phone joystick: shows a QR code, then listens to the phone.
import { ROOM, LETTERS, CODE, loadScript, peerOptions, testPort } from './link.js';

const $ = (id) => document.getElementById(id);
const SILENCE = 1500; // ms without a word from the phone before it counts as gone

export function createRemote({ onPress, onChange }) {
  const remote = { on: false, steer: 0, brake: false, boost: false, fire: false, use: false, delay: null, show, open, hold };
  let peer = null, code = '', phone = null, heard = 0, newest = 0, screen = {}, trips = [];

  const say = (text) => { $('link').textContent = text; };
  const send = (message) => { if (phone?.open) phone.send(message); };
  const calm = () => { remote.steer = 0; remote.brake = remote.boost = remote.fire = remote.use = false; };

  function show(next) { screen = next; calm(); send({ screen }); }

  // Which power-up the car holds, for the label on the phone's button.
  let held = '';
  function hold(name) { if (name !== held) { held = name; send({ held }); } }

  async function open() {
    if (remote.on) say(remote.delay === null ? 'Phone connected.' : `Phone connected. Delay about ${remote.delay} ms.`);
    if (peer && !peer.destroyed) { if (peer.disconnected) peer.reconnect(); return; }
    say('Getting a code');
    try {
      await Promise.all([loadScript('vendor/peerjs.min.js'), loadScript('vendor/qrcode.js')]);
      meet();
    } catch { say('Connect to the internet to use a phone as the joystick, then try again.'); }
  }

  function meet() {
    // Keep the same code through a reload, so a phone that was connected finds its way back.
    try { code ||= sessionStorage.getItem('neon-drift-code') ?? ''; } catch { /* private browsing */ }
    if (code.length !== CODE) code = Array.from(crypto.getRandomValues(new Uint32Array(CODE)), (n) => LETTERS[n % LETTERS.length]).join('');
    try { sessionStorage.setItem('neon-drift-code', code); } catch { /* private browsing */ }
    const p = peer = new window.Peer(ROOM + code, peerOptions);
    p.on('open', () => {
      const page = new URL('joystick/', location.href.split(/[?#]/)[0]), link = new URL(page);
      link.searchParams.set('s', code);
      if (testPort) link.searchParams.set('ps', testPort);
      const qr = window.qrcode(0, 'M');
      qr.addData(link.href);
      qr.make();
      $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
      $('typed').replaceChildren(`Or open ${page.host}${page.pathname} and type `, Object.assign(document.createElement('b'), { textContent: code }));
      if (!remote.on) say('Waiting for your phone');
    });
    p.on('connection', (c) => {
      c.on('data', (m) => listen(c, m));
      c.on('close', () => { if (c === phone) lose(); });
    });
    p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
    p.on('error', (e) => {
      if (p !== peer) return;
      if (e.type === 'unavailable-id') { // our own code can stay taken for a moment after a reload
        p.destroy();
        code = '';
        try { sessionStorage.removeItem('neon-drift-code'); } catch { /* private browsing */ }
        meet();
      } else if (!remote.on) say('No connection yet. Check the internet. Still trying.');
    });
  }

  function listen(c, m) {
    if (!m || typeof m !== 'object') return;
    if (m.hello) { // the latest phone to scan takes over
      if (phone && phone !== c) { phone.send({ bye: true }); }
      phone = c;
      newest = 0;
      trips = [];
      heard = performance.now();
      const fresh = !remote.on;
      remote.on = true;
      say('Phone connected.');
      if (fresh) onChange(true); else send({ screen });
      return;
    }
    if (c !== phone) return;
    heard = performance.now();
    if (!remote.on) { remote.on = true; onChange(true); }
    if (m.n > newest) { // messages may arrive out of order, and only the latest one matters
      newest = m.n;
      remote.steer = Math.max(-1, Math.min(1, Number(m.s) || 0));
      remote.brake = m.b === 1;
      remote.boost = m.x === 1;
      remote.fire = m.f === 1;
      remote.use = m.u === 1;
    }
    if (typeof m.press === 'string') onPress(m.press);
    if (typeof m.pong === 'number') {
      trips = [...trips.slice(-14), performance.now() - m.pong];
      remote.delay = Math.round([...trips].sort((a, b) => a - b)[trips.length >> 1] / 2);
      if (!$('pair').hidden) say(`Phone connected. Delay about ${remote.delay} ms.`);
    }
  }

  function lose() {
    if (!remote.on) return;
    remote.on = false;
    calm();
    say('Phone disconnected. Scan again, or wait for it to come back.');
    onChange(false);
  }

  setInterval(() => {
    if (!remote.on) return;
    if (performance.now() - heard > SILENCE) lose();
    else send({ ping: performance.now(), held });
  }, 400);
  // A page left in the background stops its timers, so don't count that time as silence.
  document.addEventListener('visibilitychange', () => { heard = performance.now(); });
  return remote;
}
