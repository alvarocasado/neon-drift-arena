// The game speaks in pictures, so nobody needs to read English to play. All of them are our own drawings on a 24 by 24 grid,
// in the colour of the text around them. The names double as what a screen reader says.
const solid = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`, line = (d) => `<path d="${d}"/>`;
const ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, spot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const STAR = 'M12 2.6l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.2 1.2-6.6L2.5 9.6l6.6-.9z';
const CAR = 'M3 16.5v-3.2l2.2-1.2L7.4 8h7l3.4 4 3.2 1.1v3.4z';

const ICONS = {
  // Buttons
  play: solid('M7 4l13 8-13 8z'), skip: solid('M4 5l8 7-8 7zM12 5l8 7-8 7z'), next: line('M9 5l7 7-7 7'), back: line('M15 5l-7 7 7 7'), undo: line('M9 4L3.5 9.5 9 15M4 9.5h10a6 5.2 0 0 1 0 10.5h-4'), check: line('M4.5 12.5l5 5 10-11'), close: line('M6 6l12 12M18 6L6 18'),
  home: line('M3.5 11.5L12 4l8.5 7.5M6 10v10h12V10M10 20v-6h4v6'),
  again: line('M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.6 2.6v4.3h-4.3'),
  pause: solid('M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z'),
  sound: solid('M3 9h4l5-4.5v15L7 15H3z') + line('M15.5 9a4 4 0 0 1 0 6M18 6a8.3 8.3 0 0 1 0 12'),
  music: line('M9 18V5.5l11-2.5v12.5') + line('M9 9.5L20 7') + spot(6.4, 18, 2.8) + spot(17.4, 15.5, 2.8),
  mute: solid('M3 9h4l5-4.5v15L7 15H3z') + line('M16 9.5l5 5M21 9.5l-5 5'),
  help: line('M8.5 8.5a3.6 3.6 0 1 1 5.3 3.2c-1.2.7-1.8 1.3-1.8 2.8') + spot(12, 18.6, 1.4),
  share: line('M12 15V3.5M8 7l4-3.5L16 7M6 11H5v9.5h14V11h-1'),
  map: line('M3 6l6-2.5 6 2.5 6-2.5v14.5l-6 2.5-6-2.5-6 2.5zM9 3.5V18M15 6v14.5'),
  day: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/>' + line('M3.5 10h17M8 2.5v4.5M16 2.5v4.5') + spot(12, 15.3, 2),
  view: line('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z') + ring(12, 12, 2.8),
  above: line('M2.5 8S6 3 12 3s9.5 5 9.5 5-3.5 4.5-9.5 4.5S2.5 8 2.5 8zM12 15.5v5.5M9 18.5l3 3 3-3') + spot(12, 7.8, 1.9),
  // Who and what
  friends: ring(9, 8, 3.4) + line('M2.5 20c0-4 2.8-6.2 6.5-6.2s6.5 2.2 6.5 6.2M16 5a3.3 3.3 0 0 1 0 6.2M18.3 14.3c2 .8 3.2 2.7 3.2 5.7'),
  you: ring(12, 7.5, 3.9) + line('M4.5 20.5c0-4.5 3.2-6.8 7.5-6.8s7.5 2.3 7.5 6.8'),
  robot: '<rect x="4.5" y="8" width="15" height="11" rx="2.5"/>' + line('M12 8V4.5M2 12v3.5M22 12v3.5M9.5 16h5') + spot(12, 3.8, 1.5) + spot(9, 12.3, 1.3) + spot(15, 12.3, 1.3),
  phone: '<rect x="1.5" y="6" width="21" height="12" rx="2.5"/>' + ring(8, 12, 2.6) + spot(15.2, 13.8, 1.4) + spot(18.6, 10.4, 1.4),
  screen: '<rect x="2" y="4" width="20" height="13" rx="2"/>' + line('M8 21h8M12 17v4'),
  tablet: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/>' + line('M10 17h4'), laptop: '<rect x="4.5" y="4.5" width="15" height="10.5" rx="1.5"/>' + line('M2 19h20'),
  scan: line('M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5') + solid('M7 7h4v4H7zM13 7h4v4h-4zM7 13h4v4H7zM13 13h2v2h-2zM15 15h2v2h-2z'),
  web: ring(12, 12, 9) + line('M3 12h18M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18'),
  lost: line('M4 4l16 16M2.5 9.5a14 14 0 0 1 4-2.6M10.5 5.6A14 14 0 0 1 21.5 9.5M6 13.2a9 9 0 0 1 4.2-2.3M15 11.5a9 9 0 0 1 3 1.7') + spot(12, 18.5, 1.7),
  wait: line('M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9'),
  car: line(CAR) + ring(7.5, 17, 2) + ring(16.5, 17, 2),
  // Driving
  steer: line('M8 6l-5.5 6L8 18M16 6l5.5 6-5.5 6M2.5 12h19') + spot(12, 12, 3.2),
  boost: line('M12.5 2.5c.5 4-5.5 6.5-5.5 12a5.3 5.3 0 0 0 10.5.5c0-3-1.5-4.5-2-6.5-1 .8-1.5 1.7-1.5 3-1.5-1.5-2.5-5-1.5-9z'),
  fire: ring(12, 12, 6.5) + line('M12 2v6M12 16v6M2 12h6M16 12h6'),
  brake: line('M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8z') + line('M12 7v9.5M8 12.8l4 4 4-4'),
  item: '<rect x="4" y="4" width="16" height="16" rx="4" stroke-dasharray="3.2 3.4"/>' + spot(12, 12, 2.2),
  drift: line('M4 21c1-7 5-9 5-13M10.5 21c1-6 5-8 5-12') + solid('M7.5 2.5l10-.5 2 5.5-10 .5z'),
  // The power-ups, as on their signs in the game
  nitro: line('M5.5 5l7 7-7 7M12.5 5l7 7-7 7'),
  shield: line('M12 3l8 3c0 7-2.5 12-8 15-5.5-3-8-8-8-15z'),
  missile: line('M4.5 19.5L18.5 5.5M9.5 5h9.5v9.5'),
  oil: line('M12 2.5c4 5.5 6.5 8.5 6.5 12.2a6.5 6.5 0 0 1-13 0C5.5 11 8 8 12 2.5z'),
  emp: line('M13.5 2L6 13.5h5.5L9.5 22 18 10h-5.5z'),
  // The score
  race: line('M5 22V3h15v11H5') + solid('M5 3h5v3.7H5zM15 3h5v3.7h-5zM10 6.7h5v3.6h-5zM5 10.3h5V14H5zM15 10.3h5V14h-5z'),
  ghost: line('M4.5 21V11a7.5 7.5 0 0 1 15 0v10l-3-2.6-2.4 2.6L12 18.4 9.9 21l-2.4-2.6z') + spot(9.3, 11, 1.5) + spot(14.7, 11, 1.5),
  free: line('M2.5 19C5 7 11 17 14 10s5-6 7.5-6M7.5 21c2.5-7 7.5-2 10.5-8 1.3-2.7 2.2-3.5 3.5-4'),
  football: ring(12, 12, 9.2) + line('M12 7.5l4.2 3-1.6 5H9.4l-1.6-5zM12 7.5V3M16.2 10.5l4.5-1.5M14.6 15.5l2.8 4M9.4 15.5l-2.8 4M7.8 10.5L3.3 9'),
  goal: line('M3 20V5h18v15M3 9.5h18M3 14h18M7.5 5v13M12 5v13M16.5 5v13'),
  lap: line('M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1M18 2.8v4.3h-4.3M6 21.2v-4.3h4.3'),
  clock: ring(12, 13.5, 7.8) + line('M12 9v4.5l3 2M9.5 2.5h5M12 2.5v3'),
  trophy: line('M7 3.5h10V9a5 5 0 0 1-10 0zM7 5H3.5c0 4 1.5 5.5 3.8 5.8M17 5h3.5c0 4-1.5 5.5-3.8 5.8M12 14v4M8 20.5h8M9.5 18h5'),
  star: solid(STAR), knock: line('M12 2l1.8 5.2L19 4.5l-2 5 5 2.5-5 2.5 2 5-5.2-2.7L12 22l-1.8-5.2L5 19.5l2-5L2 12l5-2.5-2-5 5.2 2.7z'),
  heart: solid('M12 21C5 15.5 2.5 12.5 2.5 8.8A4.8 4.8 0 0 1 12 7.5a4.8 4.8 0 0 1 9.5 1.3C21.5 12.5 19 15.5 12 21z'),
  out: line('M5 17.5a8.5 8.5 0 1 1 14 0l-2.5.5v3h-9v-3zM10.5 21v-2.5M13.5 21v-2.5') + spot(8.8, 12, 1.9) + spot(15.2, 12, 1.9),
  turn: line('M7 21V10a5 5 0 0 1 10 0v8M12.5 14l4.5 4.5 4.5-4.5'),
  danger: line('M12 3l10 17.5H2zM12 9.5v5') + spot(12, 17.4, 1.2),
  up: line('M12 20V4M5 11l7-7 7 7'), down: line('M12 4v16M5 13l7 7 7-7'),
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + line('M8 10.5V7.5a4 4 0 0 1 8 0v3'),
  paint: line('M12 3a9 9 0 1 0 0 18c1.8 0 2-1.2 1.5-2.3-.7-1.6.2-3.2 2-3.2H18c1.8 0 3-1.3 3-3.5A9 9 0 0 0 12 3z') + spot(7.5, 12, 1.4) + spot(10, 7.6, 1.4) + spot(15, 7.6, 1.4),
  trail: line('M2 8h9M4.5 12h9M2 16h9') + solid('M13 5.5L22 12l-9 6.5 2.5-6.5z'),
};

export const isIcon = (name) => typeof name === 'string' && Object.hasOwn(ICONS, name);
export const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${isIcon(name) ? ICONS[name] : ''}</svg>`;

