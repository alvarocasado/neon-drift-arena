import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const scripts = (folder) => readdirSync(new URL(folder, root)).filter((name) => /\.m?js$/.test(name)).map((name) => folder + name);
const saved = [...read('sw.js').match(/const FILES = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map(([, path]) => path);

test('the offline copy has every script, and nothing that is gone', () => {
  for (const path of [...scripts('src/'), ...scripts('joystick/'), ...scripts('vendor/')]) assert.ok(saved.includes(path), `${path} is missing from FILES in sw.js`);
  for (const path of saved) assert.ok(existsSync(new URL(path, root)), `${path} is in FILES in sw.js, but doesn't exist`);
});

test('every import is used, and every id the scripts ask for is on the page', () => {
  const pages = read('index.html') + read('joystick/index.html');
  for (const path of [...scripts('src/'), ...scripts('joystick/')]) {
    const code = read(path);
    for (const [, names] of code.matchAll(/^import \{([^}]+)\}/gm)) {
      for (const name of names.split(',').map((part) => part.split(' as ').pop().trim())) {
        assert.ok(code.split(/[^\w$]+/).filter((word) => word === name).length > 1, `${path} imports ${name} and never uses it`);
      }
    }
    for (const [, id] of code.matchAll(/\$\('(\w+)'\)/g)) assert.ok(pages.includes(`id="${id}"`), `${path} asks for #${id}`);
  }
});

test('the pages only run scripts from here', () => {
  for (const path of ['index.html', 'joystick/index.html']) {
    const page = read(path), policy = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '', scripts = policy.match(/script-src ([^;]*)/)?.[1] ?? '';
    assert.ok(scripts && !/unsafe-(inline|eval)'/.test(scripts.replace("'wasm-unsafe-eval'", '')), `${path} has no strict script-src`);
    assert.doesNotMatch(page, /<[^>]+\son\w+=/, `${path} has a script inside a tag, which the browser won't run`);
    for (const [, code] of page.matchAll(/<script>(.*?)<\/script>/gs)) {
      const hash = `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
      assert.ok(scripts.includes(hash), `The script inside ${path} changed. Put ${hash} in its Content-Security-Policy.`);
    }
  }
});
