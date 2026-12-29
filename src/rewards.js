// Stars for a good result, and what they unlock: colours for the car and light trails behind it. They change the look, never the driving.
import { MAPS } from './maps.js';
import { kept } from './page.js';
import { CARS } from './vehicles.js';

const STARS_KEY = 'neon-drift-stars', PAINT_KEY = 'neon-drift-paint', TRAIL_KEY = 'neon-drift-trail', DAILY_KEY = 'neon-drift-daily';

// stars: how many you need in all. The first of each is what everyone starts with: the vehicle's own colour and red lights.
export const PAINTS = [
  { id: 'own', stars: 0 },
  { id: 'lime', stars: 3, color: '#b4ff3a' },
  { id: 'blue', stars: 10, color: '#3d7dff' },
  { id: 'ice', stars: 21, color: '#f0f6ff' },
  { id: 'red', stars: 36, color: '#ff3b1f' },
  { id: 'rainbow', stars: 60, color: '#ff5fd0', rainbow: true },
];
// colors: from the car to the end of the trail. sides: one for the left line and one for the right.
export const TRAILS = [
  { id: 'own', stars: 0 },
  { id: 'aqua', stars: 6, colors: ['#5ff5ff', '#2a5bff'] },
  { id: 'candy', stars: 15, sides: ['#ff5fae', '#28f0e0'] },
  { id: 'pulse', stars: 28, colors: ['#ffffff', '#a05bff'], dashes: true },
  { id: 'flame', stars: 45, colors: ['#fff2a0', '#ff3a1f'] },
  { id: 'rainbow', stars: 80, rainbow: true },
];
// All colours a car can have, by number: those of the vehicles, then the paints. Friends' devices send these numbers.
export const COLORS = [...CARS.map(({ color }) => ({ color })), ...PAINTS.slice(1)];

// How a car looks travels to friends as three numbers: the vehicle, its colour and its trail.
const among = (list, n) => Number.isInteger(n) && n >= 0 && n < list.length;
export const isLook = (look) => Array.isArray(look) && look.length === 3 && among(CARS, look[0]) && among(COLORS, look[1]) && among(TRAILS, look[2]);

export const PRIZES = [...PAINTS.map((item) => ({ ...item, kind: 'paint' })), ...TRAILS.map((item) => ({ ...item, kind: 'trail' }))]
  .filter(({ stars }) => stars).sort((a, b) => a.stars - b.stars);

// Three for the winner, then two and one. In football there are only two places.
export const starsFor = (place, football = false) => (football ? [3, 1] : [3, 2, 1])[place] ?? 0;

// Every day another race map has a star on its card. The first win there that day brings this many stars more.
export const BONUS = 3;
// The day where the player is, as a number that goes up by one at midnight, and the map of that day
export function goalOf(now) {
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5;
  return { day, map: MAPS[day % MAPS.length].id };
}

export const openedBy = (before, now) => PRIZES.filter(({ stars }) => stars > before && stars <= now);
// The next prize, and how far you are on the way to it from the one before
export function ahead(now) {
  const next = PRIZES.find(({ stars }) => stars > now);
  if (!next) return null;
  const from = Math.max(0, ...PRIZES.filter(({ stars }) => stars <= now).map(({ stars }) => stars));
  return { prize: next, share: (now - from) / (next.stars - from) };
}

const LIST = { paint: PAINTS, trail: TRAILS }, KEYS = { paint: PAINT_KEY, trail: TRAIL_KEY };
export function createRewards() {
  let stars = Math.max(0, Math.floor(Number(kept.get(STARS_KEY))) || 0);
  let reached = Number(kept.get(DAILY_KEY)); // the last day whose goal you won
  const open = (kind, i) => LIST[kind][i]?.stars <= stars;
  // Which of each you have on, as numbers in the lists
  const on = Object.fromEntries(Object.keys(LIST).map((kind) => {
    const i = LIST[kind].findIndex(({ id }) => id === kept.get(KEYS[kind]));
    return [kind, i > 0 && open(kind, i) ? i : 0];
  }));
  return {
    on, open,
    get stars() { return stars; },
    // Your car's colour as a number in COLORS
    color: (car) => (on.paint ? CARS.length - 1 + on.paint : car),
    pick(kind, i) {
      if (!open(kind, i)) return false;
      on[kind] = i;
      kept.set(KEYS[kind], LIST[kind][i].id);
      return true;
    },
    // The next one you have, for a button that goes through them
    cycle(kind) {
      const { length } = LIST[kind];
      let i = on[kind];
      do i = (i + 1) % length; while (!open(kind, i));
      this.pick(kind, i);
    },
    // The goal of today, or null once you have won it
    goal(now = new Date()) {
      const goal = goalOf(now);
      return goal.day === reached ? null : goal;
    },
    // The stars a goal brings when you win there, once
    reach(goal) {
      if (!goal || goal.day === reached) return 0;
      reached = goal.day;
      kept.set(DAILY_KEY, String(reached));
      return BONUS;
    },
    earn(more) {
      const before = stars;
      stars += more;
      kept.set(STARS_KEY, String(stars));
      return { more, fresh: openedBy(before, stars) };
    },
  };
}
