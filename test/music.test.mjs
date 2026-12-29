import test from 'node:test';
import assert from 'node:assert/strict';
import { BARS, SONGS, STEPS, chordOf, songOf, tuneOf } from '../src/songs.js';
import { RATE, render } from '../src/synth.js';

for (const [name, song] of Object.entries(SONGS)) {
  test(`${name}: every bar is full, and the tune fits the chords`, () => {
    const chords = song.chords.split(' ').map(chordOf);
    assert.equal(chords.length, 8);
    assert.equal(song.parts.length * 8, BARS);
    for (const line of ['bass', 'arp', 'kick', 'snare', 'hat', 'open']) assert.equal(song[line].length, STEPS, line);
    for (const tune of song.tunes.map(tuneOf)) {
      assert.equal(tune.length, 8);
      tune.forEach((bar, i) => {
        assert.equal(bar.reduce((sum, { long }) => sum + long, 0), STEPS, `bar ${i + 1}`);
        const steps = bar.filter(({ note }) => note !== null), fits = steps.filter(({ note }) => chords[i].includes(note % 12));
        const long = (list) => list.reduce((sum, one) => sum + one.long, 0);
        assert.ok(long(fits) >= long(steps) / 2, `bar ${i + 1} is mostly outside its chord`);
      });
    }
  });

  test(`${name}: it sounds, isn't too loud, and loops without a click`, () => {
    const sides = render(name);
    assert.ok(Math.abs(sides[0].length / RATE - (BARS * 4 * 60) / song.bpm) < 0.1);
    for (const side of sides) {
      let top = 0, sum = 0;
      for (const y of side) { top = Math.max(top, Math.abs(y)); sum += y * y; }
      const loud = Math.sqrt(sum / side.length);
      assert.ok(top < 0.95, `peak ${top}`);
      assert.ok(loud > 0.12 && loud < 0.22, `loudness ${loud}`);
      // The jump from the end to the beginning is like the one at any other beat.
      let beat = 0;
      const step = side.length / BARS / 4;
      for (let at = step; at < side.length; at += step) beat = Math.max(beat, Math.abs(side[at] - side[at - 1]));
      assert.ok(Math.abs(side[0] - side.at(-1)) <= beat * 1.2);
    }
  });
}

test('every place has a song', () => {
  assert.equal(songOf({ match: {} }), 'football');
  assert.equal(songOf({ fight: {} }), 'fight');
  for (const look of ['city', 'beach', 'glades']) assert.equal(songOf({ track: { look } }), look);
  assert.ok(SONGS[songOf({ arena: {} })]);
});
