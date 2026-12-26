// The drift model. Forces come from two tyre axles pushing on one rigid body, so weight,
// slides and bumps all come out of the same physics.
//
// Heading h: forward is (sin h, cos h) on the x/z floor. Steering and slip are positive to the right.

import { clamp, facing } from './math.js';

export const CAR = {
  mass: 1250,
  half: { x: 0.95, y: 0.55, z: 2.1 },
  axle: 1.3,            // centre of mass to each axle, metres
  grip: 1.7,            // tyre grip before it starts to slide
  slideGrip: 0.8,       // share of rear grip left once it slides
  brakeGrip: 0.5,       // share of rear cornering grip left while braking at speed
  peakSlip: 0.14,       // slip angle, in radians, where a tyre grips hardest
  engine: 11000,        // newtons at low speed
  power: 230000,        // watts, which limits the pull at high speed
  brake: 13500,
  reverseSpeed: 9,
  lift: 0.45,           // height of the centre of mass, for weight shifting under braking
  drag: 2.4,
  rolling: 170,
  steerSlow: 0.6,       // steering lock in radians when slow
  steerFast: 0.19,      // and at 30 m/s and above
  counter: 0.6,         // how much the front wheels follow the slide without help from the player
  driftAngle: 0.62,     // how sideways the car sits when you steer fully into a drift
  driftHold: 5,         // how firmly the drift settles at the angle you ask for
  driftCarry: 1.7,      // extra push along the slide, m/s², so drifting doesn't kill your speed
};

const G = 9.81;

export function createCar(RAPIER, world, { x = 0, z = 0, heading = 0 } = {}) {
  const c = CAR;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, c.half.y + 0.25, z)
      .setRotation(facing(heading))
      .enabledTranslations(true, false, true) // the floor is flat, so the car can never flip
      .enabledRotations(false, true, false)
      .setCanSleep(false)
      .setCcdEnabled(true),
  );
  world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(c.half.x - 0.2, c.half.y - 0.2, c.half.z - 0.2, 0.2)
      .setMass(c.mass)
      .setFriction(0.15)
      .setRestitution(0.35),
    body,
  );
  return {
    body,
    steer: 0,        // current wheel angle
    pull: 0,         // smoothed forward acceleration
    side: 0,         // smoothed sideways acceleration
    speed: 0,        // forward speed, m/s
    slip: 0,         // angle between where the car points and where it goes
    sliding: 0,      // 0 to 1, how far the rear tyres have let go
    drift: 0,        // -1 drifting left, 1 drifting right, 0 gripping
    hard: 0,         // seconds of full steering at speed
    wet: 1,          // share of the grip that is left, less on oil
    heading,
    vx: 0,
    vz: 0,
  };
}

