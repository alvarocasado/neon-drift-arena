// Shared by the game and the phone joystick page: how the two find each other.
// PeerJS only introduces them. After that the phone talks straight to the game.
export const ROOM = 'neon-drift-arena-';
export const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O, which look like other things
export const CODE = 5;
export const cleanCode = (text) => [...String(text ?? '').toUpperCase()].filter((c) => LETTERS.includes(c)).join('').slice(0, CODE);

const loading = {};
export const loadScript = (src) => (loading[src] ??= new Promise((done, fail) => {
  const tag = Object.assign(document.createElement('script'), { src, onload: done });
  tag.onerror = () => { delete loading[src]; tag.remove(); fail(new Error(`Could not load ${src}`)); };
  document.head.append(tag);
}));

// Tests run their own meeting point: localhost/?ps=<port>
const port = location.hostname === 'localhost' && new URLSearchParams(location.search).get('ps');
export const testPort = port || null;
export const peerOptions = port ? { host: 'localhost', port: +port, path: '/', secure: false, debug: 0 } : { debug: 0 };
