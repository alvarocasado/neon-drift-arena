// Plays a song from src/songs.js into plain lists of samples, with simple waves and noise.
// It runs in a worker (src/band.js), and is the same on every device. Everything wraps around at the end, so a song loops without a gap.
import { BARS, SONGS, STEPS, chordOf, tuneOf } from './songs.js';

export const RATE = 32000;
const HZ = (note) => 440 * 2 ** ((note - 69) / 12), TAU = Math.PI * 2;

// The edge of a saw or square wave, rounded, so high notes don't whistle
const edge = (t, dt) => {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
};
const saw = (t, dt) => 2 * t - 1 - edge(t, dt);
const square = (t, dt, wide) => (t < wide ? 1 : -1) + edge(t, dt) - edge((t + 1 - wide) % 1, dt) - (2 * wide - 1);

const LEADS = {
  soft: { shape: (t, dt) => 0.75 * Math.sin(TAU * t) + 0.25 * square(t, dt, 0.5), level: 0.17, from: 3800, to: 2400 },
  saw: { shape: saw, level: 0.19, from: 5200, to: 3400 },
  hard: { shape: (t, dt) => square(t, dt, 0.3), level: 0.17, from: 5000, to: 3000 },
};

export function render(name) {
  const song = SONGS[name], step = Math.round((RATE * 60) / song.bpm / 4), size = step * STEPS * BARS;
  const make = () => [new Float32Array(size), new Float32Array(size)];
  const dry = make(), wet = make(), pads = make(); // wet: also sent to the echo and the room. pads: gives way to the kick drum.
  const duck = new Float32Array(size).fill(1);
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 1073741823.5) - 1; };

  // One note of a wave through a filter that closes. Times in seconds.
  const play = (to, at, note, long, { shape, level, from, to: low, attack = 0.004, fade = 0.06, fall = 0.25, q = 0.8, pan = 0, off = 0, wobble = 0 }) => {
    const hz = HZ(note) * (1 + off), n = Math.round((long + fade) * RATE), left = Math.cos((pan + 1) * Math.PI / 4), right = Math.sin((pan + 1) * Math.PI / 4);
    let phase = Math.abs(off * 977) % 1, a = 0, b = 0, f = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      const dt = hz * (wobble && t > 0.18 ? 1 + wobble * Math.sin(TAU * 5.3 * t) : 1) / RATE;
      phase += dt;
      if (phase >= 1) phase -= 1;
      if (i % 16 === 0) f = 2 * Math.sin(Math.PI * Math.min(0.16, (low + (from - low) * Math.exp(-t / fall)) / RATE));
      b += f * a;
      a += f * (shape(phase, dt) - b - q * a);
      const loud = level * Math.min(1, t / attack) * (t > long ? Math.max(0, 1 - (t - long) / fade) : 1), j = (at + i) % size;
      to[0][j] += b * loud * left;
      to[1][j] += b * loud * right;
    }
  };

  const kick = (at, loud) => {
    let phase = 0;
    for (let i = 0; i < RATE * 0.3; i++) {
      const t = i / RATE;
      phase += (46 + 130 * Math.exp(-t / 0.028)) / RATE;
      const y = (Math.sin(TAU * phase) * Math.exp(-t / 0.11) + noise() * 0.25 * Math.exp(-t / 0.003)) * 0.52 * loud * Math.min(1, (0.3 - t) / 0.03);
      dry[0][(at + i) % size] += y;
      dry[1][(at + i) % size] += y;
      const k = (at + i) % size;
      duck[k] = Math.min(duck[k], 1 - 0.6 * loud * Math.exp(-t / 0.12) * Math.min(1, t / 0.004));
    }
  };
  // The big snare of the eighties: a room that shuts all at once
  const snare = (at, loud) => {
    let last = 0;
    for (let i = 0; i < RATE * 0.24; i++) {
      const t = i / RATE, n = noise(), high = n - last * 0.6;
      last = n;
      const shut = t < 0.17 ? 1 : Math.max(0, 1 - (t - 0.17) / 0.05), y = loud * (high * 0.2 * (0.35 + 0.65 * Math.exp(-t / 0.05)) * shut + 0.2 * Math.sin(TAU * (185 * t + 1.2 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.06));
      wet[0][(at + i) % size] += y;
      wet[1][(at + i) % size] += y;
    }
  };
  const hat = (at, loud, long, pan) => {
    let a = 0, b = 0;
    for (let i = 0; i < RATE * long * 5; i++) {
      const n = noise(), y = n - 2 * a + b;
      b = a;
      a = n;
      const v = y * 0.042 * loud * Math.exp(-i / RATE / long);
      dry[0][(at + i) % size] += v * (1 - pan);
      dry[1][(at + i) % size] += v * (1 + pan);
    }
  };

  const chords = song.chords.split(' ').map(chordOf), tunes = song.tunes.map(tuneOf), second = step / RATE, { bright } = song;
  const hits = (line, at, hit) => [...line].forEach((c, i) => { if (c === 'x' || c === 'o') hit(at + i * step, c === 'x' ? 1 : 0.5); });
  for (let bar = 0; bar < BARS; bar++) {
    const part = song.parts[bar >> 3], has = part.has.split(' '), at = bar * STEPS * step, chord = chords[bar % 8], end = bar % 8 === 7;
    // The chord, close together around the middle C, and the arp above it
    const near = chord.map((tone) => 55 + ((tone - 55) % 12 + 12) % 12).sort((x, y) => x - y);
    const root = 29 + ((chord[0] - 29) % 12 + 12) % 12;

    if (has.includes('drums')) {
      hits(end ? song.kick.slice(0, 12) + 'x.x.' : song.kick, at, kick);
      hits(end ? song.snare.slice(0, 10) + 'o.xoxx' : song.snare, at, snare);
      hits(song.hat, at, (when, loud) => hat(when, loud, 0.016, 0.25));
      hits(song.open, at, (when) => hat(when, 0.8, 0.055, -0.25));
    } else if (has.includes('soft')) {
      hits('x.......x.......', at, (when) => kick(when, 0.8));
      hits(song.hat, at, (when, loud) => hat(when, loud * 0.7, 0.014, 0.25));
      if (end) hits('........o.o.oxxx', at, snare);
    }
    if (has.includes('bass')) for (let i = 0; i < STEPS; i++) {
      const c = song.bass[i];
      if (c === '.' || c === '-') continue;
      let long = 1;
      while (song.bass[i + long] === '-') long++;
      const note = root + (c === '8' ? 12 : c === '5' ? 7 : 0), time = long * second * 0.9;
      play(dry, at + i * step, note, time, { shape: saw, level: 0.25, from: 1500 * bright, to: 220, fall: 0.09, q: 0.55, fade: 0.02 });
      play(dry, at + i * step, note, time, { shape: (t) => Math.sin(TAU * t), level: 0.2, from: 4000, to: 4000, fade: 0.02 });
    }
    if (has.includes('pad')) near.forEach((note, i) => {
      for (const side of [-1, 1]) play(pads, at, note, STEPS * second - 0.05, { shape: saw, level: 0.075, from: 900 * bright, to: 1500 * bright, fall: 0.8, attack: 0.12, fade: 0.3, off: side * (0.0035 + i * 0.0006), pan: side * 0.8, q: 1.2 });
    });
    if (has.includes('arp')) [...song.arp].forEach((c, i) => {
      if (c === '.') return;
      const n = Number(c), note = near[n % near.length] + 12 * (1 + Math.floor(n / near.length));
      play(wet, at + i * step, note, second * 0.7, { shape: (t, dt) => square(t, dt, 0.35), level: part.tune === null ? 0.06 : 0.036, from: 3800 * bright, to: 700, fall: 0.07, pan: i % 2 ? 0.55 : -0.55 });
    });
    if (part.tune !== null) for (const { note, at: when, long } of tunes[part.tune][bar % 8]) {
      if (note === null) continue;
      const { from, to, ...sound } = LEADS[song.lead];
      for (const side of [-1, 1]) play(wet, at + when * step, note, long * second - 0.03, { ...sound, level: sound.level * 0.75, from: from * bright, to: to * bright, attack: 0.012, fade: 0.09, wobble: 0.004, off: side * 0.0022, pan: side * 0.3 });
    }
  }

  // Echo from side to side, and a room. Twice around the loop, so its beginning has the echo of its end.
  const echo = make(), late = step * 3;
  for (let i = 0; i < size * 2; i++) {
    const j = i % size, k = (j - late + size) % size;
    echo[0][j] = (wet[0][k] + wet[1][k]) * 0.2 + echo[1][k] * 0.42;
    echo[1][j] = echo[0][k] * 0.75;
  }
  const room = make();
  [0, 1].forEach((side) => {
    const combs = [1187, 1361, 1523, 1693].map((n) => ({ line: new Float32Array(n + side * 29), at: 0, low: 0 })), spread = [401, 137].map((n) => ({ line: new Float32Array(n + side * 11), at: 0 }));
    for (let i = 0; i < size * 2; i++) {
      const j = i % size, x = (wet[side][j] + pads[side][j] * 0.7) * 0.05;
      let y = 0;
      for (const c of combs) {
        const old = c.line[c.at];
        c.low = old * 0.65 + c.low * 0.35;
        c.line[c.at] = x + c.low * 0.8;
        c.at = (c.at + 1) % c.line.length;
        y += old;
      }
      for (const s of spread) {
        const old = s.line[s.at], z = y + old * 0.5;
        s.line[s.at] = z;
        s.at = (s.at + 1) % s.line.length;
        y = old - z * 0.5;
      }
      room[side][j] = y;
    }
  });

  // Together, every song equally loud, with soft edges where it gets too much
  const out = make();
  let sum = 0;
  for (const side of [0, 1]) for (let i = 0; i < size; i++) {
    const y = dry[side][i] + wet[side][i] + (pads[side][i] + echo[side][i] + room[side][i]) * duck[i];
    out[side][i] = y;
    sum += y * y;
  }
  const loud = 0.17 / Math.sqrt(sum / size / 2);
  for (const side of out) for (let i = 0; i < size; i++) side[i] = Math.tanh(side[i] * loud);
  return out;
}
