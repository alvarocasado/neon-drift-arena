// The worker that plays a song into samples, so the game doesn't stutter meanwhile.
import { RATE, render } from './synth.js';

addEventListener('message', ({ data }) => {
  const sides = render(data);
  postMessage({ name: data, rate: RATE, sides }, sides.map(({ buffer }) => buffer));
});