export function placeCar(car, { x, z, heading }) {
  const { body } = car;
  body.setTranslation({ x, y: body.translation().y, z }, true);
  body.setRotation(facing(heading), true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  Object.assign(car, { steer: 0, pull: 0, side: 0, speed: 0, slip: 0, sliding: 0, drift: 0, hard: 0, wet: 1, vx: 0, vz: 0, heading });
}

// Correct where a car is without disturbing how it drives.
export function moveCar({ body }, { x, z, heading, vx, vz, spin }) {
  body.setTranslation({ x, y: body.translation().y, z }, true);
  body.setRotation(facing(heading), true);
  body.setLinvel({ x: vx, y: 0, z: vz }, true);
  body.setAngvel({ x: 0, y: spin, z: 0 }, true);
}

export function readHeading(body) {
  const q = body.rotation();
  return 2 * Math.atan2(q.y, q.w);
}

// How hard a tyre pushes back for a given slip angle: rises, peaks, then eases off.
function tyre(slip, peak) {
  const s = Math.abs(slip) / peak;
  const f = s < 1 ? s * (2 - s) : Math.max(0.82, 1 - (s - 1) * 0.05);
  return Math.sign(slip) * f;
}

// How far the front wheels can turn: a lot when slow, a little when fast.
export const steerLock = (speed) => CAR.steerSlow + (CAR.steerFast - CAR.steerSlow) * clamp(speed / 30, 0, 1);

// The steering that turns a car's nose by this much, in radians to the right. Never quite full, which would start a drift.
export const steerFor = (off, speed) => clamp((Math.abs(off) > 1.4 ? Math.sign(off) : Math.atan((4 * CAR.axle * Math.sin(off)) / 11)) / steerLock(speed), -0.88, 0.88);

// input: { steer: -1..1 (right is positive), throttle: 0..1, brake: 0..1 }
export function stepCar(car, input, dt) {
  const c = CAR;
  const { body } = car;
  const h = readHeading(body);
  const fx = Math.sin(h), fz = Math.cos(h);
  const rx = -fz, rz = fx;
  const v = body.linvel();
  const spin = body.angvel().y;
  const along = v.x * fx + v.z * fz;
  const across = v.x * rx + v.z * rz;
  const speed = Math.hypot(v.x, v.z);

  // Slip only means something once the car is moving forward.
  const moving = clamp((along - 2) / 6, 0, 1);
  const slip = Math.atan2(across, Math.max(1, Math.abs(along))) * moving;

  // Steering: less lock at speed, plus front wheels that follow a slide.
  const lock = steerLock(speed);
  const into = Math.sign(input.steer) === Math.sign(slip) ? clamp(Math.abs(slip) * 0.8, 0, 0.35) : 0;
  const want = clamp(input.steer * (lock + into) + slip * c.counter, -0.75, 0.75);
  car.steer += clamp(want - car.steer, -5 * dt, 5 * dt);

  // Weight moves forward under braking and back under power.
  const shift = clamp((car.pull * c.mass * c.lift) / (2 * c.axle), -3500, 2500);
  const loadF = (c.mass * G) / 2 - shift;
  const loadR = (c.mass * G) / 2 + shift;

  // Engine and brakes. Holding the brake at a standstill backs the car up.
  let drive = 0, brake = 0;
  if (input.brake > 0) {
    if (along > 1) brake = -c.brake * input.brake;
    else if (along > -c.reverseSpeed) drive = -c.engine * 0.55 * input.brake;
  } else if (input.throttle > 0) {
    drive = Math.min(c.engine, c.power / Math.max(4, Math.abs(along))) * input.throttle;
  }

  const braking = input.brake > 0 && along > 7;
  const rearSlip = Math.atan2(across + spin * c.axle, Math.max(3, Math.abs(along)));

  // A drift starts by braking into a turn, or by holding full steering at speed. It lasts
  // while you steer into it, and ends when you straighten up, steer out or slow down.
  car.hard = Math.abs(input.steer) > 0.9 && along > 17 ? car.hard + dt : 0;
  if (!car.drift) {
    if ((braking && Math.abs(input.steer) > 0.25 && along > 11) || car.hard > 0.45) car.drift = Math.sign(input.steer);
  } else {
    const lean = input.steer * car.drift;
    if (speed < 6 || (lean < 0.15 && Math.abs(slip) < 0.1)) car.drift = 0;
  }
  const letGo = car.drift ? 1 : clamp((Math.abs(rearSlip) - 0.2) / 0.2, 0, 1);
  car.sliding += (letGo * moving - car.sliding) * Math.min(1, dt * (letGo > car.sliding ? 14 : 5));

  // Front axle: velocity there, seen from the turned wheel.
  const sin = Math.sin(car.steer), cos = Math.cos(car.steer);
  const frontAcross = across - spin * c.axle;
  const fAlong = along * cos + frontAcross * sin;
  const fAcross = frontAcross * cos - along * sin;
  const reach = 1 / (1 / c.mass + (c.axle * c.axle) / (c.mass * 1.77)); // mass felt at an axle
  const hold = (side) => (Math.abs(side) * reach * 0.6) / dt; // never push past a standstill
  let front = -tyre(Math.atan2(fAcross, Math.max(2, Math.abs(fAlong))), c.peakSlip) * loadF * c.grip * car.wet;
  front = clamp(front, -hold(fAcross), hold(fAcross));

  // Rear axle: grip fades as it slides, more so under braking.
  const rearAcross = across + spin * c.axle;
  let rearGrip = c.grip * car.wet * (1 - car.sliding * (1 - c.slideGrip));
  if (braking && car.drift) rearGrip *= c.brakeGrip;
  let rear = -tyre(rearSlip, c.peakSlip) * loadR * rearGrip;
  rear = clamp(rear, -hold(rearAcross), hold(rearAcross));

  const resist = -(c.drag * along * Math.abs(along) + Math.sign(along) * c.rolling * Math.min(1, Math.abs(along)));
  const push = drive + brake + resist;

  const ahead = push - front * sin;
  const sideways = front * cos + rear;
  body.applyImpulse({ x: (fx * ahead + rx * sideways) * dt, y: 0, z: (fz * ahead + rz * sideways) * dt }, true);

  if (car.drift && drive > 0 && speed < 24) {
    const carry = (c.driftCarry * c.mass * dt) / Math.max(1, speed);
    body.applyImpulse({ x: v.x * carry, y: 0, z: v.z * carry }, true);
  }

  // A sideways push at the front turns the car right, which is a negative spin.
  let turn = (-front * cos + rear) * c.axle;
  turn -= spin * c.mass * 0.9;
  if (car.drift && along > 0) {
    // Settle at the angle the player asks for, so holding a slide is a choice and not luck.
    const angle = -car.drift * c.driftAngle * clamp(input.steer * car.drift, 0, 1);
    const path = -sideways / (c.mass * Math.max(6, speed));
    const spinWanted = clamp(path + (angle - slip) * c.driftHold, -2.6, 2.6);
    turn = turn * 0.25 + (spinWanted - spin) * 9 * c.mass * 1.77;
  }
  body.applyTorqueImpulse({ x: 0, y: turn * dt, z: 0 }, true);

  const ease = Math.min(1, dt * 9);
  car.pull += ((drive + brake) / c.mass - car.pull) * ease;
  car.side += (sideways / c.mass - car.side) * ease;
  car.speed = along;
  car.slip = slip;
  car.heading = h;
  car.vx = v.x;
  car.vz = v.z;
}
