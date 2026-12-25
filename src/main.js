import RAPIER from '../vendor/rapier.mjs';
import { createSim, STEP } from './sim.js';
import { createView } from './view.js';
import { createInput } from './input.js';

const $ = (id) => document.getElementById(id);
const go = $('go');

async function boot() {
  await RAPIER.init();
  const sim = createSim(RAPIER);
  const view = createView($('view'), sim);
  let state = 'start'; // start, driving or paused

  const show = (next) => {
    state = next;
    $('start').hidden = state !== 'start';
    $('menu').hidden = state !== 'paused';
    $('hud').hidden = state !== 'driving';
    input.show(state === 'driving');
    if (state === 'driving') document.activeElement?.blur(); // so the keyboard keeps driving the car
    else $(state === 'paused' ? 'resume' : 'go').focus({ preventScroll: true });
  };
  const changeCamera = () => {
    if (state === 'driving') $('camera').textContent = view.toggle() === 'top' ? 'Chase view' : 'Top view';
  };
  const startAgain = () => {
    sim.reset();
    prev = now = sim.pose();
    left = 0;
    view.restart();
  };
  const restart = () => {
    if (state === 'start') return;
    startAgain();
    show('driving');
  };
  const pause = () => { if (state === 'driving') show('paused'); };
  const input = createInput({
    stick: $('stick'), brake: $('brake'), touchLayer: $('touch'), onCamera: changeCamera, onReset: restart,
    onPause: () => (state === 'paused' ? show('driving') : pause()),
  });
  $('camera').onclick = (e) => { changeCamera(); e.currentTarget.blur(); };
  $('pause').onclick = pause;
  $('resume').onclick = () => show('driving');
  $('restart').onclick = restart;
  $('exit').onclick = () => { startAgain(); show('start'); };
  // Switching app, locking the phone or taking a call pauses the game.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  let prev = sim.pose(), now = prev, left = 0, last = 0, quiet = 0;
  const shown = {};
  const write = (id, text) => { if (shown[id] !== text) $(id).textContent = shown[id] = text; };
  const idle = { steer: 0, throttle: 0, brake: 0 };

  const frame = (time) => {
    const real = last ? (time - last) / 1000 : 0;
    last = time;
    const dt = state === 'paused' ? 0 : Math.min(real, 0.05);
    const drive = state === 'driving' ? input.read(dt) : idle;

    left += dt;
    quiet -= dt;
    while (left >= STEP) {
      prev = now;
      sim.step(drive);
      now = sim.pose();
      left -= STEP;
      if (sim.bump > 1.2) {
        view.jolt(sim.bump);
        if (sim.bump > 3 && quiet <= 0) { view.burst(now.x, now.z); quiet = 0.3; }
      }
    }
    // Draw between the last two steps, so the motion is smooth at any screen refresh rate.
    const t = left / STEP;
    const turn = Math.atan2(Math.sin(now.heading - prev.heading), Math.cos(now.heading - prev.heading));
    view.draw({ x: prev.x + (now.x - prev.x) * t, z: prev.z + (now.z - prev.z) * t, heading: prev.heading + turn * t }, drive, dt);
    if (state !== 'paused') view.pace(real);

    write('kmh', String(Math.round(Math.hypot(sim.car.vx, sim.car.vz) * 3.6)));
    write('driftNow', sim.driftTime > 0.4 ? `${sim.driftTime.toFixed(1)} s` : '');
    write('driftBest', sim.bestDrift > 0.4 ? `Longest drift ${sim.bestDrift.toFixed(1)} s` : '');
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  go.disabled = false;
  go.textContent = 'Drive';
  go.onclick = () => show('driving');
  go.focus({ preventScroll: true });
  try { delete sessionStorage.refreshed; } catch { /* private browsing */ }
  window.game = { sim, view }; // handy for tuning from the browser console
}

boot().catch((error) => {
  console.error(error);
  window.startFailed(error);
});

// Lets the game be installed and played offline. See sw.js.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline play is unavailable', error));
}
