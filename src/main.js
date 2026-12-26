import RAPIER from '../vendor/rapier.mjs';
import { keepAwake } from './awake.js';
import { createSim, STEP } from './sim.js';
import { createView } from './view.js';
import { createInput, blockZoom, onPress } from './input.js';
import { createHud } from './hud.js';
import { createRemote } from './remote.js';
import { ARENAS } from './arenas.js';
import { MAPS } from './maps.js';
import { createCarousel } from './menu.js';
import { turnTo } from './math.js';
import { $, kept, tab } from './page.js';
import { createSound } from './sound.js';
import { CARS, lineup } from './vehicles.js';

const CAR_KEY = 'neon-drift-car', MAP_KEY = 'neon-drift-map', ARENA_KEY = 'neon-drift-place';
const go = $('go');

async function boot() {
  await RAPIER.init();
  const sims = {}; // each place is built the first time you go there
  const view = createView($('view'));
  const hud = createHud(), sound = createSound();
  let sim, prev, now, left = 0, last = 0, quiet = 0, after = 0;
  // start, then maps for a race or a fight, then cars, then driving. Also paused, finished and pairing.
  let state = 'start';
  let mode = 'race'; // what you picked on the start screen: race, fight for the arena, or arena for free drive
  let used = 0; // when the state last changed or the phone last pressed something

  // Your vehicle, remembered on this device. The others get different ones.
  let mine = Math.max(0, CARS.findIndex((c) => c.id === kept.get(CAR_KEY)));
  const handOut = () => lineup(CARS[mine].id, sim.racers.length).forEach(({ id, color }, i) => Object.assign(sim.racers[i], { vehicle: id, color }));

  // The map you race on and the arena you fight in, remembered too
  const remembered = (places, key) => (places.find(({ id }) => id === kept.get(key)) ?? places[0]).id;
  const where = { race: remembered(MAPS, MAP_KEY), fight: remembered(ARENAS, ARENA_KEY) };

  const poses = () => sim.racers.map((r) => sim.pose(r));
  const startAgain = () => {
    sim.reset();
    prev = now = poses();
    left = after = 0;
    view.restart();
  };
  const goTo = (place) => {
    if (sim?.place !== place) {
      sim = sims[place] ??= createSim(RAPIER, place);
      if (sim.track) sim.setRaces(hud.races());
      if (sim.fight && hud.skill() !== undefined) sim.setSkill(hud.skill());
      handOut();
      view.load(sim);
      hud.enter(sim);
      if (window.game) window.game.sim = sim;
    }
    startAgain();
  };

  const screens = { start: ['start', 'go'], maps: ['maps', 'choose'], cars: ['cars', 'drive'], paused: ['menu', 'resume'], finished: ['results', 'again'], pairing: ['pair', 'unpair'] };
  // What the phone joystick shows in each state: buttons that press the ones here.
  const phoneButtons = { start: ['go', 'arena', 'free'], maps: ['choose', 'nextPlace', 'lastPlace', 'toHome'], cars: ['drive', 'car', 'undo'], paused: ['resume', 'restart', 'sound', 'exit'], finished: ['again', 'leave'], driving: ['camera', 'pause'], pairing: ['go', 'arena', 'free'] };
  const NAMES = { car: () => `Car: ${CARS[mine].name}`, choose: () => `Choose ${carousels[mode].place.name}`, nextPlace: 'Next', lastPlace: 'Previous' };
  const tellPhone = () => remote.show({
    driving: state === 'driving',
    title: { paused: 'Paused', finished: $('won').textContent, maps: $('pickPlace').textContent, cars: 'Pick a car' }[state] ?? '',
    buttons: phoneButtons[state].map((id) => [id, NAMES[id]?.call?.() ?? NAMES[id] ?? $(id).textContent]),
  });
  const inMenu = () => ['start', 'maps', 'cars', 'pairing'].includes(state);
  const show = (next) => {
    state = next;
    used = performance.now();
    for (const [name, [id]] of Object.entries(screens)) $(id).hidden = state !== name;
    $('hud').hidden = state !== 'driving';
    input.show(state === 'driving');
    if (state === 'driving') document.activeElement?.blur(); // so the keyboard keeps driving the car
    else $(screens[state][1]).focus({ preventScroll: true });
    $('view').classList.remove('dim');
    view.show(state === 'maps' ? 'place' : inMenu() ? 'car' : '');
    tellPhone();
  };
  const changeCamera = () => {
    if (state === 'driving') $('camera').textContent = view.toggle() === 'top' ? 'Chase view' : 'Top view';
    tellPhone();
  };
  const restart = () => {
    if (inMenu()) return;
    startAgain();
    show('driving');
  };
  const exit = () => { goTo(where.race); show('start'); };
  // The menu: what to play, then the map or the arena, then the car.
  const play = (what) => {
    mode = what;
    if (mode === 'arena') return pickCar(mode);
    $('pickPlace').textContent = mode === 'race' ? 'Pick a map' : 'Pick an arena';
    for (const [name, places] of Object.entries(carousels)) places.show(name === mode ? where[mode] : undefined);
    show('maps');
    showPlace();
  };
  // Behind the carousel you see the place in the middle. Fade out, build it while nobody sees, and fade in.
  const showPlace = () => {
    const { id } = carousels[mode].place;
    if (state !== 'maps' || sim.place === id) return $('view').classList.remove('dim');
    $('view').classList.add('dim');
    setTimeout(() => {
      if (state !== 'maps' || carousels[mode].place.id !== id) return; // you went on, and the next stop shows it
      goTo(id);
      requestAnimationFrame(() => requestAnimationFrame(showPlace));
    }, 160);
  };
  const pickCar = (place) => {
    goTo(place);
    const name = [...MAPS, ...ARENAS].find(({ id }) => id === place)?.name ?? 'Free drive';
    $('going').textContent = [name, hud.best(place)].filter(Boolean).join('. ');
    show('cars');
  };
  const back = () => {
    if (state === 'cars' && mode !== 'arena') show('maps');
    else if (state === 'cars') exit();
    else if (state === 'maps' || state === 'pairing') show('start');
  };
  const choose = () => {
    const { id } = carousels[mode].place;
    where[mode] = id;
    kept.set(mode === 'race' ? MAP_KEY : ARENA_KEY, id);
    pickCar(id);
  };
  const choices = { note: (id) => hud.best(id), onMove: tellPhone, onStop: showPlace, onPick: choose };
  const carousels = { race: createCarousel($('cards'), MAPS, choices), fight: createCarousel($('arenas'), ARENAS, choices) };
  const pause = () => { if (state === 'driving') show('paused'); };
  const remote = createRemote({
    onPress: (id) => { used = performance.now(); if (phoneButtons[state].includes(id)) $(id).click(); },
    onChange: (on) => {
      $('joystick').textContent = on ? 'Phone connected' : 'Use phone as joystick';
      if (on) { tellPhone(); if (state === 'pairing') show('start'); }
      else pause(); // the phone went away mid-race
      if (state === 'driving') input.show(true);
    },
  });
  const input = createInput({
    remote,
    stick: $('stick'), pads: { brake: $('brake'), boost: $('boost'), fire: $('fire'), use: $('use') }, touchLayer: $('touch'), onCamera: changeCamera, onReset: restart,
    onPause: () => (state === 'paused' ? show('driving') : inMenu() ? back() : pause()),
  });
  onPress($('camera'), changeCamera);
  onPress($('pause'), pause);
  $('resume').onclick = () => show('driving');
  $('restart').onclick = $('again').onclick = restart;
  const nameSound = () => { $('sound').textContent = sound.on ? 'Sound on' : 'Sound off'; };
  nameSound();
  $('sound').onclick = () => { sound.toggle(); nameSound(); tellPhone(); };
  $('exit').onclick = $('leave').onclick = exit;
  go.onclick = () => play('race');
  $('drive').onclick = () => show('driving');
  $('choose').onclick = choose;
  $('nextPlace').onclick = () => carousels[mode].step(1);
  $('lastPlace').onclick = () => carousels[mode].step(-1);
  $('toHome').onclick = $('undo').onclick = $('unpair').onclick = back;
  $('joystick').onclick = () => { show('pairing'); remote.open(); };
  const nameCar = () => {
    $('car').textContent = CARS[mine].name;
    $('car').setAttribute('aria-label', `Your car: ${CARS[mine].name}. Next car`);
  };
  const changeCar = (by) => {
    mine = (mine + by + CARS.length) % CARS.length;
    kept.set(CAR_KEY, CARS[mine].id);
    nameCar();
    handOut();
    view.dress();
    tellPhone();
  };
  $('car').onclick = $('nextCar').onclick = () => changeCar(1);
  $('lastCar').onclick = () => changeCar(-1);
  // Left and right change the car, or the map.
  addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (!by) return;
    if (state === 'cars') changeCar(by);
    if (state === 'maps') carousels[mode].step(by);
  });
  $('arena').onclick = () => play('fight');
  $('free').onclick = () => play('arena');
  // Switching app, locking the phone or taking a call pauses the game.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // Awake while driving or pairing. With a phone connected, also through the menus, for ten minutes.
  keepAwake(() => state === 'driving' || state === 'pairing' || (remote.on && performance.now() - used < 6e5));

  const idle = { steer: 0, throttle: 0, brake: 0 };

  // Run the game in small, equal steps, however fast the screen is.
  const advance = (drive, dt) => {
    left += dt;
    quiet -= dt;
    while (left >= STEP) {
      prev = now;
      sim.step(drive);
      now = poses();
      left -= STEP;
      if (sim.bump > 1.2) view.jolt(sim.bump);
      if (sim.bump > 3 && quiet <= 0) { sound.bump(sim.bump); view.burst(now[0].x, now[0].y, now[0].z); quiet = 0.3; }
    }
  };

  // Show and sound what just happened in the game.
  const react = () => {
    for (const event of sim.news.splice(0)) {
      const { kind, x, y, z, racer, item } = event, you = racer === sim.racers[0];
      sound.hear(event, sim);
      if (kind === 'hit') {
        view.burst(x, y, z);
        if (you) { view.jolt(8); hud.hurt(); }
      } else if (kind === 'spark' || kind === 'burst' || kind === 'block') view.spark(x, y, z);
      else if (kind === 'ram') { view.spark(x, y, z); if (you) hud.hurt(); }
      else if (kind === 'out') {
        view.boom(x, y, z, racer.color);
        if (you) view.jolt(12); else if (event.by === sim.racers[0]) hud.knockedOut(racer, sim);
      } else if (kind === 'back') {
        const n = sim.racers.indexOf(racer);
        prev[n] = now[n]; // it jumped, so there is nothing in between
        view.moved(n);
      } else if (kind === 'use' && item === 'emp') view.wave(x, y, z);
      else if (kind === 'jam' && you) hud.hurt();
    }
  };

  // Where everyone is between the last two steps, so the motion is smooth at any screen refresh rate.
  const between = (t) => now.map((b, i) => {
    const a = prev[i], mix = (key) => a[key] + (b[key] - a[key]) * t;
    return { x: mix('x'), y: mix('y'), z: mix('z'), climb: mix('climb'), heading: a.heading + turnTo(a.heading, b.heading) * t };
  });

  const frame = (time) => {
    const real = last ? (time - last) / 1000 : 0;
    last = time;
    const moving = state === 'driving' || state === 'finished';
    const dt = moving ? Math.min(real, 0.05) : 0;
    const drive = state === 'driving' ? input.read(dt) : idle;

    advance(drive, dt);
    react();
    view.draw(between(left / STEP), drive.brake > 0, dt);
    sound.update(sim, moving, drive.throttle);
    if (moving) view.pace(real);

    if (state === 'driving') {
      hud.draw(sim);
      remote.hold(hud.held(sim.racers[0].gear.item, remote.on ? '' : 'E'));
    }
    if (state === 'finished') hud.results(sim);
    // Let the finish sink in for a moment before the results cover it.
    if (state === 'driving' && sim.racers[0].finish && (after += dt) > 1.2) {
      hud.save(sim);
      hud.results(sim);
      show('finished');
    }
    requestAnimationFrame(frame);
  };

  goTo(where.race);
  nameCar();
  carousels.race.show(where.race);
  view.show('car');
  requestAnimationFrame(frame);
  go.disabled = false;
  go.textContent = 'Race';
  $('free').hidden = $('arena').hidden = false;
  // A phone is too small to be the big screen for another phone.
  $('joystick').hidden = Math.min(screen.width, screen.height) < 500;
  go.focus({ preventScroll: true });
  tab.remove('refreshed'); // see startFailed in index.html
  window.game = { sim, view, remote }; // handy for tuning from the browser console
}

blockZoom();
boot().catch((error) => {
  console.error(error);
  window.startFailed(error);
});

// Lets the game be installed and played offline. See sw.js.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline play is unavailable', error));
}
