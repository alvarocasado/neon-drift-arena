// Makes the copy of the game to upload to CrazyGames: node tools/crazygames.mjs [folder]
// It is the same game without what a portal doesn't want: installing, the offline copy, and playing over links and QR codes
// that lead out of the portal. src/portal.js does the rest.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SDK = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const LEFT_OUT = ['peerjs.min.js', 'peerjs-LICENSE', 'qrcode.js'];

export function portalPage(page) {
  const swap = (from, to) => {
    if (page.split(from).length !== 2) throw new Error(`Expected exactly one of this in index.html: ${from}`);
    page = page.replace(from, () => to);
  };
  const cut = (pattern) => {
    if (!pattern.test(page)) throw new Error(`Not found in index.html: ${pattern}`);
    page = page.replace(pattern, '');
  };
  swap('<html lang="en">', '<html lang="en" data-portal="crazygames">');
  cut(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/); // their SDK loads from places that change
  cut(/<link rel="manifest"[^>]*>\n/);
  cut(/<link rel="apple-touch-icon"[^>]*>\n/);
  cut(/(<meta name="apple-mobile-web-app-[^>]*>\n)/);
  while (/<meta name="apple-mobile-web-app-/.test(page)) cut(/<meta name="apple-mobile-web-app-[^>]*>\n/);
  // An ad blocker may stop the SDK. That must not stop the game.
  swap('if (!window.game) window.startFailed', "if (!window.game && !String(event.target.src || event.filename).startsWith('https://sdk.crazygames.com/')) window.startFailed");
  swap('<link rel="stylesheet" href="style.css">', `<script src="${SDK}"></script>\n<link rel="stylesheet" href="style.css">`);
  cut(/ *<p>Press Play with friends[^\n]*\n/);
  swap('<button id="friends" type="button">', '<button id="friends" type="button" hidden>');
  swap('Esc pauses', 'P pauses'); // Esc also leaves their full screen
  return page;
}

export function build(to) {
  if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} is not empty`);
  mkdirSync(to, { recursive: true });
  writeFileSync(join(to, 'index.html'), portalPage(readFileSync(join(root, 'index.html'), 'utf8')));
  for (const name of ['style.css', 'src', 'vendor']) {
    cpSync(join(root, name), join(to, name), { recursive: true, filter: (from) => !LEFT_OUT.some((file) => from.endsWith(file)) });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const to = resolve(process.argv[2] ?? join(root, 'dist/crazygames'));
  build(to);
  console.log(`Ready in ${to}`);
}
