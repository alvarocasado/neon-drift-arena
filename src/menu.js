// The cards in the menu, for the race maps and the arenas: each shows its shape and your best result there.
import { arenaOf } from './arena.js';
import { ARENAS } from './arenas.js';
import { trackOf } from './track.js';

const card = (id) => `map-${id}`;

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

// box: the element to fill. places: MAPS or ARENAS. onPick gets the id of the place. note gives the line below its name.
// names is for the phone joystick, which shows the same choice as buttons.
export function createCards(box, places, { onPick, note }) {
  const notes = places.map((place) => {
    const { id, name } = place;
    const button = Object.assign(document.createElement('button'), { type: 'button', id: card(id), innerHTML: shape(place) });
    const line = document.createElement('span');
    button.append(Object.assign(document.createElement('b'), { textContent: name }), line);
    button.onclick = () => onPick(id);
    box.append(button);
    return () => { line.textContent = note(id); };
  });
  return { refresh() { for (const write of notes) write(); }, id: card, names: places.map(({ id, name }) => [card(id), name]) };
}
