// Text and map on top of the race. Nothing here changes the game.
import { TRACK } from './track.js';
import { LAPS } from './sim.js';
import { ITEMS } from './powerups.js';

const $ = (id) => document.getElementById(id);
const PLACES = ['1st', '2nd', '3rd', '4th'];
export const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

const KEY = 'neon-drift-best';
const best = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };

export function createHud() {
  const shown = {};
  const write = (id, text) => { if (shown[id] !== text) $(id).textContent = shown[id] = text; };

  // Map: the road is drawn once, the dots every frame.
  const map = $('map'), g = map.getContext('2d');
  const W = 118, H = 88, sharp = Math.min(devicePixelRatio || 1, 2);
  map.width = W * sharp;
  map.height = H * sharp;
  const xs = TRACK.list.map((p) => p.x), zs = TRACK.list.map((p) => p.z);
  const x0 = Math.min(...xs), z0 = Math.min(...zs);
  const scale = Math.min((W - 14) / (Math.max(...xs) - x0), (H - 14) / (Math.max(...zs) - z0));
  const spot = (x, z) => [7 + (x - x0) * scale, 7 + (z - z0) * scale];
  const road = new Path2D();
  TRACK.list.forEach((p, i) => road[i ? 'lineTo' : 'moveTo'](...spot(p.x, p.z)));
  road.closePath();

  const drawMap = (sim) => {
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = '#2b6f85';
    g.stroke(road);
    for (const r of [...sim.racers].reverse()) { // you last, on top
      const p = sim.pose(r);
      g.beginPath();
      g.arc(...spot(p.x, p.z), r === sim.racers[0] ? 5 : 3.5, 0, 7);
      g.fillStyle = r.color;
      g.fill();
    }
  };

  // What to say in the middle about things happening to you.
  const trouble = (sim) => {
    const you = sim.racers[0];
    return you.gear.jam ? 'Scrambled' : sim.missiles.some((m) => m.by !== you && m.aim === you.car.body) ? 'Missile behind you' : '';
  };

  return {
    // The power-up you hold. key is the key that uses it, when there is a keyboard.
    held(item, key) {
      const name = ITEMS[item]?.name ?? '';
      write('held', name && key ? `${name}, press ${key}` : name);
      write('use', name || 'Item');
      $('use').classList.toggle('empty', !name);
      return name;
    },

    enter(sim) {
      $('race').hidden = $('map').hidden = sim.place !== 'track';
      write('call', '');
    },

    draw(sim) {
      write('kmh', String(Math.round(Math.hypot(sim.car.vx, sim.car.vz) * 3.6)));
      const { boost } = sim.racers[0].gear;
      $('meter').firstElementChild.style.transform = `scaleX(${boost.toFixed(3)})`;
      $('meter').classList.toggle('full', boost > 0.99);
      write('driftNow', sim.driftTime > 0.4 ? `${sim.driftTime.toFixed(1)} s` : '');
      write('driftBest', sim.place === 'arena' && sim.bestDrift > 0.4 ? `Longest drift ${sim.bestDrift.toFixed(1)} s` : '');
      if (sim.place !== 'track') return;
      write('place', PLACES[sim.order().indexOf(sim.racers[0])]);
      write('lap', `Lap ${sim.lap()} of ${LAPS}`);
      write('clock', time(Math.max(0, sim.clock)));
      const { clock } = sim, you = sim.racers[0], lost = sim.wrongWay > 1;
      const last = you.laps === LAPS - 1 && clock - you.lapStart < 2;
      write('call', clock < 0 ? String(Math.ceil(-clock)) : clock < 1 ? 'Go' : lost ? 'Wrong way' : trouble(sim) || (last ? 'Last lap' : ''));
      $('call').classList.toggle('small', clock >= 1);
      drawMap(sim);
    },

    // A pink flash around the edge when you are hit.
    hurt() { $('hurt').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }); },

    results(sim) {
      const order = sim.order(), you = sim.racers[0];
      write('won', order[0] === you ? 'You won' : `You came ${PLACES[order.indexOf(you)]}`);
      const text = order.map((r) => (r.finish ? time(r.finish) : 'still racing'));
      if (shown.order === text.join()) return;
      shown.order = text.join();
      $('order').replaceChildren(...order.map((r, i) => {
        const li = document.createElement('li');
        li.className = r === you ? 'you' : '';
        for (const part of [i + 1, r.name, text[i]]) li.append(Object.assign(document.createElement('span'), { textContent: part }));
        return li;
      }));
    },

    // Remember your best times on this device.
    save(sim) {
      const you = sim.racers[0], old = best(), beat = (a, b) => !b || a < b;
      const race = beat(you.finish, old.race), lap = beat(you.bestLap, old.lap);
      write('record', `Best lap ${time(you.bestLap)}${old.race && race ? '. Your fastest race yet' : old.lap && lap ? '. Your fastest lap yet' : ''}`);
      const change = sim.level / sim.before;
      write('next', change > 1.03 ? 'The drivers will be quicker next time.' : change < 0.97 ? 'The drivers will take it a little easier next time.' : '');
      try { localStorage.setItem(KEY, JSON.stringify({ race: race ? you.finish : old.race, lap: lap ? you.bestLap : old.lap, level: sim.level, races: sim.races })); } catch { /* private browsing */ }
    },
    // Your last races on this device. Before they were kept, only the level was.
    races: () => { const { races, level } = best(); return races ?? (level ? [level] : []); },
    showBest() {
      const { race, lap } = best();
      write('best', race ? `Your best race ${time(race)}, best lap ${time(lap)}` : '');
    },
  };
}
