// The whole game without any drawing, so it can also run in tests.
import { createCar, stepCar, placeCar, readHeading } from './car.js';
import { arenaOf, buildArena, isArena, START } from './arena.js';
import { buildTrack, grid, runUp, trace, trackOf } from './track.js';
import { isTrial, mapOf, readLap, recordLap } from './lap.js';
import { createWeapons, armed } from './weapons.js';
import { createPowerups } from './powerups.js';
import { clamp } from './math.js';
import { createFight, fresh, nextSkill, SKILL } from './fight.js';
import { createHunter } from './hunter.js';
import { BALL, START_SKILL, TEAMS, buildBall, createMatch, isPitch, mateSkill, pitchOf } from './football.js';
import { createKicker } from './kicker.js';
import { createDriver, DRIVERS, LEVEL, clampLevel, levelOf, levelFrom, remember, usable, lapsOf } from './driver.js';

export const STEP = 1 / 120;
export const LAPS = 3;
const COUNTDOWN = 3;
const idle = { steer: 0, throttle: 0, brake: 0 };
const STANDING_START = 3; // seconds the first lap loses getting up to speed

// place: 'arena' is free driving on your own. The id of an arena is a fight there, and the id of a map is a race there,
// both against the computer drivers. 'trial-' and a map is ghost mode: you alone there, against your best lap (see lap.js).
// 'pitch' is car football, with the first of them in your team.
// party: when friends play along, { humans: [true, true, false, false], seat, ghost, locals }. The first seats are on the device that runs the game,
// one unless locals says how many share it, each with a phone as the joystick.
// On a friend's device the game is a ghost: it drives and collides like the real one, so steering answers at once, and src/net.js keeps
// it in line. What happens in the real one (hits, goals, laps) is never decided there. racers[0] is you on every device.
export function createSim(RAPIER, place = 'arena', random = Math.random, party = null) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 }); // a little heavy, so things land with a thud
  world.timestep = STEP;
  const fighting = isArena(place), football = isPitch(place), racing = !fighting && !football && place !== 'arena';
  const trial = racing && isTrial(place);
  const track = racing ? trackOf(mapOf(place)) : null, arena = racing ? null : football ? pitchOf() : arenaOf(place);
  const laps = racing ? track.laps ?? lapsOf(track) : null; // how good a lap is
  const ground = racing ? buildTrack(RAPIER, world, track) : buildArena(RAPIER, world, arena);
  const ball = football ? buildBall(RAPIER, world) : null;
  if (ball) ground.things.push({ kind: 'ball', body: ball, r: BALL.r, at: { x: 0, y: BALL.r, z: 0, turn: 0 } });
  // Your own driver only takes over after the finish, to roll the car to a stop.
  const { humans = [true], seat: mine = 0, ghost = false, locals = 1 } = party ?? {}, alone = !racing && !fighting && !football;
  const seats = [{ share: 1, lane: 0, corner: 0.8 }, ...DRIVERS].slice(0, trial ? 1 : alone ? humans.length : 4)
    .map((s, seat) => ({ ...s, seat, human: Boolean(humans[seat]), name: seat === mine && locals < 2 ? 'You' : humans[seat] ? `P${seat + 1}` : s.name }));
  // You start at the back, so there is always someone to catch.
  const starts = trial ? [runUp(track)] : racing ? seats.map((_, i) => grid(track, party ? DRIVERS.length - i : i ? i - 1 : DRIVERS.length))
    : alone ? seats.map((_, i) => ({ ...START, z: START.z + (i % 2 ? 4 : -4) * Math.ceil(i / 2) })) : arena.spawns;
  const bySeat = seats.map(({ name, seat, human, share, lane, corner = share }, i) => ({
    name, seat, human,
    input: idle, last: idle, // what a friend sends, and what the car did in the latest step
    car: createCar(RAPIER, world, starts[i]),
    start: starts[i],
    driver: racing ? createDriver({ track, corner: LEVEL.start * corner, lane, share }) : null,
    at: null, total: 0, lapStart: 0, bestLap: 0, finish: 0, laps: -1, gear: armed(), ...fresh(),
    team: football ? Math.floor((i * TEAMS.length) / seats.length) : -1, goals: 0,
  }));
  const you = bySeat[mine], car = you.car, racers = [you, ...bySeat.filter((r) => r !== you)];

  const height = (at) => (at ? track.height(at) : 0); // of the road, which only rises for a bridge

  // Things that happened since the last time someone looked, for the drawing: shots, hits and sparks.
  const news = [];
  const hear = (kind, what) => { if (!ghost && news.length < 60) news.push({ y: height((what.at ? what : what.racer)?.at), ...what, kind }); };
  const weapons = createWeapons({ track, arena, racers, things: ground.things, harm: fighting ? (...hit) => fight.harm(...hit) : null }, hear);
  const power = createPowerups({ track, arena, racers, things: ground.things, weapons, random, only: trial ? 'nitro' : '' }, hear);
  const putBack = (r, at) => { placeCar(r.car, at); r.car.body.setEnabled(true); r.gear = armed(); r.driver?.reset(); };
  const fight = fighting ? createFight({
    racers,
    spawns: arena.spawns,
    blocked: weapons.blocked,
    place: putBack,
  }, hear) : null;
  const match = football ? createMatch({ racers, ball, place: putBack }, hear) : null;
  if (fighting) for (const [i, r] of bySeat.slice(1).entries()) r.driver = createHunter({ arena, share: DRIVERS[i].share, pickups: power.pickups, things: ground.things, random });
  if (football) for (const r of racers) if (r !== you) r.driver = createKicker({ pitch: arena, ball, side: r.team ? -1 : 1, random });

  let drove = []; // the level of each of your laps in this race
  let writing = null; // the lap you are on, as it is written down
  const sim = {
    news, shots: weapons.shots, pickups: power.pickups, missiles: power.missiles, slicks: power.slicks,
    ghost, bySeat, ball, party,
    players: racers.slice(0, locals), // those you see on this device
    place, track, trial, arena, fight, match, height, world, car, racers, things: ground.things,
    driftTime: 0, bestDrift: 0,
    bump: 0,         // size of the knock in the latest step, as a change of speed in m/s
    clock: 0,        // race time in seconds, negative during the countdown
    level: LEVEL.start, // how good the computer drivers are
    before: LEVEL.start, // and how good they were at the start of this race
    races: [],           // the level you drove at in your last races, newest first
    skill: SKILL,    // how good the drivers are in the arena and in football, from 0 to 1
    skillBefore: SKILL,
    record: null,    // your best lap here, from readLap
    toBeat: 0,       // and its time when this race began
    times: [],       // your laps in this race

    step(input) {
      if ((racing || fighting || football) && !match?.stopped) sim.clock += STEP;
      const waiting = sim.clock < 0 || match?.ready > 0;
      racers.forEach((r, i) => {
        if (r.out) return;
        let use = input;
        if (waiting) use = idle;
        else if (fight?.over || match?.over) use = { steer: 0, throttle: 0, brake: r.car.speed > 2 ? 1 : 0 };
        else if (ghost) use = r.finish ? idle : i ? r.input : input;
        else if (i && r.human && !r.finish) use = r.input;
        else if (i || r.finish) use = !r.driver ? idle : r.driver.drive(r, racers.filter((o) => o !== r), STEP, r.finish ? 0.6 : pace(r));
        const { jam } = r.gear;
        if (jam) use = { ...use, steer: clamp(use.steer * 0.6 + Math.sin(jam * 11) * 0.45, -1, 1) }; // scrambled
        r.last = use;
        stepCar(r.car, use, STEP);
        if (waiting) return;
        if (ghost) use = { ...use, fire: false, use: false };
        weapons.use(r, use, STEP);
        power.use(r, use, STEP);
      });
      const before = racers.map((r) => r.car.body.linvel()), rolled = ball?.linvel();
      world.step();
      const firing = weapons.shots.length;
      const knocks = racers.map((r, i) => { const now = r.car.body.linvel(); return Math.hypot(now.x - before[i].x, now.z - before[i].z); });
      sim.bump = knocks[0];
      racers.forEach((r, i) => { r.bump = knocks[i]; });
      if (ghost) {
        weapons.coast(STEP);
        power.coast(STEP);
        countDrift();
        if (racing) for (const r of racers) r.at = trace(track, r.car, r.at);
        if (racing) checkWay();
        return;
      }

      weapons.move(STEP);
      const flying = power.missiles.length;
      power.move(STEP);

      countDrift();
      // Resting things fall asleep to save work. Wake them after a knock, or a stack could hang in the air.
      if (Math.max(...knocks) > 0.2 || weapons.shots.length < firing || power.missiles.length < flying) for (const { body: thing } of sim.things) thing.wakeUp();
      if (racing) follow();
      if (fight) {
        fight.step(sim.clock, before, knocks, STEP);
        if (fight.over && !you.finish) endFight();
      }
      if (match) {
        match.step(sim.clock, rolled, STEP);
        if (match.over && !you.finish) endMatch();
      }
    },

    setLevel(level) {
      sim.level = clampLevel(level);
      bySeat.slice(1).forEach((r, i) => r.driver?.setCorner(sim.level * DRIVERS[i].share));
    },

    setSkill(skill) {
      sim.skill = clamp(Number(skill) || 0, 0, 1);
      for (const r of bySeat) r.driver?.setSkill?.(football && r.team === 0 ? mateSkill(sim.skill) : sim.skill);
    },

    // Your past races, as they were kept on this device.
    setRaces(races) {
      sim.races = usable(races);
      sim.setLevel(levelFrom(races));
    },

    // Your best lap here, as it was kept on this device.
    setRecord(saved) { sim.record = readLap(track, saved); },

    // Ghost mode: where the ghost is, this many seconds before the latest step. Null while there is none.
    ghostPose: (late = 0) => (chasing() ? sim.record.pose(Math.max(0, sim.clock - you.lapStart - late)) : null),
    // How many seconds you are behind it, or ahead of it when less than 0
    behind: () => (chasing() ? sim.clock - you.lapStart - sim.record.timeAt(you.total - you.laps * track.length) : null),

    reset() {
      writing = null;
      sim.toBeat = sim.record?.time ?? 0;
      sim.times = [];
      sim.before = sim.level;
      sim.skillBefore = sim.skill;
      fight?.reset();
      drove = [];
      for (const r of racers) {
        placeCar(r.car, r.start);
        Object.assign(r, { input: idle, wrongWay: 0, total: 0, lapStart: 0, bestLap: 0, finish: 0, laps: -1, gear: armed() });
        r.driver?.reset();
        if (racing) {
          r.at = trace(track, r.car);
          r.total = r.at.along - track.length; // behind the line, so the first crossing starts lap 1
        }
      }
      weapons.clear();
      power.clear();
      news.length = 0;
      sim.driftTime = 0;
      sim.clock = racing || fighting || football ? -COUNTDOWN : 0;
      ground.reset();
      match?.reset();
    },

    pose: (r = you) => {
      const p = r.car.body.translation();
      const heading = readHeading(r.car.body);
      if (!racing) return { x: p.x, y: 0, z: p.z, heading, climb: 0 };
      const t = track.list[r.at.index], along = Math.sin(heading) * t.tx + Math.cos(heading) * t.tz;
      return { x: p.x, y: height(r.at), z: p.z, heading, climb: Math.atan(track.slope(r.at) * along) };
    },
    lap: (r = you) => clamp(Math.floor(r.total / track.length) + 1, 1, LAPS),
    // First to last. Those who have finished keep their place.
    order: () => ((fight ?? match)?.order() ?? [...racers].sort((a, b) => (a.finish || Infinity) - (b.finish || Infinity) || b.total - a.total)),
  };

  const chasing = () => trial && sim.record && you.laps >= 0 && !you.finish;

  function countDrift() {
    const sideways = Math.abs(car.slip) > 0.17 && Math.hypot(car.vx, car.vz) > 7;
    if (sideways) sim.driftTime += STEP;
    else if (sim.driftTime > 0) {
      sim.bestDrift = Math.max(sim.bestDrift, sim.driftTime);
      sim.driftTime = 0;
    }
    if (sim.bump > 3) sim.driftTime = 0; // a crash is not a drift
  }

  // Drivers well ahead of you ease off a touch, and those behind push, so the race stays close.
  const pace = (r) => {
    const gap = you.total - r.total;
    return 1 + clamp((gap < 0 ? Math.min(0, gap + 25) : gap) / 600, -0.1, 0.04);
  };

  // Your last races set how good the drivers are, and that stays the same during a race.
  // Only your first race has nothing to go on, so there they move towards your level after each lap.
  function adapt(lap, opening) {
    const yours = levelOf(opening ? lap - STANDING_START : lap, laps);
    drove.push(yours);
    if (!sim.races.length) sim.setLevel(sim.level * clamp(1 + 0.6 * (yours / sim.level - 1), 0.85, 1.2));
    if (!you.finish) return;
    // Win, and they always come back quicker. Lose by a whisker, and they hold their level.
    const winner = sim.order()[0];
    const floor = winner === you ? sim.before * 1.06 : you.finish - winner.finish < 1.5 ? sim.before * 0.96 : 0;
    sim.setRaces(remember(sim.races, drove.reduce((a, b) => a + b) / drove.length, floor));
  }

  function endFight() {
    for (const r of racers) r.finish = sim.clock;
    sim.setSkill(nextSkill(sim.skill, you.score, Math.max(...racers.slice(1).map((r) => r.score))));
  }

  // The same step up or down as in the arena, where a goal counts as two knockouts.
  function endMatch() {
    for (const r of racers) r.finish = sim.clock;
    sim.setSkill(nextSkill(sim.skill, match.score[0] * 2, match.score[1] * 2));
  }

  function follow() {
    for (const r of racers) {
      const old = r.at;
      r.at = trace(track, r.car, old);
      let moved = r.at.along - old.along;
      if (moved > track.length / 2) moved -= track.length;
      if (moved < -track.length / 2) moved += track.length;
      const lapBefore = Math.floor(r.total / track.length);
      r.total += moved;
      const lap = Math.floor(r.total / track.length);
      r.laps = Math.max(r.laps, lapBefore);
      if (lap > r.laps && !r.finish) { // a new lap, not rolling back and forth over the line
        r.laps = lap;
        if (lap > 0) {
          const time = sim.clock - r.lapStart;
          r.bestLap = r.bestLap ? Math.min(r.bestLap, time) : time;
          if (lap >= LAPS) r.finish = sim.clock;
          if (r === you && !trial) adapt(time, lap === 1);
          if (r === you) keep(time);
        }
        r.lapStart = lap > 0 || trial ? sim.clock : 0;
        // The first lap of a race starts from a standstill, so it is never the best.
        if (r === you && !party) writing = r.finish || !(lap > 0 || trial) ? null : recordLap(STEP);
      }
    }
    writing?.step(spot());
    checkWay();
  }

  const spot = () => { const { x, z } = car.body.translation(); return { x, z, heading: readHeading(car.body) }; };

  // The end of one of your laps. The best one becomes the ghost.
  function keep(time) {
    sim.times.push(time);
    const saved = writing?.done(spot(), time, you.vehicle), best = saved && (!sim.record || time < sim.record.time) ? readLap(track, saved) : null;
    if (best) sim.record = best;
    if (saved) hear('lap', { racer: you, trial, saved: best && saved });
  }

  function checkWay() {
    for (const r of sim.players) {
      const t = track.list[r.at.index], back = r.car.vx * t.tx + r.car.vz * t.tz < -3;
      r.wrongWay = back ? r.wrongWay + STEP : 0; // seconds spent driving backwards along the track
    }
  }

  sim.setSkill(football ? START_SKILL : SKILL);
  sim.reset();
  return sim;
}
