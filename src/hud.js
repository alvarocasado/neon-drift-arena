// Text and map on top of the race. Nothing here changes the game.
import { LAPS } from './sim.js';
import { FIGHT } from './fight.js';
import { MATCH, TEAMS } from './football.js';
import { ofDay, slotOf, stamp } from './daily.js';
import { mapOf, isTrial } from './lap.js';
import { ITEMS } from './powerups.js';
import { fill, icon, pic } from './icons.js';
import { $, kept } from './page.js';
import { ahead, starsFor } from './rewards.js';

const HOT = '#ff3d7f', CYAN = '#28f0e0', GOLD = '#ffd35a', GHOST = '#c9b8ff';
const MEDALS = [GOLD, '#cfe0ee', '#e0955a', '#8a97a8']; // the colours of the first to the fourth place
// A racer as a sign: you, or a name in the colour of the car
const sign = (r, sim) => (r === sim.racers[0] && sim.players.length < 2 ? pic('you', { color: r.color }) : r.name);
const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// A lap, to the hundredth
const exact = (s) => { const all = Math.round(s * 100); return `${Math.floor(all / 6000)}:${((all % 6000) / 100).toFixed(2).padStart(5, '0')}`; };
// How far behind the ghost, or ahead of it
const gapTo = (s, digits) => `${s.toFixed(digits) < 0 ? '−' : '+'}${Math.abs(s).toFixed(digits)}`;

const LAP_KEY = 'neon-drift-lap-'; // and the map: the lap the ghost drives, see lap.js
const KEY = 'neon-drift-best';
// What this device remembers: { races, level, maps: { <map>: { race, lap } }, arena: { skill, places: { <arena>: knockouts } },
// football: { skill, played, won } }. Before there were more maps, the times of the first one stood on their own.
const best = () => {
  try {
    const { race, lap, maps, ...rest } = JSON.parse(kept.get(KEY)) ?? {};
    return { ...rest, maps: maps ?? (race ? { city: { race, lap } } : {}) };
  } catch { return { maps: {} }; }
};

// The two in a team, as a player on this screen reads them
const pair = (sim, team) => sim.racers.filter((r) => r.team === team).flatMap((r, i) => [i > 0 && '+', sign(r, sim)]);

