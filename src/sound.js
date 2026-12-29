// All sound is made here from simple waves and noise, so there is nothing to download.
import { createMusic } from './music.js';
import { kept } from './page.js';

const KEY = 'neon-drift-sound', CHOICES = ['on', 'effects', 'off']; // with music, without music, silent
const GEARS = [0, 9, 16, 24, 33, 44, 62]; // speed at which each gear ends, m/s

export function createSound() {
  let choice = CHOICES.includes(kept.get(KEY)) ? kept.get(KEY) : 'on', on = choice !== 'off';
  let silent = false, ctx = null, music, out, noise, engine, rival, skid, rush, second = 99;

  const level = () => (on && !silent ? 0.55 : 0);
  const glide = (param, value, time = 0.05) => param.setTargetAtTime(value, ctx.currentTime, time);

  function motor(type) {
    const gain = ctx.createGain(), filter = ctx.createBiquadFilter(), waves = [];
    filter.type = 'lowpass';
    filter.Q.value = 2;
    for (const [ratio, level, shape] of [[1, 0.5, type], [1.01, 0.35, type], [0.5, 0.6, 'square']]) {
      const wave = ctx.createOscillator(), part = ctx.createGain();
      wave.type = shape;
      part.gain.value = level;
      wave.connect(part).connect(filter);
      wave.start();
      waves.push([wave.frequency, ratio]);
    }
    filter.connect(gain).connect(out);
    gain.gain.value = 0;
    return (tone, bright, volume) => {
      for (const [f, ratio] of waves) glide(f, tone * ratio);
      glide(filter.frequency, bright);
      glide(gain.gain, volume);
    };
  }

  function wind(type, frequency, q) {
    const from = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    from.buffer = noise;
    from.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = 0;
    from.connect(filter).connect(gain).connect(out);
    from.start();
    return (volume, pitch = frequency) => { glide(gain.gain, volume); glide(filter.frequency, pitch); };
  }

  function start() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const soft = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = level();
    out.connect(soft).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    engine = motor('sawtooth');
    rival = motor('sawtooth');
    skid = wind('bandpass', 1100, 3);
    rush = wind('bandpass', 700, 0.7);
    music = createMusic(ctx, out);
  }

  // Browsers allow sound only after a tap or a key on this page, and iPads may ask again after a call.
  const wake = () => {
    if (!on) return;
    try { if (!ctx) start(); } catch { return; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, wake, true);
  // Nothing plays on behind another app or tab.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ctx) wake(); } else ctx?.suspend().catch(() => {}); });

  // A tone that slides from one pitch to another and fades.
  const tone = (from, to, time, volume, type = 'sine', wait = 0) => {
    const wave = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + wait;
    wave.type = type;
    wave.frequency.setValueAtTime(from, t);
    wave.frequency.exponentialRampToValueAtTime(to, t + time);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    wave.connect(gain).connect(out);
    wave.start(t);
    wave.stop(t + time);
  };
  const crash = (time, volume, pitch) => {
    const from = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), t = ctx.currentTime;
    from.buffer = noise;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.exponentialRampToValueAtTime(80, t + time);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + time);
    from.connect(filter).connect(gain).connect(out);
    from.start(t, Math.random() * 0.3, time);
  };

  const play = {
    lap: (v, mine, { trial, saved }) => { if (trial) (saved ? [660, 880, 1320] : [660]).forEach((f, i) => tone(f, f + 2, 0.3, 0.28, 'triangle', i * 0.12)); },
    shot: (v) => tone(1500, 240, 0.13, 0.22 * v, 'square'),
    hit: (v) => { crash(0.45, 0.9 * v, 1800); tone(170, 45, 0.35, 0.7 * v); },
    ram: (v) => { crash(0.3, 0.7 * v, 1400); tone(120, 50, 0.25, 0.5 * v); },
    out: (v) => { crash(1.1, 1 * v, 3000); tone(220, 30, 0.9, 0.8 * v, 'sawtooth'); },
    back: (v, mine) => { if (mine) tone(330, 880, 0.4, 0.25, 'triangle'); },
    kick: (v) => { tone(240, 90, 0.16, 0.6 * v); crash(0.08, 0.3 * v, 2200); },
    goal: (v, mine, { team }, mate) => {
      crash(1.6, 0.8, 3600);
      (team !== mate ? [392, 330, 262] : [523, 659, 784, 1047]).forEach((f, i) => tone(f, f + 2, 0.35, 0.3, 'triangle', i * 0.13));
    },
    burst: (v) => crash(0.35, 0.6 * v, 2600),
    block: (v) => { tone(900, 1700, 0.25, 0.25 * v, 'triangle'); crash(0.15, 0.3 * v, 5000); },
    jam: (v) => { for (let i = 0; i < 4; i++) tone(300 + (i % 2) * 500, 120, 0.12, 0.16 * v, 'square', i * 0.09); },
    slip: (v) => tone(700, 260, 0.5, 0.16 * v, 'triangle'),
    pick: (v, mine) => { if (mine) { tone(660, 662, 0.1, 0.25, 'triangle'); tone(990, 992, 0.2, 0.25, 'triangle', 0.08); } },
    drift: (v, mine, { size }) => { if (mine) for (let i = 0; i <= size; i++) tone(440 * 1.26 ** i, 442 * 1.26 ** i, 0.12, 0.2, 'triangle', i * 0.06); },
    nitro: (v) => { crash(0.9, 0.5 * v, 3200); tone(120, 520, 0.7, 0.25 * v, 'sawtooth'); },
    shield: (v) => tone(320, 960, 0.35, 0.25 * v),
    missile: (v) => { crash(0.6, 0.5 * v, 2400); tone(420, 150, 0.5, 0.15 * v, 'sawtooth'); },
    oil: (v) => tone(260, 90, 0.3, 0.3 * v),
    emp: (v) => { tone(80, 1400, 0.45, 0.25 * v, 'sawtooth'); crash(0.4, 0.4 * v, 5000); },
  };

  // Buttons and cards in the menu
  const taps = {
    move: () => tone(1250, 1100, 0.045, 0.09, 'triangle'),
    tap: () => tone(700, 820, 0.07, 0.13, 'triangle'),
    pick: () => { tone(520, 540, 0.09, 0.16, 'triangle'); tone(780, 800, 0.16, 0.16, 'triangle', 0.06); },
    back: () => { tone(620, 600, 0.08, 0.13, 'triangle'); tone(415, 400, 0.13, 0.13, 'triangle', 0.05); },
    no: () => tone(190, 150, 0.13, 0.2, 'square'),
  };

  return {
    get choice() { return choice; },
    toggle() {
      choice = CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length];
      on = choice !== 'off';
      kept.set(KEY, choice);
      wake();
      if (ctx) glide(out.gain, level(), 0.02);
      return on;
    },
    // The site around the game wants silence, whatever the player chose here.
    mute(yes) {
      silent = yes;
      if (ctx) glide(out.gain, level(), 0.02);
    },

    // Every frame: the song that belongs here, how it sounds, and the one that probably comes next. See src/music.js.
    song(name, how) { if (ctx?.state === 'running') music.play(choice === 'on' && !silent ? name : null, how); },

    tap(kind) { if (on && ctx?.state === 'running') taps[kind](); },

    // Something happened in the game. The further away, the quieter.
    hear(event, sim) {
      if (!on || ctx?.state !== 'running') return;
      const who = event.racer ?? event.by, mine = sim.players.includes(who), me = sim.pose(), p = who ? sim.pose(who) : event;
      const far = Math.hypot((event.x ?? p.x) - me.x, (event.z ?? p.z) - me.z);
      const volume = mine || event.kind === 'goal' ? 1 : Math.max(0, 0.7 - far / 90);
      if (volume > 0.03) play[event.kind === 'use' ? event.item : event.kind]?.(volume, mine, event, sim.racers[0].team);
    },
    // The same again in a replay, deeper as it is slow. The tune of a goal isn't played twice.
    again({ kind }) {
      if (!on || ctx?.state !== 'running') return;
      if (kind === 'goal' || kind === 'out') { crash(1.8, 0.8, 1500); tone(110, 28, 1.4, 0.7, 'sawtooth'); }
      else if (kind === 'kick') tone(120, 45, 0.35, 0.6);
      else if (kind === 'hit' || kind === 'ram') { crash(0.7, 0.6, 700); tone(80, 30, 0.6, 0.5); }
    },
    bump(size) { if (on && ctx?.state === 'running') crash(0.2, Math.min(0.7, size * 0.07), 900); },

    // The stars after a game, one note each
    stars(count) { if (on && ctx?.state === 'running') for (let i = 0; i < count; i++) tone(660 * 1.26 ** i, 662 * 1.26 ** i, 0.4, 0.28, 'triangle', 0.25 + i * 0.22); },

    // Every frame: engines, tyres and the countdown. driving is false in the menus.
    update(sim, driving, throttle) {
      if (ctx?.state !== 'running') return;
      if (!driving || !on) { for (const quiet of [engine, rival]) quiet(60, 200, 0); skid(0); rush(0); second = 99; return; }
      const revs = (v) => {
        const g = Math.max(1, GEARS.findIndex((top) => v < top)), low = GEARS[g - 1], high = GEARS[g];
        return g === 1 ? 0.25 + 0.75 * (v / high) : 0.52 + 0.48 * ((v - low) / (high - low));
      };
      const { car, gear } = sim.racers[0], v = Math.min(60, Math.hypot(car.vx, car.vz)), r = revs(v), push = gear.boosting || gear.nitro > 0;
      engine(42 + r * 125 + (push ? 14 : 0), 260 + r * 900 + throttle * 700, 0.1 + throttle * 0.07);
      skid(car.sliding > 0.4 && v > 6 ? Math.min(0.3, Math.abs(car.slip) * 0.45) : 0, 900 + v * 14);
      rush(push ? 0.4 : (v / 60) ** 2 * 0.12, push ? 1300 : 500);

      const me = sim.pose();
      let near = null, gap = 60;
      for (const o of sim.racers.slice(1)) {
        if (o.out) continue;
        const p = sim.pose(o), d = Math.hypot(p.x - me.x, p.z - me.z);
        if (d < gap) { gap = d; near = o; }
      }
      if (near) rival(50 + revs(Math.min(60, Math.hypot(near.car.vx, near.car.vz))) * 140, 700, 0.09 * (1 - gap / 60));
      else rival(60, 200, 0);

      const now = Math.max(0, Math.ceil(-sim.clock));
      if (now !== second) {
        if (now && now < 4) tone(440, 441, 0.16, 0.3, 'triangle');
        else if (!now && second < 4) tone(880, 882, 0.5, 0.35, 'triangle');
        second = now;
      }
    },
  };
}
