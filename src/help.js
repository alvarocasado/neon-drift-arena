// How to play, in pictures: what each button does, how to drift, what the power-ups do and how to win.
import { fill, pic } from './icons.js';
import { ITEMS } from './powerups.js';
import { TEAMS } from './football.js';

const CYAN = '#28f0e0', HOT = '#ff3d7f', AMBER = '#ffb43d', GOLD = '#ffd35a', PLAIN = '#eafcff';
const to = { arrow: true }, key = (...names) => names.map((name) => ({ b: name }));

// Each row is what you press or meet, and then what comes of it.
const DOES = {
  steer: [pic('car', { color: CYAN }), pic('steer')],
  fire: [pic('car', { color: CYAN }), '•••', pic('knock', { color: HOT })],
  boost: [pic('boost', { color: AMBER }), pic('car', { color: CYAN }), pic('nitro', { color: AMBER })],
  brake: [pic('down', { color: HOT }), pic('car', { color: CYAN })],
};
const TOUCH = [['steer', PLAIN], ['fire', CYAN], ['boost', AMBER], ['brake', HOT]].map(([name, color]) => [pic(name, { color, round: true }), to, DOES[name]]);
const KEYS = [
  [key('←', '→'), to, DOES.steer], [key('↑'), to, pic('up', { color: CYAN }), pic('car', { color: CYAN })], [key('↓'), to, DOES.brake],
  [{ b: '␣', wide: true }, to, DOES.fire], [key('⇧'), to, DOES.boost], [key('E'), to, pic('item')],
  [key('C'), to, pic('view')], [key('P'), to, pic('pause')], [key('R'), to, pic('again')],
];
const DRIFT = (brake) => [[brake, '+', pic('steer'), to, pic('drift', { color: CYAN }), to, pic('boost', { color: AMBER }), pic('up', { color: AMBER })]];
const sign = (name) => pic(name, { color: ITEMS[name].color, round: true });
const POWER = [
  [sign('nitro'), to, pic('car', { color: CYAN }), pic('nitro', { color: AMBER })], [sign('shield'), to, pic('knock', { color: HOT }), pic('shield', { color: CYAN }), pic('car', { color: CYAN })],
  [sign('missile'), to, pic('knock', { color: HOT }), pic('car', { color: HOT })], [sign('oil'), to, pic('drift', { color: HOT })], [sign('emp'), to, pic('emp', { color: HOT }), pic('car', { color: HOT })],
];
const WIN = [
  [pic('race', { color: CYAN }), pic('lap'), '×3', to, pic('trophy', { color: GOLD })],
  [pic('ghost', { color: '#c9b8ff' }), pic('lap'), '×3', to, pic('clock'), pic('down', { color: CYAN }), to, pic('trophy', { color: GOLD })],
  [pic('fire', { color: HOT }), pic('clock'), '3:00', pic('knock'), to, pic('trophy', { color: GOLD })],
  [pic('football', { color: '#3dffa2' }), pic('clock'), '3:00', pic('goal', { color: TEAMS[1].color }), to, pic('trophy', { color: GOLD })],
  [pic('trophy', { color: GOLD }), to, pic('star', { color: GOLD }), to, pic('paint'), pic('trail')],
];

export function drawHelp(box) {
  const block = (rows, className = '') => {
    const list = Object.assign(document.createElement('div'), { className: `block ${className}` });
    for (const row of rows) fill(list.appendChild(document.createElement('p')), row);
    return list;
  };
  box.replaceChildren(
    block(TOUCH, 'forTouch'), block(KEYS, 'forKeys'),
    block(DRIFT(pic('brake', { color: HOT, round: true })), 'forTouch'), block(DRIFT({ b: '↓' }), 'forKeys'),
    block(POWER), block(WIN),
  );
}
