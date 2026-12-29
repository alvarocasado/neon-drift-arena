// The phone's end of the joystick: sends the thumbs, shows the buttons the game asks for.
import { createThumbs, blockZoom, onPress } from '../src/input.js';
import { keepAwake } from '../src/awake.js';
import { createFinder, readHome, remember } from '../src/finder.js';
import { HOME, JOIN_KEY, ROOM, CODE, LONG, cleanCode, loadScript, newCode, peerOptions, testPort } from '../src/link.js';
import { BUSY, dress, fill, isIcon, pic } from '../src/icons.js';
import { $, tab } from '../src/page.js';
import { readScreen } from '../src/screen.js';

// The short code from the QR code, or the long one of a screen this phone knows
let code = cleanCode(new URLSearchParams(location.search).get('s')) || cleanCode(tab.get(JOIN_KEY), LONG), near = null;
const ready = () => code.length === CODE || code.length === LONG;
const plain = testPort ? `?ps=${testPort}` : '';
let peer = null, game = null, heard = 0, count = 0, sent = 0, soon = 0, misses = 0, over = false, screen = null, fresh = 0;

// So the game knows this phone again after a break.
const me = tab.get('neon-drift-pad') ?? newCode() + newCode();
tab.set('neon-drift-pad', me);

// The game may be open on a screen this phone knows, while the code it has is an old one.
const finder = createFinder({ box: $('offer'), scripts: '../', onPick(home) {
  code = home;
  tab.set(JOIN_KEY, home);
  history.replaceState(null, '', location.pathname + plain);
  over = false;
  misses = 0;
  connect();
} });

blockZoom();
dress();
fill($('use'), pic('item'));
addEventListener('contextmenu', (e) => e.preventDefault());
const thumbs = createThumbs({ stick: $('stick'), pads: { brake: $('brake'), boost: $('boost'), fire: $('fire'), use: $('use') }, both: $('both'), onChange: () => tell() });
addEventListener('resize', thumbs.rest);

// Send every move at once, but no more than about 80 times a second.
function tell() {
  if (soon || !game?.open) return;
  const wait = sent + 12 - performance.now();
  if (wait > 0) { soon = setTimeout(() => { soon = 0; tell(); }, wait); return; }
  sent = performance.now();
  const { steer, brake, boost, fire, use } = thumbs.touch;
  game.send({ n: ++count, s: Math.round(steer * 1000) / 1000, b: brake ? 1 : 0, x: boost ? 1 : 0, f: fire ? 1 : 0, u: use ? 1 : 0 });
}

function draw() {
  const linked = game?.open && screen, driving = Boolean(linked && screen.driving);
  if ($('touch').hidden === driving) { $('touch').hidden = !driving; thumbs.release(); }
  $('panel').hidden = driving;
  $('who').textContent = driving ? screen.who : '';
  $('who').style.color = driving ? screen.color : '';
  const lost = !ready() || misses > (code.length === LONG ? 2 : 0);
  $('join').hidden = ready() && !over && !(code.length === LONG && misses > 2);
  $('home').hidden = Boolean(linked);
  finder.want(!linked && !over && lost); // the screen may be open under another code by now
  fill($('title'), linked ? [screen.icon && pic(screen.icon), screen.title] : pic('phone'));
  // Not connected: the game has all the phones it can take, we need the code from the big screen, or we are looking for it.
  fill($('note'), linked ? '' : over ? [pic('screen'), pic('phone'), pic('phone'), pic('close')]
    : !ready() ? [pic('screen'), pic('next'), { b: 'ABCDE' }]
      : misses > 2 ? [BUSY, pic('lost'), pic('screen'), code.length === CODE && { b: code }] : BUSY);
  const make = ([id, name, picture], i) => {
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    fill(button, picture && pic(picture), name);
    button.setAttribute('aria-label', name || id);
    if (!driving && i === 0 && id !== 'last') button.className = 'main';
    onPress(button, () => { if (game?.open && performance.now() - fresh > 300) game.send({ press: id }); });
    return button;
  };
  const buttons = linked ? screen.buttons.map(make) : [];
  $('tools').replaceChildren(...(driving ? buttons : []));
  $('buttons').replaceChildren(...(driving ? [] : buttons));
}

async function connect() {
  if (over || !ready()) return draw();
  heard = performance.now();
  try { await loadScript('../vendor/peerjs.min.js'); } catch { misses++; return draw(); }
  peer?.destroy();
  screen = null;
  const p = peer = new window.Peer(peerOptions);
  p.on('open', () => {
    if (p !== peer) return;
    const c = game = p.connect((code.length === LONG ? HOME : ROOM) + code, { reliable: false, serialization: 'json' });
    c.on('open', () => { if (c === game) { heard = performance.now(); misses = 0; c.send({ hello: true, id: me }); draw(); } });
    c.on('data', (m) => {
      if (c !== game) return;
      heard = performance.now();
      if (m.ping !== undefined) c.send({ pong: m.ping });
      if (typeof m.held === 'string') { fill($('use'), pic(isIcon(m.held) ? m.held : 'item')); $('use').classList.toggle('empty', !m.held); }
      near = readHome(m) ?? near;
      const next = readScreen(m.screen);
      if (next) {
        // One tap must not also press a new button that turns up under the finger.
        const ids = (from) => String(from?.buttons.map(([id]) => id));
        if (ids(next) !== ids(screen)) fresh = performance.now();
        screen = next;
        draw();
      }
      if (m.full) { over = true; peer.destroy(); game = null; draw(); }
    });
    c.on('close', () => { if (c === game) { heard = -1e9; draw(); } });
  });
  p.on('error', () => { if (p === peer) { misses++; draw(); } });
  draw();
}

// Speak up often enough that the game knows we are here, and start over if it goes quiet.
setInterval(() => {
  if (over || document.hidden || !ready()) return;
  if (game?.open && performance.now() - sent > 180) tell();
  if (performance.now() - heard > (game?.open ? 4000 : 9000)) { if (!game?.open) misses++; connect(); }
}, 200);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) thumbs.release();
  else if (performance.now() - heard > 2500) connect();
});

// Awake while driving, and for ten minutes in the menus between races.
let used = performance.now();
addEventListener('pointerdown', () => {
  used = performance.now();
  // Only a screen you really used is worth remembering, not every link someone sent.
  if (near && game?.open && screen) { remember(near); near = null; }
});
keepAwake(() => Boolean(game?.open && screen) && (screen.driving || performance.now() - used < 6e5));

$('join').onsubmit = (e) => {
  e.preventDefault();
  code = cleanCode($('code').value) || code;
  near = null;
  tab.remove(JOIN_KEY);
  over = false;
  misses = 0;
  $('code').blur();
  connect();
};
if (code.length === CODE) $('code').value = code;
$('home').onclick = () => { tab.remove(JOIN_KEY); location.href = `../${plain}`; };
connect();
