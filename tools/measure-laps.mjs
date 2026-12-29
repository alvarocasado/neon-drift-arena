// How long one lap takes a computer driver alone on a map, at every level. Copy the line into src/maps.js.
// Run with: node tools/measure-laps.mjs <map id>. One level after the map id measures only that one.
import RAPIER from '../vendor/rapier.mjs';
import { createCar, stepCar } from '../src/car.js';
import { createDriver, LEVEL } from '../src/driver.js';
import { STEP } from '../src/sim.js';
import { buildTrack, grid, trace, trackOf } from '../src/track.js';
import { armed } from '../src/weapons.js';

await RAPIER.init();
const track = trackOf(process.argv[2] ?? 'city'), laps = [], only = Number(process.argv[3]);
for (let level = only || LEVEL.min; level <= (only || LEVEL.max); level++) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 });
  world.timestep = STEP;
  buildTrack(RAPIER, world, track);
  const start = grid(track, 0), driver = createDriver({ track, corner: level, lane: 0 });
  const racer = { car: createCar(RAPIER, world, start), at: track.locate(start.x, start.z), gear: { ...armed(), boost: 0 }, total: 0 };
  const passed = []; // when it crossed the line
  for (let t = 0; passed.length < 3 && t < 400; t += STEP) {
    stepCar(racer.car, driver.drive(racer, [], STEP), STEP);
    world.step();
    const old = racer.at;
    racer.at = trace(track, racer.car, old);
    if (racer.at.along - old.along < -track.length / 2) passed.push(t);
  }
  laps.push(passed.length < 3 ? NaN : Math.round((passed[2] - passed[1]) * 10) / 10);
}
console.log(`laps: [${laps.join(', ')}],`);
