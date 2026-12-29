// The music, written down. All six songs are our own, so nobody else has rights to them. src/synth.js plays them.
//
// Each song is 32 bars of 16 steps, in four parts of 8 bars, and then starts over.
// chords: one for each of 8 bars. tunes: what the lead plays over them, as note:steps, with . for a rest.
// bass: 1 the root, 5 the fifth, 8 an octave up, - holds on, . rests. arp: which note of the chord, counted upwards.
// kick, snare, hat and open: x a hit, o a soft one, . nothing.
// parts: which tune (or none) and which instruments each part has.
export const BARS = 32, STEPS = 16;

const FOUR = 'x...x...x...x...', CLAP = '....x.......x...';
const PARTS = [
  { tune: null, has: 'drums bass arp pad' },
  { tune: 0, has: 'drums bass arp pad' },
  { tune: null, has: 'soft bass arp pad' },
  { tune: 1, has: 'drums bass arp pad' },
];

export const SONGS = {
  menu: {
    bpm: 92, lead: 'soft', bright: 0.7,
    chords: 'Am F C G Am F Dm Em',
    bass: '1--.1-1.1--.5-8.', arp: '0.2.1.3.2.4.3.1.',
    kick: 'x.......x.x.....', snare: CLAP, hat: 'x.o.x.o.x.o.x.oo', open: '................',
    tunes: [
      'E4:6 A4:6 B4:4 | C5:8 A4:8 | G4:6 E4:6 G4:4 | D5:12 B4:4 | C5:6 B4:6 A4:4 | A4:8 C5:4 F5:4 | F5:6 E5:6 D5:4 | E5:12 .:4',
      'A5:6 G5:2 E5:8 | F5:6 E5:2 C5:8 | E5:6 G5:6 E5:4 | D5:8 B4:8 | A5:6 B5:2 C6:8 | A5:8 F5:8 | D5:4 F5:4 A5:8 | G5:8 E5:4 B4:4',
    ],
    parts: [{ tune: null, has: 'arp pad bass' }, { tune: 0, has: 'soft bass arp pad' }, { tune: null, has: 'drums bass arp pad' }, { tune: 1, has: 'drums bass arp pad' }],
  },
  city: {
    bpm: 124, lead: 'saw', bright: 1,
    chords: 'F#m D A E F#m D Bm C#m',
    bass: '1.1.1.1.1.1.1.8.', arp: '0213243102132431',
    kick: FOUR, snare: CLAP, hat: 'o.xoo.xoo.xoo.xo', open: '..x...x...x...x.',
    tunes: [
      'C#5:3 F#5:3 E5:2 C#5:4 A4:4 | D5:3 F#5:3 E5:2 D5:4 A4:4 | C#5:3 E5:3 C#5:2 B4:4 A4:4 | B4:6 G#4:6 B4:4 | C#5:3 F#5:3 G#5:2 A5:4 F#5:4 | A5:6 F#5:6 D5:4 | D5:4 F#5:4 B5:4 A5:4 | G#5:12 .:4',
      'A5:6 G#5:2 F#5:8 | F#5:6 E5:2 D5:8 | E5:6 C#5:2 E5:8 | G#5:6 F#5:2 E5:8 | A5:6 B5:2 C#6:8 | D6:6 C#6:2 A5:8 | B5:6 A5:2 F#5:8 | G#5:8 E5:4 C#5:4',
    ],
    parts: PARTS,
  },
  beach: {
    bpm: 112, lead: 'saw', bright: 0.85,
    chords: 'Bbmaj7 C Am7 Dm7 Bbmaj7 C F F',
    bass: '1..1..1.1..1..8.', arp: '0.213.420.213.42',
    kick: FOUR, snare: CLAP, hat: 'x.o.x.oox.o.x.oo', open: '..x...x...x...x.',
    tunes: [
      'D5:4 F5:4 A5:6 G5:2 | G5:8 E5:4 C5:4 | E5:4 G5:2 E5:6 C5:4 | D5:12 A4:4 | D5:4 F5:4 A5:4 C6:4 | Bb5:2 A5:2 G5:8 E5:4 | F5:6 G5:2 A5:8 | A5:4 F5:4 C5:8',
      'F5:2 .:1 F5:2 .:1 F5:2 D5:4 F5:4 | G5:2 .:1 G5:2 .:1 G5:2 E5:4 G5:4 | A5:6 G5:2 E5:8 | F5:6 E5:2 D5:8 | D5:4 F5:4 Bb5:8 | C6:6 Bb5:2 G5:8 | A5:12 F5:4 | C5:4 F5:4 A5:4 C6:4',
    ],
    parts: PARTS,
  },
  glades: {
    bpm: 100, lead: 'soft', bright: 0.6,
    chords: 'Em7 A Em7 A Cmaj7 D Em7 Bm',
    bass: '1..1..8...1.5.8.', arp: '0..3..1..4..2.3.',
    kick: 'x.....x...x.....', snare: '........x.......', hat: 'x.oox.oox.oox.oo', open: '......x.......x.',
    tunes: [
      'B4:6 D5:6 E5:4 | C#5:8 E5:4 A4:4 | G5:6 E5:6 D5:4 | E5:12 C#5:4 | E5:6 G5:6 B5:4 | A5:8 F#5:4 D5:4 | E5:6 D5:2 B4:8 | D5:4 F#5:4 B4:8',
      'E5:2 G5:2 A5:2 B5:6 A5:4 | A5:4 E5:4 C#5:8 | E5:2 G5:2 A5:2 B5:6 D6:4 | C#6:4 A5:4 E5:8 | B5:6 G5:6 E5:4 | A5:6 F#5:6 D5:4 | G5:4 F#5:4 E5:8 | F#5:8 D5:8',
    ],
    parts: PARTS,
  },
  fight: {
    bpm: 132, lead: 'hard', bright: 1.2,
    chords: 'Cm Cm Ab Bb Cm Cm Fm G',
    bass: '1.11.11.1.11.181', arp: '0.1.2.1.0.1.2.3.',
    kick: 'x...x...x...x.x.', snare: CLAP, hat: 'x.x.x.x.x.x.x.xx', open: '..x.......x.....',
    tunes: [
      'C5:2 .:1 C5:2 .:1 Eb5:2 C5:2 .:1 G4:2 Bb4:3 | C5:2 .:1 C5:2 .:1 Eb5:2 F5:4 Eb5:4 | Ab5:4 G5:4 Eb5:8 | F5:4 D5:4 Bb4:8 | C5:2 .:1 C5:2 .:1 Eb5:2 C5:2 .:1 G4:2 Bb4:3 | C5:2 .:1 C5:2 .:1 Eb5:2 G5:4 F5:4 | Ab5:6 G5:2 F5:8 | G5:8 D5:4 B4:4',
      'G5:12 Eb5:4 | C6:8 Bb5:4 G5:4 | Ab5:12 Eb5:4 | Bb5:8 F5:8 | G5:6 Ab5:2 G5:8 | Eb5:4 G5:4 C6:8 | C6:6 Bb5:2 Ab5:8 | B5:12 G5:4',
    ],
    parts: PARTS,
  },
  football: {
    bpm: 126, lead: 'saw', bright: 1,
    chords: 'G D Em C G D C D',
    bass: '1.8.1.8.1.8.1.8.', arp: '0.2.1.2.0.2.1.3.',
    kick: FOUR, snare: '....x.......x..x', hat: 'o.x.o.x.o.x.o.xx', open: '..x...x...x...x.',
    tunes: [
      'G5:4 B5:4 D6:4 B5:4 | A5:6 F#5:2 D5:8 | G5:4 B5:4 E6:4 D6:4 | C6:8 G5:8 | B5:3 B5:3 A5:2 G5:8 | A5:3 A5:3 G5:2 F#5:8 | E5:4 G5:4 C6:8 | D6:4 C6:4 A5:8',
      'D5:2 G5:2 B5:4 B5:2 A5:2 G5:4 | F#5:2 A5:2 D6:4 C6:4 A5:4 | B5:6 A5:2 G5:8 | G5:6 E5:2 C5:8 | D5:2 G5:2 B5:4 D6:8 | C6:2 B5:2 A5:4 F#5:8 | E5:4 G5:4 E6:8 | D6:8 A5:8',
    ],
    parts: PARTS,
  },
};

const TONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, KINDS = { '': [0, 4, 7], m: [0, 3, 7], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };
const toneOf = (letter, sign) => (TONES[letter] + (sign === '#' ? 1 : sign === 'b' ? 11 : 0)) % 12;

// A chord as its notes within an octave, the root first. A note as its number, 69 being the A of 440 Hz.
export const chordOf = (name) => {
  const [, letter, sign, kind] = name.match(/^([A-G])([#b]?)(.*)$/);
  return KINDS[kind].map((up) => (toneOf(letter, sign) + up) % 12);
};
export const noteOf = (name) => {
  const [, letter, sign, octave] = name.match(/^([A-G])([#b]?)(\d)$/);
  return 12 * (Number(octave) + 1) + toneOf(letter, sign);
};
// A tune as a list for each bar: { note, at, long }, in steps
export const tuneOf = (text) => text.split('|').map((bar) => {
  let at = 0;
  return bar.trim().split(/\s+/).map((word) => {
    const [name, steps] = word.split(':'), one = { note: name === '.' ? null : noteOf(name), at, long: Number(steps) };
    at += one.long;
    return one;
  });
});

// Which song goes with a place
const LOOKS = { city: 'city', beach: 'beach', glades: 'glades' };
export const songOf = (sim) => (sim.match ? 'football' : sim.fight ? 'fight' : LOOKS[sim.track?.look] ?? 'beach');
