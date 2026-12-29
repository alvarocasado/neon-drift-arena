// A phone remembers the big screens it was the joystick of. When the game is open on one of them, it offers to be that again.
// Such a screen waits under a long code of its own, see remote.js. This is the phone's end: it knocks, and shows who answers.
import { HOME, LONG, cleanCode, loadScript, peerOptions } from './link.js';
import { fill, pic } from './icons.js';
import { kept } from './page.js';

const KEY = 'neon-drift-screens';
const MOST = 4; // screens to remember, the latest first
const LOOK = 3000; // ms between knocks
const GONE = 8000; // ms without an answer before a screen is no longer offered
const AGAIN = [8000, 8000, 8000, 20000]; // ms to wait for the first answer before trying anew, longer after a few times

// From what is saved, or from the other device, so it is checked: { home, kind }, or null.
export function readHome(m) {
  const home = typeof m?.home === 'string' ? cleanCode(m.home, LONG) : '';
  return home.length === LONG && home === m.home ? { home, kind: m.kind === 'tablet' ? 'tablet' : 'laptop' } : null;
}
export function readHomes(text) {
  try { const list = JSON.parse(text); return Array.isArray(list) ? list.map(readHome).filter(Boolean).slice(0, MOST) : []; } catch { return []; }
}
export const withHome = (list, one) => [one, ...list.filter(({ home }) => home !== one.home)].slice(0, MOST);

const homes = () => readHomes(kept.get(KEY));
const save = (list) => kept.set(KEY, JSON.stringify(list));
export const remember = (one) => save(withHome(homes(), one));

// Puts a button in box for every screen that answers. onPick hears the long code of the one you press.
export function createFinder({ box, onPick, scripts = '' }) {
  const lines = new Map(); // by code: { line, since, heard, free }
  let peer = null, born = 0, wanted = false, tries = 0, shown = '', loading = false;

  function draw() {
    const found = homes().filter(({ home }) => lines.get(home)?.free), key = JSON.stringify(found);
    if (key === shown) return; // so a button doesn't change under the finger
    shown = key;
    box.replaceChildren(...found.map(({ home, kind }) => {
      const row = document.createElement('div'), yes = Object.assign(document.createElement('button'), { type: 'button', className: 'main' }), no = Object.assign(document.createElement('button'), { type: 'button' });
      fill(yes, pic(kind), { arrow: true }, pic('phone'));
      yes.setAttribute('aria-label', `Use this phone as the joystick of the ${kind}`);
      yes.onclick = () => { stop(); onPick(home); };
      fill(no, pic('close'));
      no.setAttribute('aria-label', `Forget the ${kind}`);
      no.onclick = () => { save(homes().filter((one) => one.home !== home)); drop(home); draw(); };
      row.append(yes, no);
      return row;
    }));
    box.hidden = !found.length;
  }

  function drop(home) { const it = lines.get(home); lines.delete(home); it?.line.close(); }
  function stop() {
    const old = peer;
    peer = null;
    lines.clear();
    old?.destroy();
    draw();
  }

  function knock(home) {
    const line = peer.connect(HOME + home, { reliable: true, serialization: 'json' });
    if (!line) return;
    const it = { line, since: performance.now(), heard: 0, free: false }, mine = () => lines.get(home) === it;
    lines.set(home, it);
    line.on('open', () => line.send({ knock: true }));
    line.on('data', (m) => {
      if (!mine() || m?.here !== true) return;
      it.heard = performance.now();
      it.free = m.free === true;
      draw();
    });
    line.on('close', () => { if (mine()) { lines.delete(home); draw(); } });
  }

  async function look() {
    const list = homes(), time = performance.now();
    if (!wanted || document.hidden || !list.length || loading) return;
    if (!peer || (peer.destroyed && time - born > 20000)) {
      loading = true;
      try { await loadScript(`${scripts}vendor/peerjs.min.js`); } catch { return; } finally { loading = false; }
      if (!wanted || document.hidden) return;
      lines.clear();
      born = performance.now();
      tries = 0;
      const p = peer = new window.Peer(peerOptions);
      p.on('open', () => { if (p === peer) look(); });
      p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
      p.on('error', () => {}); // most often a screen that isn't open now
      return;
    }
    if (peer.destroyed || !peer.open) return;
    let anew = false;
    for (const { home } of list) {
      const it = lines.get(home);
      if (it?.heard ? time - it.heard < GONE : it && time - it.since < AGAIN[Math.min(tries, AGAIN.length - 1)]) {
        if (it.line.open) it.line.send({ knock: true });
        continue;
      }
      drop(home);
      knock(home);
      anew = true;
    }
    if (anew) tries++;
    draw();
  }

  setInterval(look, LOOK);
  // A phone that was asleep has lost its lines.
  document.addEventListener('visibilitychange', () => { stop(); look(); });
  addEventListener('pagehide', stop);
  addEventListener('pageshow', (e) => { if (e.persisted) look(); });
  return {
    want(yes) {
      if (yes === wanted) return;
      wanted = yes;
      if (yes) look(); else stop();
    },
  };
}
