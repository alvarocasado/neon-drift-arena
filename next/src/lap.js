// Your best lap on a map, kept as a list of places, so a ghost can drive it again. Ghost mode is you alone against that lap.
import { turnTo } from './math.js';
import { ROAD } from './track.js';
import { VEHICLES } from './vehicles.js';

const EVERY = 0.1; // seconds between two places

// A place in ghost mode is the map with this in front.
const TRIAL = 'trial-';
export const isTrial = (place) => place.startsWith(TRIAL);
export const trialOf = (map) => TRIAL + map;
export const mapOf = (place) => (isTrial(place) ? place.slice(TRIAL.length) : place);

// Writes a lap down while it is driven. Call step for every step of the game, and done when the car is back at the line.
// path: x, z and heading of each place, in centimetres and thousandths of a radian. The last place is where the lap ended.
export function recordLap(stepTime) {
  const each = Math.round(EVERY / stepTime), path = [];
  let steps = 0;
  const add = ({ x, z, heading }) => path.push(Math.round(x * 100), Math.round(z * 100), Math.round(heading * 1000));
  return {
    step(spot) { if (steps++ % each === 0) add(spot); },
    done(spot, time, car) { add(spot); return { time, car, path }; },
  };
}

// Makes a lap ready to drive again, or gives null when it is no whole lap of this track. It may come from an older copy of the
// game, or from a map that has changed since.
export function readLap(track, saved) {
  const { time, car, path } = saved ?? {};
  if (!(time > 5 && time < 600) || !Object.hasOwn(VEHICLES, car) || !Array.isArray(path) || !path.every(Number.isFinite)) return null;
  const last = Math.ceil(time / EVERY - 1e-6);
  if (path.length !== (last + 1) * 3) return null;

  // Where on the road each place is, and how far into the lap
  const spots = [];
  for (let i = 0, near = 0, far = 0, along = 0; i <= last; i++) {
    const x = path[i * 3] / 100, z = path[i * 3 + 1] / 100, at = track.locate(x, z, near);
    if (Math.abs(at.side) > ROAD + 1) return null;
    let moved = at.along - along;
    if (Math.abs(moved) > track.length / 2) moved -= Math.sign(moved) * track.length;
    far += moved;
    ({ index: near, along } = at);
    spots.push({ x, z, heading: path[i * 3 + 2] / 1000, far, most: Math.max(far, spots.at(-1)?.most ?? -Infinity) });
  }
  if (Math.abs(spots[0].far) > 5 || Math.abs(spots[last].far - track.length) > 5) return null;

  const when = (i) => Math.min(i * EVERY, time);
  return {
    time, car,
    // Where the ghost is, this many seconds into the lap. At the end it goes round again.
    pose(seconds) {
      const t = ((seconds % time) + time) % time, i = Math.min(last - 1, Math.floor(t / EVERY)), a = spots[i], b = spots[i + 1];
      const share = (t - when(i)) / (when(i + 1) - when(i)), mix = (key) => a[key] + (b[key] - a[key]) * share;
      const heading = a.heading + turnTo(a.heading, b.heading) * share, along = ((mix('far') % track.length) + track.length) % track.length;
      const index = Math.round(along / track.gap) % track.count, at = { index, along: index ? along : along > track.length / 2 ? along - track.length : along };
      const { tx, tz } = track.list[index], slope = track.slope(at) * (Math.sin(heading) * tx + Math.cos(heading) * tz);
      return { x: mix('x'), y: track.height(at), z: mix('z'), heading, climb: Math.atan(slope) };
    },
    // How many seconds it took to get this many metres into the lap
    timeAt(far) {
      let low = 0, high = last;
      if (far <= spots[0].most) return 0;
      if (far >= spots[last].most) return time;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (spots[middle].most <= far) low = middle; else high = middle;
      }
      const share = (far - spots[low].most) / (spots[high].most - spots[low].most);
      return when(low) + (when(high) - when(low)) * share;
    },
  };
}
