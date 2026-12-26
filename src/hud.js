// Text and map on top of the race. Nothing here changes the game.
import { LAPS } from './sim.js';
import { ITEMS } from './powerups.js';
import { $, kept } from './page.js';

const PLACES = ['1st', '2nd', '3rd', '4th'];
const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

const KEY = 'neon-drift-best';
// What this device remembers: { races, level, maps: { <map>: { race, lap } } }. Before there were
// more maps, the times of the first one stood on their own.
const best = () => {
  try {
    const { race, lap, maps, ...rest } = JSON.parse(kept.get(KEY)) ?? {};
    return { ...rest, maps: maps ?? (race ? { city: { race, lap } } : {}) };
  } catch { return { maps: {} }; }
};

export function createHud() {
  const shown = {};
  const write = (id, text) => { if (shown[id] !== text) $(id).textContent = shown[id] = text; };

  // Map: the shape of the road is made once for each race map, the dots move every frame.
  const map = $('map'), g = map.getContext('2d');
  const W = 118, H = 88, sharp = Math.min(devicePixelRatio || 1, 2);
  map.width = W * sharp;
  map.height = H * sharp;
  let road, over, spot;
  const drawRoad = ({ list }) => {
    const xs = list.map((p) => p.x), zs = list.map((p) => p.z);
    const x0 = Math.min(...xs), z0 = Math.min(...zs), wide = Math.max(...xs) - x0, high = Math.max(...zs) - z0;
    const scale = Math.min((W - 14) / wide, (H - 14) / high), left = W - 7 - wide * scale;
    spot = (x, z) => [left + (x - x0) * scale, 7 + (z - z0) * scale];
    road = new Path2D();
    list.forEach((p, i) => road[i ? 'lineTo' : 'moveTo'](...spot(p.x, p.z)));
    road.closePath();
    over = new Path2D(); // the bridge, drawn again on top with a gap beside it
    list.filter((p) => p.deck === 1).forEach((p, i) => over[i ? 'lineTo' : 'moveTo'](...spot(p.x, p.z)));
  };

  const drawMap = (sim) => {
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round';
    for (const [path, width, color] of [[road, 5, '#2b6f85'], [over, 9, '#05080f'], [over, 5, '#2b6f85']]) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke(path);
    }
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
      $('race').hidden = $('map').hidden = !sim.track;
      if (sim.track) drawRoad(sim.track);
      write('call', '');
    },

    draw(sim) {
      write('kmh', String(Math.round(Math.hypot(sim.car.vx, sim.car.vz) * 3.6)));
      const { boost } = sim.racers[0].gear;
      $('meter').firstElementChild.style.transform = `scaleX(${boost.toFixed(3)})`;
      $('meter').classList.toggle('full', boost > 0.99);
      write('driftNow', sim.driftTime > 0.4 ? `${sim.driftTime.toFixed(1)} s` : '');
      write('driftBest', !sim.track && sim.bestDrift > 0.4 ? `Longest drift ${sim.bestDrift.toFixed(1)} s` : '');
      if (!sim.track) return;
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
      const you = sim.racers[0], all = best(), old = all.maps[sim.place] ?? {}, beat = (a, b) => !b || a < b;
      const race = beat(you.finish, old.race), lap = beat(you.bestLap, old.lap);
      write('record', `Best lap ${time(you.bestLap)}${old.race && race ? '. Your fastest race yet' : old.lap && lap ? '. Your fastest lap yet' : ''}`);
      const change = sim.level / sim.before;
      write('next', change > 1.03 ? 'The drivers will be quicker next time.' : change < 0.97 ? 'The drivers will take it a little easier next time.' : '');
      kept.set(KEY, JSON.stringify({
        level: sim.level, races: sim.races,
        maps: { ...all.maps, [sim.place]: { race: race ? you.finish : old.race, lap: lap ? you.bestLap : old.lap } },
      }));
    },
    // Your last races on this device. Before they were kept, only the level was.
    races: () => { const { races, level } = best(); return races ?? (level ? [level] : []); },
    showBest(place) {
      const { race, lap } = best().maps[place] ?? {};
      write('best', race ? `Your best race here ${time(race)}, best lap ${time(lap)}` : '');
    },
  };
}