// A picture between texts, for fill. more: color, round for a ring around it, or off for one that is still empty, like the seat
// of a friend who may come.
export const pic = (name, more) => ({ pic: name, ...more });
// So many of the same, of which the first ones are taken
export const slots = (name, taken, most) => Array.from({ length: most }, (_, i) => pic(name, { off: i >= taken }));

export const BUSY = { busy: true }; // something turning, while we wait

// Fills an element with texts and pictures, and leaves it alone when nothing changed. Texts never become HTML.
const filled = new WeakMap();
export function fill(box, ...parts) {
  const list = parts.flat(9).filter((part) => part !== '' && part !== null && part !== undefined && part !== false), key = JSON.stringify(list);
  if (filled.get(box) === key) return;
  filled.set(box, key);
  box.replaceChildren(...list.map((part) => {
    if (typeof part !== 'object') return Object.assign(document.createElement('span'), { textContent: part });
    if (part.b !== undefined) return Object.assign(document.createElement('b'), { textContent: part.b, className: part.wide ? 'wide' : '' });
    const holder = document.createElement('i');
    if (part.busy) return Object.assign(holder, { className: 'busy' });
    if (part.arrow) return Object.assign(holder, { className: 'to', innerHTML: icon('next') });
    holder.innerHTML = icon(part.pic);
    holder.className = `pic${part.off ? ' off' : ''}${part.round ? ' round' : ''}`;
    holder.setAttribute('role', 'img');
    holder.setAttribute('aria-label', part.pic);
    if (part.color) holder.style.color = part.color;
    return holder;
  }));
}

// Puts the picture in everything on the page that asks for one with data-icon.
export function dress(root = document) { for (const el of root.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon); }
