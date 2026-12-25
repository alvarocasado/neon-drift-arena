// The whole game without any drawing, so it can also run in tests.
import { createCar, stepCar, placeCar, readHeading } from './car.js';
import { buildArena, START } from './arena.js';
import { buildTrack, grid, TRACK } from './track.js';
import { createDriver, DRIVERS } from './driver.js';

export const STEP = 1 / 120;
export const LAPS = 3;
const COUNTDOWN = 3;

// place: 'arena' is free driving on your own, 'track' is a race against the computer drivers.
export function createSim(RAPIER, place = 'arena') {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 }); // a little heavy, so things land with a thud
  world.timestep = STEP;
  const racing = place === 'track';
  const ground = racing ? buildTrack(RAPIER, world) : buildArena(RAPIER, world);
  // You start at the back, so there is always someone to catch.
  const starts = racing ? [grid(DRIVERS.length), ...DRIVERS.map((_, i) => grid(i))] : [START];
  const racers = starts.map((start, i) => ({
    name: i ? DRIVERS[i - 1].name : 'You',
    color: i ? DRIVERS[i - 1].color : '#28f0e0',
    car: createCar(RAPIER, world, start),
    start,
    driver: racing ? createDriver(i ? DRIVERS[i - 1] : { corner: 10, lane: 0 }) : null,
    at: null, total: 0, lapStart: 0, bestLap: 0, finish: 0, laps: -1,
  }));
  const you = racers[0], car = you.car;

  const sim = {
    place, world, car, racers, things: ground.things,
    driftTime: 0, lastDrift: 0, bestDrift: 0,
    bump: 0,         // size of the knock in the latest step, as a change of speed in m/s
    clock: 0,        // race time in seconds, negative during the countdown
    wrongWay: 0,     // seconds spent driving backwards along the track

    step(input) {
      if (racing) sim.clock += STEP;
      const waiting = racing && sim.clock < 0;
      racers.forEach((r, i) => {
        let use = input;
        if (waiting) use = { steer: 0, throttle: 0, brake: 0 };
        else if (i || r.finish) use = r.driver.drive(r, racers.filter((o) => o !== r), STEP, r.finish ? 0.6 : pace(r));
        stepCar(r.car, use, STEP);
      });
      const before = racers.map((r) => r.car.body.linvel());
      world.step();
      let knock = 0;
      racers.forEach((r, i) => {
        const now = r.car.body.linvel(), size = Math.hypot(now.x - before[i].x, now.z - before[i].z);
        knock = Math.max(knock, size);
        if (!i) sim.bump = size;
      });

      const slideNow = Math.abs(car.slip) > 0.17 && Math.hypot(car.vx, car.vz) > 7;
      if (slideNow) sim.driftTime += STEP;
      else if (sim.driftTime > 0) {
        sim.lastDrift = sim.driftTime;
        sim.bestDrift = Math.max(sim.bestDrift, sim.driftTime);
        sim.driftTime = 0;
      }
      if (sim.bump > 3) sim.driftTime = 0; // a crash is not a drift
      // Resting things fall asleep to save work. Wake them after a knock, or a stack could hang in the air.
      if (knock > 0.2) for (const { body: thing } of sim.things) thing.wakeUp();
      if (racing) follow();
    },

    reset() {
      for (const r of racers) {
        placeCar(r.car, r.start);
        Object.assign(r, { total: 0, lapStart: 0, bestLap: 0, finish: 0, laps: -1 });
        r.driver?.reset();
        if (racing) {
          r.at = TRACK.locate(r.start.x, r.start.z);
          r.total = r.at.along - TRACK.length; // behind the line, so the first crossing starts lap 1
        }
      }
      sim.driftTime = sim.wrongWay = 0;
      sim.clock = racing ? -COUNTDOWN : 0;
      ground.reset();
    },

    pose: (r = you) => {
      const p = r.car.body.translation();
      return { x: p.x, z: p.z, heading: readHeading(r.car.body) };
    },
    lap: (r = you) => Math.max(1, Math.min(LAPS, Math.floor(r.total / TRACK.length) + 1)),
    // First to last. Those who have finished keep their place.
    order: () => [...racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.total - a.total),
  };

  // Drivers far ahead of you ease off a little, and those behind push, so the race stays close.
  const pace = (r) => 1 + Math.max(-0.25, Math.min(0.04, (you.total - r.total) / 500));

  function follow() {
    for (const r of racers) {
      const p = r.car.body.translation(), old = r.at;
      r.at = TRACK.locate(p.x, p.z, old.index);
      let moved = r.at.along - old.along;
      if (moved > TRACK.length / 2) moved -= TRACK.length;
      if (moved < -TRACK.length / 2) moved += TRACK.length;
      const lapBefore = Math.floor(r.total / TRACK.length);
      r.total += moved;
      const lap = Math.floor(r.total / TRACK.length);
      r.laps = Math.max(r.laps, lapBefore);
      if (lap > r.laps && !r.finish) { // a new lap, not rolling back and forth over the line
        r.laps = lap;
        if (lap > 0) {
          const time = sim.clock - r.lapStart;
          r.bestLap = r.bestLap ? Math.min(r.bestLap, time) : time;
          if (lap >= LAPS) r.finish = sim.clock;
        }
        r.lapStart = lap > 0 ? sim.clock : 0;
      }
    }
    const t = TRACK.list[you.at.index], back = car.vx * t.tx + car.vz * t.tz < -3;
    sim.wrongWay = back ? sim.wrongWay + STEP : 0;
  }

  sim.reset();
  return sim;
}
