// The menu's carousels, and what is drawn on their cards.
import { arenaOf } from './arena.js';
import { fill, icon, pic } from './icons.js';
import { calm } from './paint.js';
import { PAINTS, TRAILS } from './rewards.js';
import { trackOf } from './track.js';


// The road as a small drawing. A bridge is drawn again on top, with a gap beside it.
function road({ list }, color) {
  const xs = list.map((p) => p.x), zs = list.map((p) => p.z), edge = 16;
  const x0 = Math.min(...xs) - edge, z0 = Math.min(...zs) - edge;
  const line = (points) => points.map((p) => `${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join('L');
  const over = line(list.filter((p) => p.deck === 1));
  return `<svg viewBox="${x0} ${z0} ${Math.max(...xs) + edge - x0} ${Math.max(...zs) + edge - z0}" aria-hidden="true" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="round">
    <path d="M${line(list)}Z"/>${over && `<path d="M${over}" stroke="#05080f" stroke-width="13"/><path d="M${over}"/>`}</svg>`;
}

// An arena from above, with what stands in it. All are drawn at one scale, so you can see which are small.
function field({ outline, round, boxes, color }) {
  return `<svg viewBox="-112 -112 224 224" aria-hidden="true" fill="${color}">
    <path d="M${outline.map((p) => p.join(' ')).join('L')}Z" fill="${color}22" stroke="${color}" stroke-width="4" stroke-linejoin="round"/>
    ${round.map(([x, z, r]) => `<circle cx="${x}" cy="${z}" r="${r}"/>`).join('')}
    ${boxes.map(([x, z, hx, hz]) => `<rect x="${x - hx}" y="${z - hz}" width="${hx * 2}" height="${hz * 2}"/>`).join('')}</svg>`;
}

const drawing = (color, inside) => `<svg viewBox="0 0 100 60" aria-hidden="true" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${inside}</svg>`;
const squares = [0, 1, 2].flatMap((y) => [0, 1, 2, 3].filter((x) => (x + y) % 2 === 0).map((x) => `M${28 + x * 13} ${8 + y * 11}h13v11h-13z`)).join('');

// What you can play. The id of free drive is also its place, see sim.js. about: the rules in a few pictures.
export const MODES = [
  { id: 'race', name: 'Race', icon: 'race', about: [pic('lap'), '3', pic('car'), '4'], color: '#28f0e0', art: drawing('#28f0e0', `<path d="M28 8h52v33h-52zM28 8v48"/><path d="${squares}" fill="#28f0e0" stroke="none"/>`) },
  { id: 'trial', name: 'Ghost', icon: 'ghost', about: [pic('lap'), '3', pic('you'), pic('ghost')], color: '#c9b8ff', art: drawing('#c9b8ff', '<path d="M32 55V26a18 18 0 0 1 36 0v29l-7-6-5.5 6-5.5-6-5.5 6-5.5-6z"/><circle cx="43.5" cy="27" r="2"/><circle cx="56.5" cy="27" r="2"/><path d="M10 24h13M5 36h18M12 48h11"/>') },
  { id: 'fight', name: 'Arena', icon: 'fire', about: [pic('clock'), '3:00', pic('knock')], color: '#ff3d7f', art: drawing('#ff3d7f', '<circle cx="50" cy="30" r="19"/><path d="M50 3v16M50 41v16M23 30h16M61 30h16"/>') },
  { id: 'football', name: 'Football', icon: 'football', about: [pic('clock'), '3:00', '2 : 2'], color: '#3dffa2', art: drawing('#3dffa2', '<circle cx="50" cy="30" r="24"/><path d="M50 20l10 7-4 11H44l-4-11zM50 20V6M60 27l13-5M56 38l8 11M44 38l-8 11M40 27l-13-5"/>') },
  { id: 'arena', name: 'Free drive', icon: 'free', about: [pic('you'), '∞'], color: '#ffb43d', art: drawing('#ffb43d', '<path d="M14 54C22 22 44 48 54 28S74 12 88 6M26 56C34 34 50 56 64 36S80 22 92 17"/>') },
];
// What stands on a card as its name. The road of the day has a calendar with the date.
export const nameOf = ({ name, date }) => (date ? [pic('day'), date] : name);
export const drawRoad = ({ id, color }) => road(trackOf(id), color);
export const drawArena = ({ id }) => field(arenaOf(id));

// A carousel: swipe it, tap a card at the side, or call step. The card in the middle is the one you pick.
// box: the element to fill. items: things with an id and a name. art gives an item's picture as HTML, and note what is
// below its name, for fill in icons.js. badge is the same for the corner of the card. Without named, only a screen reader hears the name. onMove is called when another card comes to the middle, onStop when the row has come to rest,
// and onPick when you tap the card in the middle.
export function createCarousel(box, items, { art, named = true, note = () => '', badge = () => '', onMove, onStop, onPick }) {
  const make = (tag, more) => Object.assign(document.createElement(tag), more);
  const row = make('div', { className: 'cards' }), dots = make('div', { className: 'dots' });
  const arrow = (name, by, label) => {
    const button = make('button', { type: 'button', className: 'arrow', innerHTML: icon(name), onclick: () => step(by) });
    button.setAttribute('aria-label', label);
    return button;
  };
  const dressCard = (button, label, item) => {
    button.setAttribute('aria-label', item.name);
    fill(label, nameOf(item));
    if (item.color) button.style.setProperty('--tone', item.color);
  };
  let at = 0, goal = -1; // the card in the middle, and the one it is on its way to
  const cards = items.map((item, i) => {
    const button = make('button', { type: 'button', tabIndex: -1, innerHTML: art(item) }), line = make('span'), corner = make('span', { className: 'badge' });
    const label = make('b');
    if (named) button.append(label);
    dressCard(button, label, item);
    button.append(line, corner);
    button.onclick = () => (i === at ? onPick() : slide(i));
    dots.append(make('i'));
    return { button, label, line, corner };
  });
  row.append(...cards.map(({ button }) => button));
  const below = make('div', { className: 'below' });
  below.append(arrow('back', -1, 'Previous'), dots, arrow('next', 1, 'Next'));
  box.append(row, below);

  const middle = ({ button }) => button.offsetLeft + button.offsetWidth / 2 - row.clientWidth / 2;
  const mark = (i) => {
    at = i;
    cards.forEach(({ button }, n) => { button.classList.toggle('on', n === i); dots.children[n].classList.toggle('on', n === i); });
  };
  function slide(i, behavior = calm ? 'instant' : 'smooth') {
    goal = i;
    row.scrollTo({ left: middle(cards[i]), behavior });
    if (i === at) return;
    mark(i);
    onMove();
  }
  function step(by) { slide((at + by + items.length) % items.length); }
  let rest = 0, held = false; // a finger is on it
  const settle = () => { clearTimeout(rest); if (!held) rest = setTimeout(onStop, 180); };
  row.addEventListener('touchstart', () => { held = true; clearTimeout(rest); }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) row.addEventListener(type, (e) => { held = e.touches.length > 0; settle(); });
  row.addEventListener('scroll', () => {
    settle();
    const far = (card) => Math.abs(middle(card) - row.scrollLeft);
    const i = cards.reduce((best, card, n) => (far(card) < far(cards[best]) ? n : best), 0);
    if (goal >= 0 && i !== goal) return; // still passing the cards in between
    goal = -1;
    if (i !== at) { mark(i); onMove(); }
  });
  // A finger or the wheel takes over from wherever it was going.
  for (const type of ['pointerdown', 'wheel']) row.addEventListener(type, () => { goal = -1; }, { passive: true });
  // It has no width while hidden, and turning the phone changes the widths. Put the same card back in the middle.
  new ResizeObserver(() => { if (row.clientWidth) slide(at, 'instant'); }).observe(row);

  return {
    step,
    get item() { return items[at]; },
    // Writes the notes and badges again
    write() { items.forEach((item, i) => { fill(cards[i].line, note(item)); fill(cards[i].corner, badge(item)); }); },
    // An item has changed: draws its card again
    redraw(item) {
      const { button, label } = cards[items.indexOf(item)];
      button.querySelector('svg').outerHTML = art(item);
      dressCard(button, label, item);
      this.write();
    },
    // Puts this item in the middle, and writes the notes again.
    set(id) { this.write(); items.forEach((item, i) => { if (item.id === id) mark(i); }); },
  };
}

// The way through the menu: what you play, where, and in what. on is the step you are at, and name the place you picked before it.
export function drawSteps(box, mode, placed, on, name) {
  fill(box, [pic(mode.icon), placed && pic('map'), pic('car')].filter(Boolean).flatMap((step, i, all) => {
    const last = i === all.length - 1, here = on === (last ? 'cars' : i ? 'maps' : 'start');
    return [i > 0 && { arrow: true }, { ...step, off: !here }, on === 'cars' && placed && i === 1 && name];
  }));
}

// A colour or a trail as a round button. A locked one shows how many stars it takes.
const looks = (item) => {
  const { color, rainbow, colors, sides, dashes } = item, all = 'hsl(0 100% 64%), hsl(60 100% 64%), hsl(120 100% 64%), hsl(180 100% 64%), hsl(240 100% 64%), hsl(300 100% 64%), hsl(360 100% 64%)';
  if (item.kind === 'paint') return rainbow ? `conic-gradient(${all})` : color;
  if (rainbow) return `linear-gradient(90deg, ${all})`;
  if (sides) return `linear-gradient(${sides[0]} 42%, #05080f 42% 58%, ${sides[1]} 58%)`;
  if (dashes) return `repeating-linear-gradient(90deg, ${colors[0]} 0 5px, #05080f 5px 8px, ${colors[1]} 8px 13px, #05080f 13px 16px)`;
  return `linear-gradient(90deg, ${colors.join(', ')})`;
};
export function createDot(item, open, onPick) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: `dot ${item.kind}`, onclick: onPick }), face = document.createElement('i');
  face.style.background = looks(item);
  button.append(face);
  button.setAttribute('aria-label', `${item.kind} ${item.id}${open ? '' : `, ${item.stars} stars`}`);
  if (!open) {
    button.classList.add('locked');
    fill(button.appendChild(document.createElement('span')), pic('lock'), item.stars);
  }
  return button;
}

// The colours and the trails under the cars. own: the colour of the vehicle itself, for the first of the colours.
export function drawLooks(box, rewards, own, onPick) {
  box.replaceChildren(...[['paint', PAINTS], ['trail', TRAILS]].map(([kind, list]) => {
    const row = Object.assign(document.createElement('div'), { className: 'row', innerHTML: icon(kind) });
    list.forEach((item, i) => {
      const open = rewards.open(kind, i), first = kind === 'paint' ? { color: own } : { colors: ['#ff1f4b', '#5a0a1c'] };
      const dot = createDot({ ...(i ? item : { ...item, ...first }), kind }, open, () => { if (rewards.pick(kind, i)) onPick(); else dot.animate([{ translate: '-4px' }, { translate: '4px' }, { translate: '0' }], { duration: 90, iterations: 3 }); });
      dot.classList.toggle('on', rewards.on[kind] === i);
      dot.setAttribute('aria-pressed', rewards.on[kind] === i);
      row.append(dot);
    });
    return row;
  }));
}
