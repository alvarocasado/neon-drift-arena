// Bits of neon paper for a win. They fall once and clear themselves away.
import { calm } from './paint.js';

const PAPER = ['#28f0e0', '#ff3d7f', '#ffd35a', '#b4ff3a', '#a98bff'];

export function cheer(box, count = 44) {
  box.querySelector('.paper')?.remove();
  if (calm) return;
  const paper = Object.assign(document.createElement('span'), { className: 'paper' });
  const wide = box.clientWidth, high = box.clientHeight, falls = [];
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('i'), side = i % 2 ? 1 : -1; // from both lower corners, up and in, and then down
    bit.style.background = PAPER[i % PAPER.length];
    paper.append(bit);
    const from = side < 0 ? -10 : wide + 10, over = from - side * wide * (0.12 + Math.random() * 0.5), top = high * (0.05 + Math.random() * 0.4), turn = (Math.random() - 0.5) * 1400;
    falls.push([bit, [
      { transform: `translate(${from}px, ${high * 0.8}px)`, easing: 'cubic-bezier(.1, .7, .4, 1)' },
      { transform: `translate(${over}px, ${top}px) rotate(${turn / 2}deg) rotateX(400deg)`, offset: 0.35, easing: 'cubic-bezier(.5, 0, .8, .6)' },
      { transform: `translate(${over - side * 40}px, ${high + 30}px) rotate(${turn}deg) rotateX(1300deg)` },
    ], { duration: 2200 + Math.random() * 1400, delay: Math.random() * 250, fill: 'both' }]);
  }
  box.prepend(paper);
  Promise.allSettled(falls.map(([bit, ...how]) => bit.animate(...how).finished)).then(() => paper.remove());
}
