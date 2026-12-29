import { isIcon } from './icons.js';

// What a phone joystick may be told to show. Anyone can send someone a link with a code, so nothing from the
// other device is taken as it comes: the shape is checked, and texts are cut to about what the game itself uses.
const MOST = 8; // buttons

export const text = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');

export function readScreen(m) {
  if (!m || typeof m !== 'object') return null;
  const buttons = Array.isArray(m.buttons) ? m.buttons.slice(0, MOST).filter((b) => Array.isArray(b) && typeof b[0] === 'string') : [];
  return {
    driving: m.driving === true,
    icon: isIcon(m.icon) ? m.icon : '',
    title: text(m.title, 40),
    who: text(m.who, 20),
    color: /^#[\da-f]{6}$/i.test(m.color) ? m.color : '',
    buttons: buttons.map(([id, name, picture]) => [id.slice(0, 20), text(name, 40), isIcon(picture) ? picture : '']),
  };
}