// What one player sees about their own car: speed, boost, health, place and messages.
function createPanel(box) {
  const shown = {}, one = (name) => box.querySelector(`.${name}`);
  const write = (name, text) => { if (shown[name] !== text) one(name).textContent = shown[name] = text; };
  const say = (name, ...parts) => fill(one(name), ...parts);
  // A place among all, such as 2/4
  const rank = (sim, you) => say('place', { b: sim.order().indexOf(you) + 1 }, `/${sim.racers.length}`);

  // What to show in the middle about things happening to you.
  const trouble = (sim, you) => (you.gear.jam ? pic('emp') : sim.missiles.some((m) => m.by !== you && m.aim === you.car.body) ? [pic('danger'), pic('missile')] : '');
  const last = (left) => (left < 10 ? [pic('clock'), Math.ceil(left)] : '');

  // Ghost mode: how far behind the ghost you are, and the time of a lap that just ended
  const drawTrial = (sim, you) => {
    const { clock, record, times } = sim, gap = sim.behind(), ended = times.length > 0 && clock - you.lapStart < 2.2, best = ended && times.at(-1) === record?.time;
    say('place', record && !you.finish && [pic('ghost'), { b: gap === null ? exact(record.time) : gapTo(gap, 1) }]);
    one('place').classList.toggle('late', gap?.toFixed(1) > 0);
    say('lap', pic('lap'), `${sim.lap(you)}/${LAPS}`);
    say('clock', pic('clock'), time(you.finish ? times.at(-1) : you.laps < 0 ? 0 : clock - you.lapStart));
    say('call', clock < 0 ? Math.ceil(-clock) : clock < 1 ? 'GO' : ended ? [best && pic('trophy', { color: GOLD }), exact(times.at(-1))] : you.wrongWay > 1 ? pic('turn') : '');
    one('call').classList.toggle('small', clock >= 1);
    one('call').classList.toggle('good', best);
  };

  // Who you knocked out last, and how long that stays on the screen
  let cheer = { who: null, from: 0 };
  const drawFight = (sim, you) => {
    const { clock } = sim, left = sim.fight.left(clock);
    const cheering = !sim.fight.over && clock > 1 && clock >= cheer.from && clock < cheer.from + 1.8;
    rank(sim, you);
    say('lap', pic('knock'), you.score);
    say('clock', pic('clock'), time(clock < 0 ? FIGHT.lasts : left));
    one('health').firstElementChild.style.transform = `scaleX(${(you.health / FIGHT.health).toFixed(3)})`;
    one('health').classList.toggle('low', you.health <= 35);
    say('call', clock < 0 ? Math.ceil(-clock) : clock < 1 ? 'GO' : sim.fight.over ? pic('race')
      : you.out ? [pic('out'), Math.ceil(you.out)] : cheering ? [pic('knock', { color: cheer.who.color }), cheer.who.name] : trouble(sim, you) || last(left));
    one('call').classList.toggle('small', clock >= 1 && !sim.fight.over);
    one('call').classList.toggle('good', !you.out && cheering);
  };

  const golden = [pic('football'), pic('next'), pic('trophy')]; // the next goal wins
  const drawMatch = (sim, you) => {
    const { match, clock } = sim, yours = match.score[you.team], theirs = match.score[1 - you.team], { scorer } = match, left = match.left(clock);
    const goal = [pic('football'), scorer && !match.own && sign(scorer, sim)], good = match.cheer > 0 && match.last === you.team;
    say('place', { b: `${yours} : ${theirs}` });
    say('lap', pair(sim, you.team));
    say('clock', match.extra ? golden : [pic('clock'), time(clock < 0 ? MATCH.lasts : left)]);
    say('call', clock < 0 ? Math.ceil(-clock) : match.over ? pic('race') : match.cheer > 0 ? goal : match.ready > 0 ? '' : clock < 1 ? 'GO'
      : clock < 4 ? [pic('football'), pic('next'), pic('goal', { color: TEAMS[1 - you.team].color })] : match.extra && clock < MATCH.lasts + 3 ? golden : trouble(sim, you) || (!match.extra && last(left)));
    one('call').classList.toggle('small', clock >= 1 && !match.over);
    one('call').classList.toggle('good', good || clock < 4);
  };

  return {
    box,
    say,
    cheer(who, clock) { cheer = { who, from: clock }; },
    enter(sim, you) {
      one('race').hidden = !sim.track && !sim.fight && !sim.match;
      one('race').classList.toggle('ranked', !sim.trial); // the place or the score, which jumps when it changes
      one('health').hidden = !sim.fight;
      write('who', sim.players.length > 1 ? you.name : '');
      one('who').style.color = you.color;
      say('call');
      one('call').classList.remove('good');
      one('place').classList.remove('late');
      cheer.from = -9;
    },
    draw(sim, you) {
      const { car, gear: { boost } } = you, { clock } = sim;
      write('kmh', String(Math.round(Math.hypot(car.vx, car.vz) * 3.6)));
      one('meter').firstElementChild.style.transform = `scaleX(${Math.min(1, boost).toFixed(3)})`;
      one('meter').lastElementChild.style.transform = `scaleX(${Math.max(0, boost - 1).toFixed(3)})`; // earned by drifting, on top of a full one
      one('meter').classList.toggle('full', boost > 0.99);
      if (sim.fight) return drawFight(sim, you);
      if (sim.match) return drawMatch(sim, you);
      if (sim.trial) return drawTrial(sim, you);
      if (!sim.track) {
        say('call', trouble(sim, you));
        return one('call').classList.add('small');
      }
      rank(sim, you);
      say('lap', pic('lap'), `${sim.lap(you)}/${LAPS}`);
      say('clock', pic('clock'), time(you.finish || Math.max(0, clock)));
      const final = you.laps === LAPS - 1 && clock - you.lapStart < 2, done = you.finish && sim.players.length > 1;
      say('call', clock < 0 ? Math.ceil(-clock) : clock < 1 ? 'GO' : done ? [pic('race'), sim.order().indexOf(you) + 1] : you.wrongWay > 1 ? pic('turn') : trouble(sim, you) || (final && [pic('race'), `${LAPS}/${LAPS}`]));
      one('call').classList.toggle('small', clock >= 1);
      one('call').classList.toggle('good', Boolean(done));
    },
    // The meter lights up when a drift fills it.
    paid() { one('meter').animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: 600, easing: 'ease-out' }); },
    // A pink flash around the edge when you are hit.
    hurt() { one('hurt').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }); },
  };
}

