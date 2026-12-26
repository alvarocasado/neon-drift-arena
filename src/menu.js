// The menu's carousels, and what is drawn on their cards.
import { arenaOf } from './arena.js';
import { calm } from './paint.js';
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

// What you can play. The id of free drive is also its place, see sim.js.
export const MODES = [
  { id: 'race', name: 'Race', about: 'Three laps, three rivals', art: drawing('#28f0e0', `<path d="M28 8h52v33h-52zM28 8v48"/><path d="${squares}" fill="#28f0e0" stroke="none"/>`) },
  { id: 'fight', name: 'Arena', about: 'Most knockouts wins', art: drawing('#ff3d7f', '<circle cx="50" cy="30" r="19"/><path d="M50 3v16M50 41v16M23 30h16M61 30h16"/>') },
  { id: 'football', name: 'Football', about: 'Two against two', art: drawing('#3dffa2', '<circle cx="50" cy="30" r="24"/><path d="M50 20l10 7-4 11H44l-4-11zM50 20V6M60 27l13-5M56 38l8 11M44 38l-8 11M40 27l-13-5"/>') },
  { id: 'arena', name: 'Free drive', about: 'Just you, no rivals', art: drawing('#ffb43d', '<path d="M14 54C22 22 44 48 54 28S74 12 88 6M26 56C34 34 50 56 64 36S80 22 92 17"/>') },
];
export const drawRoad = ({ id, color }) => road(trackOf(id), color);
export const drawArena = ({ id }) => field(arenaOf(id));

// A carousel: swipe it, tap a card at the side, or call step. The card in the middle is the one you pick.
// box: the element to fill. items: things with an id and a name. art gives an item's picture as HTML, and note the
// line below its name. onMove is called when another card comes to the middle, onStop when the row has come to rest,
// and onPick when you tap the card in the middle.
export function createCarousel(box, items, { art, note = () => '', onMove, onStop, onPick }) {
  const make = (tag, more) => Object.assign(document.createElement(tag), more);
  const row = make('div', { className: 'cards' }), dots = make('div', { className: 'dots' });
  const arrow = (textContent, by, label) => {
    const button = make('button', { type: 'button', className: 'arrow', textContent, onclick: () => step(by) });
    button.setAttribute('aria-label', label);
    return button;
  };
  let at = 0, goal = -1; // the card in the middle, and the one it is on its way to
  const cards = items.map((item, i) => {
    const button = make('button', { type: 'button', tabIndex: -1, innerHTML: art(item) }), line = make('span');
    button.append(make('b', { textContent: item.name }), line);
    button.onclick = () => (i === at ? onPick() : slide(i));
    dots.append(make('i'));
    return { button, line };
  });
  row.append(...cards.map(({ button }) => button));
  box.append(row, dots, arrow('‹', -1, 'Previous'), arrow('›', 1, 'Next'));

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
    // Puts this item in the middle, and writes the notes again.
    set(id) { items.forEach((item, i) => { cards[i].line.textContent = note(item); if (item.id === id) mark(i); }); },
  };
}
