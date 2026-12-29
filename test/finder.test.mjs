import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { hostname: 'example.org', search: '' };
const { readHome, readHomes, withHome } = await import('../src/finder.js');
const A = 'ABCDEFGHJKMN', code = (i) => `ABCDEFGHJKM${'NPQRSTUV'[i]}`;

test('a screen to remember is checked before it is kept', () => {
  assert.deepEqual(readHome({ home: A, kind: 'tablet', more: 1 }), { home: A, kind: 'tablet' });
  assert.equal(readHome({ home: A, kind: '<b>' }).kind, 'laptop');
  for (const bad of [null, undefined, 5, {}, { home: 5 }, { home: [A] }, { home: 'ABCDE' }, { home: `${A}X` }, { home: '../../ABCDEFGHJKMN' }]) assert.equal(readHome(bad), null);
});

test('what was saved can be anything', () => {
  for (const bad of [null, '', '{', '5', 'null', '{}', '[5,null]']) assert.deepEqual(readHomes(bad), []);
  assert.deepEqual(readHomes(JSON.stringify([{ home: A, kind: 'tablet' }, 1])), [{ home: A, kind: 'tablet' }]);
});

test('the latest four screens are remembered, each once', () => {
  let list = [];
  for (const i of [0, 1, 2, 3, 4, 2]) list = withHome(list, { home: code(i), kind: 'laptop' });
  assert.deepEqual(list.map(({ home }) => home), [2, 4, 3, 1].map(code));
});