export function createHud() {
  const panels = [createPanel($('hud').querySelector('.panel'))];
  const shown = {}, laps = {};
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
    const ghost = sim.ghostPose();
    if (ghost) {
      g.beginPath();
      g.arc(...spot(ghost.x, ghost.z), 4, 0, 7);
      g.lineWidth = 2;
      g.strokeStyle = GHOST;
      g.stroke();
    }
    if (sim.match && !sim.match.cheer) {
      const p = sim.match.ball.translation();
      g.beginPath();
      g.arc(...spot(p.x, p.z), 3.5, 0, 7);
      g.fillStyle = '#ffffff';
      g.fill();
    }
  };

  // The drivers will be better or go a little easier next time.
  const sayNext = (change, least) => fill($('next'), Math.abs(change) > least && [pic('robot'), change > 0 ? pic('up', { color: HOT }) : pic('down', { color: CYAN })]);
  const record = (...parts) => fill($('record'), ...parts);
  // Your most knockouts in an arena. Before there were more, those in the first one stood on their own.
  const bestFight = ({ places, most = 0 } = {}, place) => places?.[place] ?? (place === 'yard' ? most : 0);
  const saveFight = (sim) => {
    const { score, falls } = sim.racers[0], all = best(), mine = all.arena ?? {}, most = bestFight(mine, sim.place);
    record(pic('knock'), score, pic('out'), falls, most > 0 && score > most && pic('trophy', { color: GOLD }));
    sayNext(sim.skill - sim.skillBefore, 0.001);
    kept.set(KEY, JSON.stringify({ ...all, arena: { skill: sim.skill, places: { ...mine.places, yard: bestFight(mine, 'yard'), [sim.place]: Math.max(most, score) } } }));
  };

  const saveMatch = (sim) => {
    const all = best(), { played = 0, won = 0 } = all.football ?? {}, [yours, theirs] = sim.match.score, { goals } = sim.racers[0];
    record(pic('you'), pic('football'), goals);
    sayNext(sim.skill - sim.skillBefore, 0.001);
    kept.set(KEY, JSON.stringify({ ...all, football: { skill: sim.skill, played: played + 1, won: won + (yours > theirs ? 1 : 0) } }));
  };

  // The lines of the results, from the first to the last
  const list = (lines) => {
    const key = JSON.stringify(lines);
    if (shown.order === key) return;
    shown.order = key;
    $('order').replaceChildren(...lines.map(({ name, text, yours }, i) => {
      const li = document.createElement('li');
      li.className = yours ? 'you' : '';
      for (const part of [i + 1, name, text]) fill(li.appendChild(document.createElement('span')), part);
      return li;
    }));
  };

  // Your laps and the one you were chasing, the quickest first
  const trialResults = ({ times, toBeat }) => {
    const best = Math.min(...times), beat = !toBeat || best < toBeat, ghost = pic('ghost', { color: GHOST });
    hud.place = beat ? 1 : 2;
    if (beat) fill($('won'), pic('trophy', { color: GOLD }), { b: exact(best) });
    else fill($('won'), ghost, { b: gapTo(best - toBeat, 2) });
    return [...times.map((lap, i) => ({ lap, name: [pic('lap'), i + 1], text: exact(lap), yours: lap === best })), ...(toBeat ? [{ lap: toBeat, name: [ghost], text: exact(toBeat) }] : [])]
      .sort((a, b) => a.lap - b.lap);
  };
  const saveTrial = (sim) => {
    const all = best(), map = mapOf(sim.place), old = ofDay(map, all.maps[slotOf(map)]) ?? {}, lap = Math.min(...sim.times);
    record((!sim.toBeat || lap < sim.toBeat) && [pic('car'), { arrow: true }, pic('ghost', { color: GHOST })]); // this lap is the ghost from now on
    sayNext(0, 0);
    kept.set(KEY, JSON.stringify({ ...all, maps: { ...all.maps, [slotOf(map)]: stamp(map, { ...old, lap: old.lap ? Math.min(old.lap, lap) : lap }) } }));
  };

  const hud = {
    place: '', // where you came, for the phone

    // n: which of the players on this screen
    knockedOut(racer, sim, n) { panels[n].cheer(racer, sim.clock); },
    hurt(n) { panels[n].hurt(); },
    paid(n) { panels[n].paid(); },

    // The power-up a player holds. key is the key that uses it, when there is a keyboard.
    held(n, item, key) {
      const color = ITEMS[item]?.color;
      panels[n].say('held', color && [pic(item, { color }), key && { b: key }]);
      if (!n) {
        fill($('use'), pic(color ? item : 'item'));
        $('use').classList.toggle('empty', !color);
      }
      return color ? item : '';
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
      fill($('driftBest'));
    },

    // Over a replay: who scored, or who knocked out whom. Null takes it away.
    replay(event, sim) {
      $('replay').hidden = !event;
      document.body.classList.toggle('replay', Boolean(event));
      if (!event) return;
      const { racer, by } = event, { match } = sim, who = (r) => sign(r, sim);
      fill($('credits'), event.kind === 'goal' ? [pic('football', { color: TEAMS[event.team].color }), match.scorer && !match.own && who(match.scorer)]
        : [by && by !== racer && who(by), pic('knock', { color: racer.color }), who(racer)]);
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
      fill($('driftBest'), sim.bestDrift > 0.4 && [pic('trophy', { color: GOLD }), `${sim.bestDrift.toFixed(1)} s`]);
    },

    results(sim) {
      const order = sim.order(), you = sim.racers[0], { match } = sim;
      const shared = sim.players.length > 1;
      if (sim.trial) return list(trialResults(sim));
      // A cup with your place on it. Two who share the screen see who won.
      const place = match ? Number(order[0].team !== you.team) : order.indexOf(you);
      hud.place = shared ? '' : place + 1;
      if (shared) fill($('won'), pic('trophy', { color: GOLD }), match ? pair(sim, order[0].team) : order[0].name);
      else fill($('won'), pic('trophy', { color: MEDALS[place] }), { b: place + 1 });
      // One line for each racer, or for each team
      const lines = match ? [order[0].team, 1 - order[0].team].map((team) => ({ name: pair(sim, team), text: [match.score[team], pic('football')], yours: !shared && team === you.team }))
        : order.map((r) => ({ name: [sign(r, sim)], text: sim.fight ? [r.score, pic('knock')] : r.finish ? time(r.finish) : '…', yours: sim.players.includes(r) }));
      list(lines);
    },

    // Remember your best times on this device.
    save(sim) {
      if (sim.party) { // with friends nothing is kept, as those games are no measure for the drivers
        record();
        return fill($('next'), sim.ghost && pic('wait')); // the friend who invited starts the next one
      }
      if (sim.trial) return saveTrial(sim);
      if (sim.fight) return saveFight(sim);
      if (sim.match) return saveMatch(sim);
      const you = sim.racers[0], all = best(), old = ofDay(sim.place, all.maps[slotOf(sim.place)]) ?? {}, beat = (a, b) => !b || a < b;
      const race = beat(you.finish, old.race), lap = beat(you.bestLap, old.lap);
      // The cup stands by what is a new record: the race, or the lap.
      const cup = pic('trophy', { color: GOLD });
      record(old.race && race && [cup, pic('race'), time(you.finish)], pic('lap'), time(you.bestLap), old.lap && lap && cup);
      sayNext(sim.level / sim.before - 1, 0.03);
      kept.set(KEY, JSON.stringify({
        ...all, level: sim.level, races: sim.races,
        maps: { ...all.maps, [slotOf(sim.place)]: stamp(sim.place, { race: race ? you.finish : old.race, lap: lap ? you.bestLap : old.lap }) },
      }));
    },
    // Your last races on this device. Before they were kept, only the level was.
    skill: (sim) => (sim.fight ? best().arena : best().football)?.skill,
    races: () => { const { races, level } = best(); return races ?? (level ? [level] : []); },
    // The lap the ghost drives on a map. What is kept may be anything, so readLap in lap.js checks it.
    lap(map) { try { return laps[map] ??= ofDay(map, JSON.parse(kept.get(LAP_KEY + slotOf(map)))); } catch { return null; } },
    keepLap(map, lap) { laps[map] = lap; kept.set(LAP_KEY + slotOf(map), JSON.stringify(stamp(map, lap))); },
    // Your best in a place
    best(place) {
      if (isTrial(place)) { const lap = this.lap(mapOf(place))?.time; return lap > 0 ? [pic('ghost'), exact(lap)] : []; }
      const all = best(), race = ofDay(place, all.maps[slotOf(place)])?.race, most = bestFight(all.arena, place), cup = pic('trophy', { color: GOLD });
      if (place === 'pitch') return all.football ? [cup, `${all.football.won}/${all.football.played}`] : [];
      if (most) return [cup, most, pic('knock')];
      return race ? [cup, time(race)] : [];
    },

    // goal: the map of the day when this game began, see rewards.js.
    // The stars a game brought, the way to the next prize, and what is new. dot draws a prize as a button.
    stars(sim, rewards, goal, dot) {
      const box = $('earned'), counts = !sim.party && !sim.trial && (sim.track || sim.fight || sim.match);
      box.hidden = !counts;
      if (!counts) return 0;
      const place = sim.match ? Number(sim.match.score[0] < sim.match.score[1]) : sim.order().indexOf(sim.racers[0]);
      const usual = starsFor(place, Boolean(sim.match)), bonus = place === 0 && sim.place === goal?.map ? rewards.reach(goal) : 0;
      const { more, fresh } = rewards.earn(usual + bonus), next = ahead(rewards.stars), old = ahead(rewards.stars - more);
      const row = Object.assign(document.createElement('div'), { className: 'three', innerHTML: icon('star').repeat(3) });
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', `${more} stars`);
      [...row.children].forEach((star, i) => { star.classList.toggle('on', i < usual); star.style.animationDelay = `${0.25 + i * 0.22}s`; });
      if (bonus) {
        const extra = Object.assign(document.createElement('span'), { className: 'bonus on' });
        fill(extra, `+${bonus}`, pic('star'));
        extra.style.animationDelay = `${0.25 + usual * 0.22}s`;
        row.append(extra);
      }
      box.replaceChildren(row);
      if (fresh.length) {
        const won = Object.assign(document.createElement('div'), { className: 'fresh' });
        won.append(...fresh.map((prize) => dot(prize)));
        box.append(won);
      } else if (next) {
        const way = Object.assign(document.createElement('div'), { className: 'way' }), bar = document.createElement('i'), done = document.createElement('i');
        done.style.width = `${Math.round(next.share * 100)}%`;
        done.style.setProperty('--from', `${old.prize.id === next.prize.id && old.prize.kind === next.prize.kind ? Math.round(old.share * 100) : 0}%`);
        bar.append(done);
        const count = document.createElement('span');
        fill(count, pic('star', { color: GOLD }), `${rewards.stars}/${next.prize.stars}`);
        way.append(count, bar, dot(next.prize));
        box.append(way);
      }
      return more;
    },
  };
  return hud;
}
