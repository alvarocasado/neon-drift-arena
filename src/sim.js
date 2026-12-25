// The whole game without any drawing, so it can also run in tests.
import { createCar, stepCar, readHeading } from './car.js';
import { buildArena, START } from './arena.js';

export const STEP = 1 / 120;

export function createSim(RAPIER) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 }); // a little heavy, so things land with a thud
  world.timestep = STEP;
  const arena = buildArena(RAPIER, world);
  const car = createCar(RAPIER, world, START);
  const sim = {
    world, car, things: arena.things,
    driftTime: 0, lastDrift: 0, bestDrift: 0,
    bump: 0, // size of the knock in the latest step, as a change of speed in m/s

    step(input) {
      stepCar(car, input, STEP);
      const before = car.body.linvel();
      world.step();
      const after = car.body.linvel();
      sim.bump = Math.hypot(after.x - before.x, after.z - before.z);

      const slideNow = Math.abs(car.slip) > 0.17 && Math.hypot(car.vx, car.vz) > 7;
      if (slideNow) sim.driftTime += STEP;
      else if (sim.driftTime > 0) {
        sim.lastDrift = sim.driftTime;
        sim.bestDrift = Math.max(sim.bestDrift, sim.driftTime);
        sim.driftTime = 0;
      }
      if (sim.bump > 3) sim.driftTime = 0; // a crash is not a drift
      // Resting things fall asleep to save work. Wake them after a knock, or a stack could hang in the air.
      if (sim.bump > 0.2) for (const { body: thing } of sim.things) thing.wakeUp();
    },

    reset() {
      const { body } = car;
      body.setTranslation({ x: START.x, y: body.translation().y, z: START.z }, true);
      body.setRotation({ x: 0, y: Math.sin(START.heading / 2), z: 0, w: Math.cos(START.heading / 2) }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      Object.assign(car, { steer: 0, pull: 0, side: 0, speed: 0, slip: 0, sliding: 0, drift: 0, hard: 0, vx: 0, vz: 0, heading: START.heading });
      sim.driftTime = 0;
      arena.reset();
    },

    pose() {
      const p = car.body.translation();
      return { x: p.x, z: p.z, heading: readHeading(car.body) };
    },
  };
  return sim;
}
