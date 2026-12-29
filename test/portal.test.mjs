import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../tools/crazygames.mjs';
import { createPortal } from '../src/portal.js';

test('the CrazyGames copy is complete, small, and leads nowhere else', () => {
  const to = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    build(to);
    const files = readdirSync(to, { recursive: true }).filter((name) => statSync(join(to, name)).isFile());
    assert.ok(files.reduce((sum, name) => sum + statSync(join(to, name)).size, 0) < 20e6, 'over 20 MB');
    for (const name of ['sw.js', 'manifest.webmanifest', 'joystick', 'vendor/peerjs.min.js', 'vendor/qrcode.js']) assert.ok(!existsSync(join(to, name)), name);
    const page = readFileSync(join(to, 'index.html'), 'utf8');
    for (const [, path] of page.matchAll(/(?:src|href)="(?!https:|data:)([^"]+)"/g)) assert.ok(existsSync(join(to, path)), path);
    assert.doesNotMatch(page, /manifest|github\.io|apple-mobile/);
    assert.match(page, /id="friends" hidden/);
    for (const name of files.filter((file) => file.startsWith('src'))) assert.doesNotMatch(readFileSync(join(to, name), 'utf8'), /github\.io/, name);
  } finally { rmSync(to, { recursive: true }); }
});

const page = (portal, SDK) => {
  globalThis.document = { documentElement: { dataset: { portal } } };
  globalThis.window = { CrazyGames: SDK && { SDK } };
};
const fake = (environment = 'crazygames', settings = {}) => {
  const said = [];
  return { said, environment, init: async () => {}, game: { settings, gameplayStart: () => said.push('start'), gameplayStop: () => said.push('stop'), addSettingsChangeListener(f) { this.change = f; } } };
};
const soon = () => new Promise((done) => setTimeout(done, 5));

test('CrazyGames hears once about each start and stop, also when it is ready late', async () => {
  const sdk = fake();
  page('crazygames', sdk);
  const portal = createPortal();
  portal.playing(true);
  portal.playing(true);
  await soon();
  assert.deepEqual(sdk.said, ['start']);
  portal.playing(false);
  portal.playing(false);
  assert.deepEqual(sdk.said, ['start', 'stop']);
});

test('CrazyGames can turn the sound off and on', async () => {
  const sdk = fake('crazygames', { muteAudio: true }), heard = [];
  page('crazygames', sdk);
  createPortal({ onMute: (yes) => heard.push(yes) });
  await soon();
  sdk.game.change({ muteAudio: false });
  assert.deepEqual(heard, [true, false]);
});

test('without the SDK, on another site, or in the public game, nothing happens', async () => {
  page('crazygames', undefined);
  createPortal().playing(true);
  const elsewhere = fake('disabled');
  page('crazygames', elsewhere);
  createPortal().playing(true);
  const open = fake();
  page(undefined, open);
  const portal = createPortal();
  portal.playing(true);
  await soon();
  assert.equal(portal.on, false);
  assert.deepEqual([elsewhere.said, open.said], [[], []]);
});
