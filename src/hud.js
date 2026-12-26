// Text and map on top of the race. Nothing here changes the game.
import { LAPS } from './sim.js';
import { FIGHT } from './fight.js';
import { MATCH } from './football.js';
import { ITEMS } from './powerups.js';
import { $, kept } from './page.js';

const PLACES = ['1st', '2nd', '3rd', '4th'];
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

const KEY = 'neon-drift-best';
// What this device remembers: { races, level, maps: { <map>: { race, lap } }, arena: { skill, places: { <arena>: knockouts } },
// football: { skill, played, won } }. Before there were more maps, the times of the first one stood on their own.
const best = () => {
  try {
    const { race, lap, maps, ...rest } = JSON.parse(kept.get(KEY)) ?? {};
    return { ...rest, maps: maps ?? (race ? { city: { race, lap } } : {}) };
  } catch { return { maps: {} }; }
};

// The names of a team, as a player on this screen reads them
const pair = (sim, team) => sim.racers.filter((r) => r.team === team).map((r) => r.name).join(' and ');

// What one player sees about their own car: speed, boost, health, place and messages.
function createPanel(box) {
  const shown = {}, one = (name) => box.querySelector(`.${name}`);
  const write = (name, text) => { if (shown[name] !== text) one(name).textContent = shown[name] = text; };

  // What to say in the middle about things happening to you.
  const trouble = (sim, you) => ( you.gear.jam ? 'Scrambled' : sim.missiles.some((m) => m.by !== you && m.aim === you.car.body) ? 'Missile behind you' : '');

  // Who you knocked out last, and how long that stays on the screen
  let cheer = { text: '', from: 0 };
  const drawFight = (sim, you) => {
    const { clock } = sim, left = sim.fight.left(clock);
    const cheering = !sim.fight.over && clock > 1 && clock >= cheer.from && clock < cheer.from + 1.8;
    write('place', PLACES[sim.order().indexOf(you)]);
    write('lap', count(you.score, 'knockout'));
    write('clock', time(clock < 0 ? FIGHT.lasts : left));
    one('health').firstElementChild.style.transform = `scaleX(${(you.health / FIGHT.health).toFixed(3)})`;
    one('health').classList.toggle('low', you.health <= 35);
    write('call', clock < 0 ? String(Math.ceil(-clock)) : clock < 1 ? 'Go' : sim.fight.over ? 'Time'
      : you.out ? `Knocked out. Back in ${Math.ceil(you.out)}` : cheering ? cheer.text : trouble(sim, you) || (left < 10 ? `${Math.ceil(left)} s left` : ''));
    one('call').classList.toggle('small', clock >= 1 && !sim.fight.over);
    one('call').classList.toggle('good', !you.out && cheering);
  };

  const drawMatch = (sim, you) => {
    const { match, clock } = sim, yours = match.score[you.team], theirs = match.score[1 - you.team], { scorer } = match, left = match.left(clock);
    const goal = match.own ? 'Own goal' : scorer === you ? 'You scored!' : `${scorer?.name} scored`, good = match.cheer > 0 && match.last === you.team;
    write('place', `${yours} : ${theirs}`);
    write('lap', pair(sim, you.team));
    write('clock', match.extra ? 'Next goal wins' : time(clock < 0 ? MATCH.lasts : left));
    write('call', clock < 0 ? String(Math.ceil(-clock)) : match.over ? 'Time' : match.cheer > 0 ? goal : match.ready > 0 ? 'Ready' : clock < 1 ? 'Go'
      : clock < 4 ? `Shoot at the ${you.team ? 'cyan' : 'pink'} goal` : match.extra && clock < MATCH.lasts + 3 ? 'Next goal wins' : trouble(sim, you) || (left < 10 && !match.extra ? `${Math.ceil(left)} s left` : ''));
    one('call').classList.toggle('small', clock >= 1 && !match.over);
    one('call').classList.toggle('good', good || clock < 4);
  };

  return {
    box,
    write,
    cheer(text, clock) { cheer = { text, from: clock }; },
    enter(sim, you) {
      one('race').hidden = !sim.track && !sim.fight && !sim.match;
      one('health').hidden = !sim.fight;
      write('who', sim.players.length > 1 ? you.name : '');
      one('who').style.color = you.color;
      write('call', '');
      one('call').classList.remove('good');
      cheer.from = -9;
    },
    draw(sim, you) {
      const { car, gear: { boost } } = you, { clock } = sim;
      write('kmh', String(Math.round(Math.hypot(car.vx, car.vz) * 3.6)));
      one('meter').firstElementChild.style.transform = `scaleX(${boost.toFixed(3)})`;
      one('meter').classList.toggle('full', boost > 0.99);
      if (sim.fight) return drawFight(sim, you);
      if (sim.match) return drawMatch(sim, you);
      if (!sim.track) {
        write('call', trouble(sim, you));
        return one('call').classList.add('small');
      }
      write('place', PLACES[sim.order().indexOf(you)]);
      write('lap', `Lap ${sim.lap(you)} of ${LAPS}`);
      write('clock', time(you.finish || Math.max(0, clock)));
      const last = you.laps === LAPS - 1 && clock - you.lapStart < 2, done = you.finish && sim.players.length > 1;
      write('call', clock < 0 ? String(Math.ceil(-clock)) : clock < 1 ? 'Go' : done ? `You came ${PLACES[sim.order().indexOf(you)]}` : you.wrongWay > 1 ? 'Wrong way' : trouble(sim, you) || (last ? 'Last lap' : ''));
      one('call').classList.toggle('small', clock >= 1);
      one('call').classList.toggle('good', Boolean(done));
    },
    // A pink flash around the edge when you are hit.
    hurt() { one('hurt').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }); },
  };
}

