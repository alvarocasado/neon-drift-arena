// The map cards in the menu: each shows the shape of the road and your best time there.
import { MAPS } from './maps.js';
import { trackOf } from './track.js';

const card = (id) => `map-${id}`;
export const cards = MAPS.map((map) => [card(map.id), map.name]);

// The road as a small drawing. A bridge is drawn again on top, with a gap beside it.
function shape({ list }, color) {
  const xs = list.map((p) => p.x), zs = list.map((p) => p.z), edge = 16;
  const x0 = Math.min(...xs) - edge, z0 = Math.min(...zs) - edge;
  const line = (points) => points.map((p) => `${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join('L');
  const over = line(list.filter((p) => p.deck === 1));
  return `<svg viewBox="${x0} ${z0} ${Math.max(...xs) + edge - x0} ${Math.max(...zs) + edge - z0}" aria-hidden="true" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="round">
    <path d="M${line(list)}Z"/>${over && `<path d="M${over}" stroke="#05080f" stroke-width="13"/><path d="M${over}"/>`}</svg>`;
}

// box: the element to fill. onPick gets the id of the map. note gives the line below a map's name.
export function createCards(box, { onPick, note }) {
  const notes = MAPS.map(({ id, name, color }) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', id: card(id), innerHTML: shape(trackOf(id), color) });
    const line = document.createElement('span');
    button.append(Object.assign(document.createElement('b'), { textContent: name }), line);
    button.onclick = () => onPick(id);
    box.append(button);
    return () => { line.textContent = note(id); };
  });
  return { refresh() { for (const write of notes) write(); }, id: card };
}
