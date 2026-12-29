import RAPIER from '../vendor/rapier.mjs';
import { keepAwake } from './awake.js';
import { createSim, STEP } from './sim.js';
import { createView } from './view.js';
import { auto, createInput, blockZoom, onPress } from './input.js';
import { createHud } from './hud.js';
import { createRemote } from './remote.js';
import { ARENAS } from './arenas.js';
import { TEAMS } from './football.js';
import { MAPS } from './maps.js';
import { MODES, createCarousel, drawArena, drawRoad } from './menu.js';
import { turnTo } from './math.js';
import { calm } from './paint.js';
import { $, kept, tab } from './page.js';
import { createParty } from './party.js';
import { createPortal } from './portal.js';
import { createSound } from './sound.js';
import { CARS, lineup } from './vehicles.js';

const CAR_KEY = 'neon-drift-car', SECOND_KEY = 'neon-drift-car-2', MAP_KEY = 'neon-drift-map', ARENA_KEY = 'neon-drift-place', SEEN_KEY = 'neon-drift-seen';
const go = $('go');

async function boot() {
  await RAPIER.init();
  const sims = {}; // each place is built the first time you go there
  const view = createView($('view'));
  const hud = createHud(), sound = createSound();
  const portal = createPortal({ onMute: (yes) => sound.mute(yes) });
  let sim, prev, now, left = 0, last = 0, quiet = 0, after = 0;
  // start, then maps for a race or a fight, then cars, then driving. Also paused, finished and pairing.
  let state = 'start';
  let used = 0; // when the state last changed or the phone last pressed something

  // Your vehicle, remembered on this device. The others get different ones.
  let mine = Math.max(0, CARS.findIndex((c) => c.id === kept.get(CAR_KEY)));
  // The second player on this screen picks one on the phone.
  let second = Math.max(0, CARS.findIndex((c) => c.id === (kept.get(SECOND_KEY) ?? 'bruiser')));
  const handOut = () => (sim.party ? party.cars.forEach(([vehicle, color], seat) => {
    const r = sim.bySeat[seat];
    if (r) Object.assign(r, { vehicle: CARS[vehicle].id, color: TEAMS[r.team]?.color ?? CARS[color].color });
  }) : lineup(CARS[mine].id, sim.racers.length).forEach(({ id, color }, i) => Object.assign(sim.racers[i], { vehicle: id, color: TEAMS[sim.racers[i].team]?.color ?? color })));

  // The map you race on and the arena you fight in, remembered too
  const remembered = (places, key) => (places.find(({ id }) => id === kept.get(key)) ?? places[0]).id;
  const where = { race: remembered(MAPS, MAP_KEY), fight: remembered(ARENAS, ARENA_KEY), arena: 'arena', football: 'pitch' };

  const poses = () => sim.racers.map((r) => sim.pose(r));
  const startAgain = () => {
    sim.reset();
    prev = now = poses();
    left = after = 0;
    view.restart();
  };
  // friends: who drives which seat, when friends play along. Such a game is made anew each time.
  const goTo = (place, friends = null) => {
    if (sim?.place !== place || sim.party || friends) {
      const old = sim;
      sim = friends ? createSim(RAPIER, place, Math.random, friends) : (sims[place] ??= createSim(RAPIER, place));
      if (sim.track) sim.setRaces(hud.races());
      if ((sim.fight || sim.match) && hud.skill(sim) !== undefined) sim.setSkill(hud.skill(sim));
      handOut();
      view.load(sim);
      hud.enter(sim);
      if (old?.party) old.world.free();
      if (window.game) window.game.sim = sim;
    }
    startAgain();
  };

  const screens = { start: ['start', 'go'], maps: ['maps', 'choose'], cars: ['cars', 'drive'], paused: ['menu', 'resume'], finished: ['results', 'again'], pairing: ['pair', 'unpair'], inviting: ['party', 'ready'], hold: ['hold', 'quit'] };
  // What the phone joystick shows in each state: buttons that press the ones here, or move the carousel.
  const phoneButtons = { start: ['go', 'next', 'last'], maps: ['choose', 'next', 'last', 'toHome'], cars: ['drive', 'next', 'last', 'undo'], paused: ['resume', 'restart', 'sound', 'exit'], finished: ['again', 'leave'], driving: ['camera', 'pause'], pairing: ['go'], inviting: ['ready'], hold: [] };
  const NAMES = { go: () => modes.item.name, choose: () => `Choose ${row().item.name}`, drive: () => `Drive the ${garage.item.name}`, next: () => 'Next', last: () => 'Previous', camera: (n = 0) => (view.mode(n) === 'top' ? 'Chase view' : 'Top view') };
  const sharing = () => !party.guest && remote.players[1].on; // two players on this screen
  // The second player's phone picks a car while the first one's works the menu.
  const other = {
    show() {
      const { name } = CARS[second], playing = sim?.players[1], driving = state === 'driving';
      $('also').textContent = sharing() ? `Player 2 has the ${name}` : '';
      const screen = driving && playing ? { driving, title: '', buttons: ['camera', 'pause'].map((id) => [id, id === 'pause' ? 'Pause' : NAMES.camera(1)]) }
        : driving || (state === 'paused' && !playing) ? { title: 'Player 2', note: 'You are in from the next game.', buttons: [] }
          : state === 'paused' ? { title: 'Paused', buttons: [['resume', 'Resume']] }
            : state === 'finished' ? { title: $('won').textContent, buttons: [] }
              : { title: `Player 2: ${name}`, note: 'Pick your car. Player 1 starts the game.', buttons: [['next', 'Next car'], ['last', 'Previous car']] };
      remote.show(1, { driving: false, who: 'Player 2', color: playing?.color, ...screen });
    },
    press(id) {
      if (state === 'driving' && sim.players[1]) {
        if (id === 'camera') changeCamera(1); else if (id === 'pause') pause();
      } else if (state === 'paused' && id === 'resume') $('resume').click();
      else if (inMenu() && (id === 'next' || id === 'last')) {
        second = (second + (id === 'next' ? 1 : CARS.length - 1)) % CARS.length;
        kept.set(SECOND_KEY, CARS[second].id);
        tellPhone();
      }
    },
  };
  const press = (id, n) => {
    used = performance.now();
    if (n) return other.press(id);
    if (!phoneButtons[state].includes(id)) return;
    if (id === 'next' || id === 'last') row().step(id === 'next' ? 1 : -1);
    else $(id).click();
  };
  const tellPhone = () => {
    remote.show(0, {
      driving: state === 'driving',
      who: sim?.players[1] ? 'Player 1' : '',
      color: sim?.racers[0].color,
      title: { paused: 'Paused', finished: $('won').textContent, start: 'What to play', maps: $('pickPlace').textContent, cars: 'Pick a car' }[state] ?? '',
      buttons: phoneButtons[state].map((id) => [id, NAMES[id]?.() ?? $(id).textContent]),
    });
    other.show();
  };
  const inMenu = () => ['start', 'maps', 'cars', 'pairing', 'inviting'].includes(state);
  const show = (next) => {
    state = next;
    used = performance.now();
    for (const [name, [id]] of Object.entries(screens)) $(id).hidden = state !== name;
    $('hud').hidden = state !== 'driving';
    input.show(state === 'driving');
    if (state === 'driving') document.activeElement?.blur(); // so the keyboard keeps driving the car
    else $(screens[state][1]).focus({ preventScroll: true });
    view.show(inMenu());
    showPlace();
    tellPhone();
    portal.playing(state === 'driving');
    party.now(inMenu() ? 'menu' : state === 'paused' ? 'paused' : 'driving');
  };
  const changeCamera = (n = 0) => {
    if (state === 'driving') view.toggle(n);
    $('camera').textContent = NAMES.camera();
    tellPhone();
  };
  const restart = () => {
    if (inMenu() || party.guest) return;
    if (party.size || sharing() || sim.players[1]) return start();
    startAgain();
    show('driving');
  };
  const leave = () => { party.leave(); location.href = location.href.split(/[?#]/)[0]; };
  const exit = () => {
    if (party.guest) return leave();
    goTo(where[modes.item.id]);
    show('start');
  };

  // The menu: what to play, then the map or the arena, then the car. Each step is a carousel.
  const play = () => {
    const mode = modes.item.id;
    // CrazyGames wants newcomers to play after one click. The next time they pick a map and a car.
    if (portal.on && !kept.get(SEEN_KEY)) {
      kept.set(SEEN_KEY, 1);
      goTo(where[mode]);
      $('hint').hidden = false;
      return start();
    }
    if (!places[mode]) return pickCar();
    $('pickPlace').textContent = mode === 'race' ? 'Pick a map' : 'Pick an arena';
    $('tracks').hidden = mode !== 'race';
    $('arenas').hidden = mode !== 'fight';
    places[mode].set(where[mode]);
    show('maps');
  };
  const choose = () => {
    const mode = modes.item.id, { id } = places[mode].item;
    where[mode] = id;
    kept.set(mode === 'race' ? MAP_KEY : ARENA_KEY, id);
    pickCar();
  };
  const pickCar = () => {
    const { id, name } = modes.item, place = where[id];
    goTo(place);
    $('going').textContent = [places[id]?.item.name ?? name, hud.best(place)].filter(Boolean).join('. ');
    show('cars');
  };
  const start = () => {
    if (party.guest) return;
    if (party.size || sharing()) {
      goTo(sim.place, party.gather([CARS.indexOf(garage.item), ...(sharing() ? [second] : [])]));
      if (party.size) party.begin(sim);
      return show('driving');
    }
    if (sim.party) goTo(sim.place);
    handOut();
    view.dress();
    show('driving');
  };
  const back = () => (party.guest ? leave() : show(state === 'cars' && places[modes.item.id] ? 'maps' : 'start'));

  // Behind the carousels you see the place you are about to pick. Fade out, build it while nobody sees, and fade in.
  const behind = () => (state === 'start' ? where[modes.item.id] : state === 'maps' ? row().item.id : sim.place);
  const showPlace = () => {
    const place = behind();
    $('view').classList.toggle('dim', sim.place !== place);
    if (sim.place !== place) setTimeout(() => {
      if (behind() !== place) return; // you went on, and the next stop shows it
      goTo(place);
      requestAnimationFrame(() => requestAnimationFrame(showPlace));
    }, 160);
  };

  // Friends. On the device that invites, the game goes on as always and everyone else follows it.
  // A friend's device goes from picking a car to driving when the game starts, and back.
  const party = createParty({
    onFriends() {
      const n = party.size;
      $('friends').textContent = n ? `${n} ${n === 1 ? 'friend' : 'friends'} joined` : 'Play with friends';
    },
    onStatus(text) { $('drive').textContent = text; $('drive').disabled = true; },
    onRound(place, friends) { goTo(place, friends); party.begin(sim); show('driving'); },
    onMode(mode, why) {
      if (mode === 'menu') { if (state !== 'cars') { goTo(where.race); show('cars'); } return; }
      if (mode === 'driving') { if (state === 'hold') show(sim.racers[0].finish ? 'finished' : 'driving'); return; }
      $('holding').textContent = mode === 'lost' ? 'Connection lost' : 'Paused';
      $('holdWhy').textContent = why;
      if (state !== 'hold') show('hold');
    },
  });

  const best = ({ id }) => hud.best(id), moving = { onMove: () => tellPhone(), onStop: showPlace };
  const modes = createCarousel($('modes'), MODES, { ...moving, art: ({ art }) => art, note: ({ about }) => about, onPick: play });
  const places = {
    race: createCarousel($('tracks'), MAPS, { ...moving, art: drawRoad, note: best, onPick: choose }),
    fight: createCarousel($('arenas'), ARENAS, { ...moving, art: drawArena, note: best, onPick: choose }),
  };
  const garage = createCarousel($('garage'), CARS, {
    art: () => '<canvas></canvas>', onPick: start, onStop() {},
    onMove() { mine = CARS.indexOf(garage.item); party.car = mine; kept.set(CAR_KEY, garage.item.id); tellPhone(); },
  });
  const row = () => (state === 'cars' ? garage : state === 'maps' ? places[modes.item.id] : modes);

  // The cars on their cards. The one in the middle turns.
  const papers = $('garage').querySelectorAll('canvas');
  const drawCars = (time) => CARS.forEach(({ id }, i) => {
    if (i === mine || !papers[i].drawn) view.portrait(papers[i], id, 0.75 + (calm || i !== mine ? 0 : Math.sin(time / 1600) * 0.7));
    papers[i].drawn = i !== mine && papers[i].width > 0 && state === 'cars';
  });
  const pause = () => { if (state === 'driving') show('paused'); };
  const remote = createRemote({
    onPress: press,
    onChange: (n, on) => {
      if (!on) pause(); // the phone went away mid-race
      if (!on && inMenu()) remote.close();
      $('joystick').textContent = ['Use phone as joystick', 'Phone connected', '2 phones connected'][remote.count];
      if (on && state === 'pairing') show('start'); else tellPhone();
      if (state === 'driving') input.show(true);
    },
  });
  if (party.guest) remote.most = 1;
  const input = createInput({
    remote: remote.players[0],
    stick: $('stick'), pads: { brake: $('brake'), boost: $('boost'), fire: $('fire'), use: $('use') }, touchLayer: $('touch'), onCamera: () => changeCamera(), onReset: restart,
    onPause: () => (state === 'paused' ? show('driving') : inMenu() ? back() : pause()),
  });
  onPress($('camera'), () => changeCamera());
  onPress($('pause'), pause);
  $('resume').onclick = () => show('driving');
  $('restart').onclick = $('again').onclick = restart;
  const nameSound = () => { $('sound').textContent = sound.on ? 'Sound on' : 'Sound off'; };
  nameSound();
  $('sound').onclick = () => { sound.toggle(); nameSound(); tellPhone(); };
  $('exit').onclick = $('leave').onclick = exit;
  $('friends').onclick = () => { show('inviting'); party.invite(); };
  $('ready').onclick = () => show('start');
  $('disband').onclick = () => { party.leave(); show('start'); };
  $('quit').onclick = leave;
  go.onclick = play;
  $('choose').onclick = choose;
  $('drive').onclick = start;
  $('toHome').onclick = $('undo').onclick = $('unpair').onclick = back;
  $('joystick').onclick = () => { show('pairing'); remote.open(); };
  addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (by && inMenu()) row().step(by);
    if (portal.on && e.code.startsWith('Arrow')) e.preventDefault(); // or the page around the game scrolls
  });
  // Switching app, locking the phone or taking a call pauses the game.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // Awake while driving or pairing. With a phone connected, also through the menus, for ten minutes.
  keepAwake(() => state === 'driving' || state === 'pairing' || ((remote.count || party.guest || party.size) && performance.now() - used < 6e5));

  const idle = { steer: 0, throttle: 0, brake: 0 };

  // Run the game in small, equal steps, however fast the screen is.
  const advance = (drive, dt) => {
    left += dt;
    quiet -= dt;
    while (left >= STEP) {
      prev = now;
      if (sim.players[1]) Object.assign(sim.players[1], { human: remote.players[1].on, input: auto(remote.players[1]) }); // the computer drives while the phone is away
      sim.step(drive);
      party.stepped();
      now = poses();
      left -= STEP;
      sim.players.forEach(({ bump }, n) => {
        if (bump > 1.2) view.jolt(bump, n);
        if (bump > 3 && quiet <= 0) { sound.bump(bump); view.burst(now[n].x, now[n].y, now[n].z); quiet = 0.3; }
      });
    }
  };

  // Show and sound what just happened in the game.
  const react = () => {
    for (const event of sim.news.splice(0)) {
      const { kind, x, y, z, racer, item } = event, n = sim.players.indexOf(racer), you = n >= 0; // n: which player on this screen
      sound.hear(event, sim);
      party.tell(event);
      if (kind === 'hit') {
        view.burst(x, y, z);
        if (you) { view.jolt(8, n); hud.hurt(n); }
      } else if (kind === 'spark' || kind === 'burst' || kind === 'block') view.spark(x, y, z);
      else if (kind === 'ram') { view.spark(x, y, z); if (you) hud.hurt(n); }
      else if (kind === 'out') {
        view.boom(x, y, z, racer.color);
        const by = sim.players.indexOf(event.by);
        if (you) view.jolt(12, n);
        if (by >= 0) hud.knockedOut(racer, sim, by);
      } else if (kind === 'back') {
        const at = sim.racers.indexOf(racer);
        prev[at] = now[at]; // it jumped, so there is nothing in between
        view.moved(at);
      } else if (kind === 'kick') {
        if (event.size > 12) view.spark(x, y, z);
      } else if (kind === 'goal') {
        view.boom(x, y, z, TEAMS[event.team].color);
        sim.players.forEach((_, i) => view.jolt(10, i));
      } else if (kind === 'kickoff') {
        prev = now; // everyone jumped back
        view.restart();
      } else if (kind === 'use' && item === 'emp') view.wave(x, y, z);
      else if (kind === 'jam' && you) hud.hurt(n);
    }
  };

  // Where everyone is between the last two steps, so the motion is smooth at any screen refresh rate.
  const between = (t) => now.map((b, i) => {
    const a = prev[i], mix = (key) => a[key] + (b[key] - a[key]) * t;
    return { x: mix('x'), y: mix('y'), z: mix('z'), climb: mix('climb'), heading: a.heading + turnTo(a.heading, b.heading) * t };
  });

  // In a race everyone on this screen gets to finish.
  const done = () => (sim.track ? sim.players : sim.racers.slice(0, 1)).every((r) => r.finish);

  const frame = (time) => {
    const real = last ? (time - last) / 1000 : 0;
    last = time;
    // A friend's own pause menu doesn't stop the game of the others.
    const moving = state === 'driving' || state === 'finished' || Boolean(party.guest && state === 'paused');
    const dt = moving ? Math.min(real, 0.05) : 0;
    const drive = state === 'driving' ? input.read(dt) : idle;

    for (const n of moving ? party.follow() : []) prev[n] = now[n] = sim.pose(sim.racers[n]); // it jumped to its place
    advance(drive, dt);
    react();
    party.send(drive);
    if (state === 'cars') drawCars(time);
    view.draw(between(left / STEP), [drive.brake > 0, remote.players[1].brake], dt, STEP - left);
    sound.update(sim, moving, drive.throttle);
    if (moving) view.pace(real);

    if (state === 'driving') {
      hud.draw(sim, view.views);
      if (sim.clock > 7) $('hint').hidden = true;
      sim.players.forEach(({ gear }, n) => remote.hold(n, hud.held(n, gear.item, remote.players[n].on ? '' : 'E')));
    }
    if (state === 'finished') hud.results(sim);
    // Let the finish sink in for a moment before the results cover it.
    if (state === 'driving' && done() && (after += dt) > 1.2) {
      hud.save(sim);
      hud.results(sim);
      show('finished');
    }
    requestAnimationFrame(frame);
  };

  modes.set('race');
  places.race.set(where.race);
  garage.set(CARS[mine].id);
  goTo(where.race);
  view.show(true);
  if (party.guest) {
    $('going').textContent = 'You are in. Pick your car while you wait';
    $('undo').textContent = 'Leave';
    $('restart').hidden = $('again').hidden = true;
    show('cars');
    party.join();
  }
  requestAnimationFrame(frame);
  go.disabled = false;
  go.textContent = 'Play';
  // A phone is too small to be the big screen for another phone.
  $('joystick').hidden = portal.on || Math.min(screen.width, screen.height) < 500;
  go.focus({ preventScroll: true });
  tab.remove('refreshed'); // see startFailed in index.html
  window.game = { sim, view, remote, party }; // handy for tuning from the browser console
}

blockZoom();
boot().catch((error) => {
  console.error(error);
  window.startFailed(error);
});

// Lets the game be installed and played offline. See sw.js.
if ('serviceWorker' in navigator && !document.documentElement.dataset.portal) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline play is unavailable', error));
}