export function createHud() {
  const panels = [createPanel($('hud').querySelector('.panel'))];
  const shown = {};
  const write = (id, text) => { if (shown[id] !== text) $(id).textContent = shown[id] = text; };

  // Map: the shape of the road or the arena is made once for each place, the dots move every frame.
  const map = $('map'), g = map.getContext('2d');
  const W = 118, H = 88, sharp = Math.min(devicePixelRatio || 1, 2);
  map.width = W * sharp;
  map.height = H * sharp;
  let road, over, spot;
  const drawPlace = ({ list }) => {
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

  const drawArena = ({ outline, round, boxes }) => {
    drawPlace({ list: outline.map(([x, z]) => ({ x, z })) });
    for (const [x, z, hx, hz] of boxes) {
      const [a, b] = spot(x - hx, z - hz), [c, d] = spot(x + hx, z + hz);
      road.rect(a, b, c - a, d - b);
    }
    for (const [x, z, r] of round) {
      const [a, b] = spot(x, z), wide = spot(x + r, z)[0] - a;
      road.moveTo(a + wide, b);
      road.arc(a, b, wide, 0, 7);
    }
  };

  const drawMap = (sim) => {
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round';
    for (const [path, width, color] of [[road, sim.arena ? 2.5 : 5, '#2b6f85'], [over, 9, '#05080f'], [over, 5, '#2b6f85']]) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke(path);
    }
    for (const r of [...sim.racers].reverse()) { // you last, on top
      if (r.out) continue;
      const p = sim.pose(r);
      g.beginPath();
      g.arc(...spot(p.x, p.z), sim.players.includes(r) ? 5 : 3.5, 0, 7);
      g.fillStyle = r.color;
      g.fill();
    }
    if (sim.match && !sim.match.cheer) {
      const p = sim.match.ball.translation();
      g.beginPath();
      g.arc(...spot(p.x, p.z), 3.5, 0, 7);
      g.fillStyle = '#ffffff';
      g.fill();
    }
  };

  const sayNext = (change, least, better) => write('next', change > least ? `The drivers will be ${better} next time.` : change < -least ? 'The drivers will take it a little easier next time.' : '');
  // Your most knockouts in an arena. Before there were more, those in the first one stood on their own.
  const bestFight = ({ places, most = 0 } = {}, place) => places?.[place] ?? (place === 'yard' ? most : 0);
  const saveFight = (sim) => {
    const { score, falls } = sim.racers[0], all = best(), mine = all.arena ?? {}, most = bestFight(mine, sim.place);
    write('record', `You were knocked out ${falls === 1 ? 'once' : falls === 2 ? 'twice' : `${falls} times`}${most && score > most ? '. Your most knockouts yet' : ''}`);
    sayNext(sim.skill - sim.skillBefore, 0.001, 'tougher');
    kept.set(KEY, JSON.stringify({ ...all, arena: { skill: sim.skill, places: { ...mine.places, yard: bestFight(mine, 'yard'), [sim.place]: Math.max(most, score) } } }));
  };

  const saveMatch = (sim) => {
    const all = best(), { played = 0, won = 0 } = all.football ?? {}, [yours, theirs] = sim.match.score, { goals } = sim.racers[0];
    write('record', goals ? `You scored ${goals === 1 ? 'once' : goals === 2 ? 'twice' : `${goals} times`}` : 'You scored no goals this time');
    sayNext(sim.skill - sim.skillBefore, 0.001, 'tougher');
    kept.set(KEY, JSON.stringify({ ...all, football: { skill: sim.skill, played: played + 1, won: won + (yours > theirs ? 1 : 0) } }));
  };

  return {
    // n: which of the players on this screen
    knockedOut(racer, sim, n) { panels[n].cheer(`You knocked out ${racer.name}`, sim.clock); },
    hurt(n) { panels[n].hurt(); },

    // The power-up a player holds. key is the key that uses it, when there is a keyboard.
    held(n, item, key) {
      const name = ITEMS[item]?.name ?? '';
      panels[n].write('held', name && key ? `${name}, press ${key}` : name);
      if (!n) {
        write('use', name || 'Item');
        $('use').classList.toggle('empty', !name);
      }
      return name;
    },

    enter(sim) {
      $('map').hidden = !sim.track && !sim.fight && !sim.match && sim.racers.length < 2;
      $('use').hidden = Boolean(sim.match); // no power-ups in football
      if (sim.track) drawPlace(sim.track); else drawArena(sim.arena);
      sim.players.forEach((you, n) => {
        if (!panels[n]) {
          panels[n] = createPanel(panels[0].box.cloneNode(true));
          panels.at(-2).box.after(panels[n].box);
        }
        panels[n].enter(sim, you);
      });
      panels.forEach(({ box }, n) => { box.hidden = n >= sim.players.length; });
      $('hud').classList.toggle('split', sim.players.length > 1);
      write('driftNow', '');
      write('driftBest', '');
    },

    // views: the part of the screen each player has. See layout in view.js.
    draw(sim, views) {
      sim.players.forEach((you, n) => {
        const [x, y, w, h] = views[n], { box } = panels[n];
        box.style.inset = `${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%`;
        panels[n].draw(sim, you);
      });
      $('hud').classList.toggle('wide', views.length > 1 && views[1][0] > 0); // side by side
      if (!$('map').hidden) drawMap(sim);
      if (sim.track || sim.fight || sim.match || sim.players.length > 1) return;
      write('driftNow', sim.driftTime > 0.4 ? `${sim.driftTime.toFixed(1)} s` : '');
      write('driftBest', sim.bestDrift > 0.4 ? `Longest drift ${sim.bestDrift.toFixed(1)} s` : '');
    },

    results(sim) {
      const order = sim.order(), you = sim.racers[0], { match } = sim;
      const shared = sim.players.length > 1;
      if (shared) write('won', `${match ? pair(sim, order[0].team) : order[0].name} won`);
      else write('won', order[0].team === you.team && (match || order[0] === you) ? 'You won' : match ? 'You lost' : `You came ${PLACES[order.indexOf(you)]}`);
      // One line for each racer, or for each team
      const lines = match ? [order[0].team, 1 - order[0].team].map((team) => ({ name: pair(sim, team), text: count(match.score[team], 'goal'), yours: !shared && team === you.team }))
        : order.map((r) => ({ name: r.name, text: sim.fight ? count(r.score, 'knockout') : r.finish ? time(r.finish) : 'still racing', yours: sim.players.includes(r) }));
      const key = lines.map(({ name, text }) => name + text).join();
      if (shown.order === key) return;
      shown.order = key;
      $('order').replaceChildren(...lines.map(({ name, text, yours }, i) => {
        const li = document.createElement('li');
        li.className = yours ? 'you' : '';
        for (const part of [i + 1, name, text]) li.append(Object.assign(document.createElement('span'), { textContent: part }));
        return li;
      }));
    },

    // Remember your best times on this device.
    save(sim) {
      write('again', sim.fight ? 'Fight again' : sim.match ? 'Play again' : 'Race again');
      if (sim.party) { // with friends nothing is kept, as those games are no measure for the drivers
        write('record', '');
        return write('next', sim.ghost ? 'Your friend can start the next one.' : '');
      }
      if (sim.fight) return saveFight(sim);
      if (sim.match) return saveMatch(sim);
      const you = sim.racers[0], all = best(), old = all.maps[sim.place] ?? {}, beat = (a, b) => !b || a < b;
      const race = beat(you.finish, old.race), lap = beat(you.bestLap, old.lap);
      write('record', `Best lap ${time(you.bestLap)}${old.race && race ? '. Your fastest race yet' : old.lap && lap ? '. Your fastest lap yet' : ''}`);
      sayNext(sim.level / sim.before - 1, 0.03, 'quicker');
      kept.set(KEY, JSON.stringify({
        ...all, level: sim.level, races: sim.races,
        maps: { ...all.maps, [sim.place]: { race: race ? you.finish : old.race, lap: lap ? you.bestLap : old.lap } },
      }));
    },
    // Your last races on this device. Before they were kept, only the level was.
    skill: (sim) => (sim.fight ? best().arena : best().football)?.skill,
    races: () => { const { races, level } = best(); return races ?? (level ? [level] : []); },
    // Your best in a place, in a few words
    best(place) {
      const all = best(), race = all.maps[place]?.race, most = bestFight(all.arena, place);
      if (place === 'pitch') return all.football ? `Won ${all.football.won} of ${all.football.played}` : '';
      if (most) return `Best ${count(most, 'knockout')}`;
      return race ? `Best ${time(race)}` : '';
    },
  };
}
