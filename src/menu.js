// The carousel in the menu, for the race maps and the arenas: each card shows its shape and your best result there.
import { arenaOf } from './arena.js';
import { ARENAS } from './arenas.js';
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

const shape = ({ id, color }) => (ARENAS.some((a) => a.id === id) ? field(arenaOf(id)) : road(trackOf(id), color));

// A carousel: swipe it, tap a card at the side, or call step. The card in the middle is the one you pick.
// box: the element to fill. places: MAPS or ARENAS. note gives the line below a place's name.
// onMove is called when another card comes to the middle, onStop when the row has come to rest, and onPick when you tap the one that is there.
export function createCarousel(box, places, { note, onMove, onStop, onPick }) {
  const dots = Object.assign(document.createElement('div'), { className: 'dots' });
  let at = 0, goal = -1; // the card in the middle, and the one it is on its way to
  const cards = places.map((place, i) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, innerHTML: shape(place) });
    const line = document.createElement('span');
    button.append(Object.assign(document.createElement('b'), { textContent: place.name }), line);
    button.onclick = () => (i === at ? onPick() : slide(i));
    dots.append(document.createElement('i'));
    return { button, line };
  });
  box.append(...cards.map(({ button }) => button));
  box.after(dots);

  const middle = ({ button }) => button.offsetLeft + button.offsetWidth / 2 - box.clientWidth / 2;
  const mark = (i) => {
    at = i;
    cards.forEach(({ button }, n) => { button.classList.toggle('on', n === i); dots.children[n].classList.toggle('on', n === i); });
  };
  function slide(i, behavior = calm ? 'instant' : 'smooth') {
    goal = i;
    box.scrollTo({ left: middle(cards[i]), behavior });
    if (i === at) return;
    mark(i);
    onMove();
  }
  let rest = 0, held = false; // a finger is on it
  const settle = () => { clearTimeout(rest); if (!held) rest = setTimeout(onStop, 180); };
  box.addEventListener('touchstart', () => { held = true; clearTimeout(rest); }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) box.addEventListener(type, (e) => { held = e.touches.length > 0; settle(); });
  box.addEventListener('scroll', () => {
    settle();
    const far = (card) => Math.abs(middle(card) - box.scrollLeft);
    const i = cards.reduce((best, card, n) => (far(card) < far(cards[best]) ? n : best), 0);
    if (goal >= 0 && i !== goal) return; // still passing the cards in between
    goal = -1;
    if (i !== at) { mark(i); onMove(); }
  });
  // A finger or the wheel takes over from wherever it was going.
  for (const type of ['pointerdown', 'wheel']) box.addEventListener(type, () => { goal = -1; }, { passive: true });
  // Turning the phone changes the widths, so put the same card back in the middle.
  new ResizeObserver(() => { if (box.clientWidth) slide(at, 'instant'); }).observe(box);

  return {
    get place() { return places[at]; },
    step(by) { slide((at + by + places.length) % places.length); },
    // Shows or hides it, with this place in the middle.
    show(id) {
      box.hidden = dots.hidden = id === undefined;
      if (id === undefined) return;
      places.forEach((place, i) => { cards[i].line.textContent = note(place.id); if (place.id === id) mark(i); });
    },
  };
}
