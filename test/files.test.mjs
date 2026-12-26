import test from 'node:test';
import assert from 'node:assert/strict';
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
