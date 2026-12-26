import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from './sim.js';
import { createView } from './view.js';
import { createInput, blockZoom, onPress } from './input.js';
import { createHud } from './hud.js';
import { createRemote } from './remote.js';
import { keepAwake } from './awake.js';
import { CARS, loadCars } from './cars.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const go = $('go');

async function boot() {
  await Promise.all([RAPIER.init(), loadCars()]);
  const sims = {}; // each place is built the first time you go there
  const view = createView($('view'));
  const hud = createHud(), sound = createSound();
  let sim, prev, now, left = 0, last = 0, quiet = 0, after = 0;
  let state = 'start'; // start, driving, paused, finished or pairing
  let used = 0; // when the state last changed or the phone last pressed something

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
      if (place === 'track') sim.setRaces(hud.races());
      view.load(sim);
      hud.enter(sim);
      if (window.game) window.game.sim = sim;
    }
    startAgain();
  };

  const screens = { start: ['start', 'go'], paused: ['menu', 'resume'], finished: ['results', 'again'], pairing: ['pair', 'unpair'] };
  // What the phone joystick shows in each state: buttons that press the ones here.
  const phoneButtons = { start: ['go', 'free', 'car'], paused: ['resume', 'restart', 'sound', 'exit'], finished: ['again', 'leave'], driving: ['camera', 'pause'], pairing: ['go', 'free'] };
  const tellPhone = () => remote.show({
    driving: state === 'driving',
    title: { paused: 'Paused', finished: $('won').textContent }[state] ?? '',
    buttons: phoneButtons[state].map((id) => [id, id === 'car' ? `Car: ${$(id).textContent}` : $(id).textContent]),
  });
  const show = (next) => {
    state = next;
    used = performance.now();
    for (const [name, [id]] of Object.entries(screens)) $(id).hidden = state !== name;
    $('hud').hidden = state !== 'driving';
    input.show(state === 'driving');
    if (state === 'driving') document.activeElement?.blur(); // so the keyboard keeps driving the car
    else $(screens[state][1]).focus({ preventScroll: true });
    view.show(state === 'start' || state === 'pairing');
    if (state === 'start') hud.showBest();
    tellPhone();
  };
  const changeCamera = () => {
    if (state === 'driving') $('camera').textContent = view.toggle() === 'top' ? 'Chase view' : 'Top view';
    tellPhone();
  };
  const restart = () => {
    if (state === 'start') return;
    startAgain();
    show('driving');
  };
  const exit = () => { goTo('track'); show('start'); };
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
    onPause: () => (state === 'paused' ? show('driving') : pause()),
  });
  onPress($('camera'), changeCamera);
  onPress($('pause'), pause);
  $('resume').onclick = () => show('driving');
  $('restart').onclick = $('again').onclick = restart;
  const nameSound = () => { $('sound').textContent = sound.on ? 'Sound on' : 'Sound off'; };
  nameSound();
  $('sound').onclick = () => { sound.toggle(); nameSound(); tellPhone(); };
  $('exit').onclick = $('leave').onclick = exit;
  go.onclick = () => { goTo('track'); show('driving'); };
  $('joystick').onclick = () => { show('pairing'); remote.open(); };
  // Your car, remembered on this device.
  const CAR_KEY = 'neon-drift-car';
  let mine = 0;
  try { mine = Math.max(0, CARS.findIndex((c) => c.id === localStorage.getItem(CAR_KEY))); } catch { /* private browsing */ }
  const pickCar = (next) => {
    mine = (next + CARS.length) % CARS.length;
    $('car').textContent = CARS[mine].name;
    $('car').setAttribute('aria-label', `Your car: ${CARS[mine].name}. Next car`);
    view.dress(CARS[mine].id);
    try { localStorage.setItem(CAR_KEY, CARS[mine].id); } catch { /* private browsing */ }
  };
  $('car').onclick = $('nextCar').onclick = () => { pickCar(mine + 1); tellPhone(); };
  $('lastCar').onclick = () => { pickCar(mine - 1); tellPhone(); };
  $('unpair').onclick = () => show('start');
  $('free').onclick = () => { goTo('arena'); show('driving'); };
  // Switching app, locking the phone or taking a call pauses the game.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // Awake while driving or pairing. With a phone connected, also through the menus, for ten minutes.
  keepAwake(() => state === 'driving' || state === 'pairing' || (remote.on && performance.now() - used < 6e5));

  const idle = { steer: 0, throttle: 0, brake: 0 };

  const frame = (time) => {
    const real = last ? (time - last) / 1000 : 0;
    last = time;
    const moving = state === 'driving' || state === 'finished';
    const dt = moving ? Math.min(real, 0.05) : 0;
    const drive = state === 'driving' ? input.read(dt) : idle;

    left += dt;
    quiet -= dt;
    while (left >= STEP) {
      prev = now;
      sim.step(drive);
      now = poses();
      left -= STEP;
      if (sim.bump > 1.2) {
        view.jolt(sim.bump);
        if (sim.bump > 3 && quiet <= 0) { sound.bump(sim.bump); view.burst(now[0].x, now[0].z); quiet = 0.3; }
      }
    }
    for (const event of sim.news.splice(0)) {
      const { kind, x, z, racer, item } = event;
      sound.hear(event, sim);
      if (kind === 'hit') {
        view.burst(x, z);
        if (racer === sim.racers[0]) { view.jolt(8); hud.hurt(); }
      } else if (kind === 'spark' || kind === 'burst' || kind === 'block') view.spark(x, z);
      else if (kind === 'use' && item === 'emp') view.wave(x, z);
      else if (kind === 'jam' && racer === sim.racers[0]) hud.hurt();
    }
    // Draw between the last two steps, so the motion is smooth at any screen refresh rate.
    const t = left / STEP;
    view.draw(now.map((b, i) => {
      const a = prev[i], turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: a.heading + turn * t };
    }), drive.brake > 0, dt);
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

  goTo('track');
  pickCar(mine);
  view.show(true);
  hud.showBest();
  requestAnimationFrame(frame);
  go.disabled = false;
  go.textContent = 'Race';
  $('free').hidden = $('garage').hidden = false;
  // A phone is too small to be the big screen for another phone.
  $('joystick').hidden = Math.min(screen.width, screen.height) < 500;
  go.focus({ preventScroll: true });
  try { delete sessionStorage.refreshed; } catch { /* private browsing */ }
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
