// Shared by the game and the phone joystick page: how the two find each other.
// PeerJS only introduces them. After that the phone talks straight to the game.
export const ROOM = 'neon-drift-arena-';
export const HOME = 'neon-drift-home-'; // where a screen waits for the phones it knows
export const PARTY = 'neon-drift-friends-';
export const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O, which look like other things
export const CODE = 5;
export const LONG = 12; // for a link that nobody has to type, so it can't be guessed
export const JOIN_KEY = 'neon-drift-join'; // the known screen that this phone is the joystick of
export const cleanCode = (text, length = CODE) => [...String(text ?? '').slice(0, 99).toUpperCase()].filter((c) => LETTERS.includes(c)).join('').slice(0, length);

// Keep the same code through a reload, so whoever was connected finds the way back.
export const newCode = (length = CODE) => Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => LETTERS[n % LETTERS.length]).join('');

export function drawQr(box, text) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}

const loading = {};
export const loadScript = (src) => (loading[src] ??= new Promise((done, fail) => {
  const tag = Object.assign(document.createElement('script'), { src, onload: done });
  tag.onerror = () => { delete loading[src]; tag.remove(); fail(new Error(`Could not load ${src}`)); };
  document.head.append(tag);
}));

// Tests run their own meeting point: localhost/?ps=<port>
const port = location.hostname === 'localhost' && new URLSearchParams(location.search).get('ps');
export const testPort = port || null;
// We only ever send JSON. PeerJS lets the other side choose, and in its other forms it keeps unfinished messages in memory
// without end, so those are taken out and such a connection is never made. The last one is a name that every object has.
const serializers = { binary: undefined, 'binary-utf8': undefined, raw: undefined, default: undefined, constructor: undefined };
export const peerOptions = { debug: 0, serializers, ...(port && { host: 'localhost', port: +port, path: '/', secure: false }) };
