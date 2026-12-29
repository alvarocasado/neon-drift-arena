// Car football: two against two in the stadium. The most goals when time runs out wins, and when it is equal the next goal does.
// Team 0 is yours. It defends the goal at -x and attacks the one at +x.
import { build } from './arena.js';
import { inwards } from './arenas.js';
import { clamp } from './math.js';

export const MATCH = {
  lasts: 180,    // seconds of play
  cheer: 5.7,    // seconds after a goal before everyone goes back, enough for the replay (see replay.js)
  ready: 1.6,    // seconds standing still before the next kick-off
};
export const GOAL = { half: 12, high: 5.5, deep: 7 }; // metres
export const BALL = { r: 1.9, mass: 85, bounce: 0.75, top: 46, up: 8, wall: 24 }; // top speed and the most of it upwards in m/s, and how high the walls stop it
export const START_SKILL = 0.2; // how good the drivers are in your first match
export const mateSkill = (skill) => 0.8 * (1 - skill); // the better the rivals, the more is up to you
export const TEAMS = [{ color: '#28f0e0' }, { color: '#ff3d7f' }];

const WIDE = 78, LONG = 46, CUT = 14, POST = GOAL.half + 1;
// The corners of the pitch, with the goal posts among them.
const outline = [[WIDE - CUT, LONG], [WIDE, LONG - CUT], [WIDE, POST], [WIDE, -POST], [WIDE, CUT - LONG], [WIDE - CUT, -LONG], [CUT - WIDE, -LONG], [-WIDE, CUT - LONG], [-WIDE, -POST], [-WIDE, POST], [-WIDE, LONG - CUT], [CUT - WIDE, LONG]];

function buildPitch() {
  const pitch = build({
    id: 'pitch', name: 'Football', look: 'stadium', color: '#3dffa2', outline, round: [], boxes: [], things: [], pickups: [],
    stands: { wide: 90, long: 58 }, // the stands stay clear of the corners and the goals
    spawns: [[-34, -9], [-56, 12], [34, 9], [56, -12]].map(inwards),
  });
  const mouth = ({ x, z }) => Math.abs(x) > WIDE - 1 && Math.abs(z) < 1;
  const { solid } = pitch;
  return {
    ...pitch,
    goals: true,
    walls: [
      ...pitch.walls.filter((w) => !mouth(w)),
      // the sides and the back of each goal
      ...[-1, 1].flatMap((side) => [
        ...[-1, 1].map((end) => ({ x: side * (WIDE + GOAL.deep / 2 + 1), z: end * (GOAL.half + 0.5), hx: GOAL.deep / 2 + 1, hz: 0.5, turn: 0 })),
        { x: side * (WIDE + GOAL.deep + 0.5), z: 0, hx: 0.5, hz: GOAL.half + 1, turn: 0 },
      ]),
    ],
    solid: (x, z, room = 0) => (Math.abs(z) < GOAL.half - room ? Math.abs(x) > WIDE + GOAL.deep - room : solid(x, z, room)),
  };
}
let pitch;
export const pitchOf = () => (pitch ??= buildPitch());

export const isPitch = (place) => place === 'pitch';

// The bar over each goal keeps high balls out. Cars stay on the ground, so they never meet it.
export function buildBall(RAPIER, world) {
  for (const side of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(GOAL.deep / 2 + 0.5, (BALL.wall - GOAL.high) / 2, GOAL.half + 1)
      .setTranslation(side * (WIDE + GOAL.deep / 2 + 0.5), (BALL.wall + GOAL.high) / 2, 0).setFriction(0.1).setRestitution(0.4));
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, BALL.r, 0).setLinearDamping(0.14).setAngularDamping(0.25).setCanSleep(false).setCcdEnabled(true));
  world.createCollider(RAPIER.ColliderDesc.ball(BALL.r).setMass(BALL.mass).setFriction(0.5).setRestitution(BALL.bounce), body);
  return body;
}

// place: puts a car somewhere, ready to drive.
export function createMatch({ racers, ball, place }, hear) {
  let last = [null, null]; // who of each team touched the ball last
  const centre = () => {
    ball.setEnabled(true);
    ball.setTranslation({ x: 0, y: BALL.r, z: 0 }, true);
    ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
  };
  const kickOff = () => {
    centre();
    for (const r of racers) place(r, r.start);
    last = [null, null];
  };

  const match = {
    ball,
    score: [0, 0],
    over: false,
    extra: false,  // time ran out while it was equal
    cheer: 0,      // seconds left of the party after a goal
    ready: 0,      // seconds until the cars may go again
    last: 0,       // the team that scored last
    scorer: null,  // who did, and whether it went into their own goal
    own: false,
    get stopped() { return match.cheer > 0 || match.ready > 0; },
    left: (clock) => clamp(MATCH.lasts - clock, 0, MATCH.lasts),

    reset() {
      Object.assign(match, { score: [0, 0], over: false, extra: false, cheer: 0, ready: 0, scorer: null, own: false });
      for (const r of racers) r.goals = 0;
      kickOff();
    },

    // before: how the ball moved ahead of the physics step
    step(clock, before, dt) {
      const p = ball.translation(), v = ball.linvel(), kick = Math.hypot(v.x - before.x, v.z - before.z), keep = Math.min(1, BALL.top / (Math.hypot(v.x, v.z) || 1));
      // Squeezed between two cars it would shoot into the sky.
      if (keep < 1 || v.y > BALL.up) ball.setLinvel({ x: v.x * keep, y: Math.min(v.y, BALL.up), z: v.z * keep }, true);
      for (const r of racers) {
        const q = r.car.body.translation();
        if (kick > 1 && Math.hypot(q.x - p.x, q.z - p.z) < 4.6) last[r.team] = r;
      }
      if (kick > 5) hear('kick', { x: p.x, y: p.y, z: p.z, size: kick });
      if (match.over) return;
      if (match.cheer > 0) {
        if ((match.cheer -= dt) > 0) return;
        if (match.extra || (clock >= MATCH.lasts && match.score[0] !== match.score[1])) { match.over = true; return; }
        match.ready = MATCH.ready;
        kickOff();
        hear('kickoff', { x: 0, z: 0 });
        return;
      }
      match.ready = Math.max(0, match.ready - dt);
      if (Math.abs(p.x) > WIDE + BALL.r * 0.6 && Math.abs(p.z) < GOAL.half) {
        const team = p.x > 0 ? 0 : 1;
        match.score[team]++;
        match.last = team;
        match.own = !last[team];
        match.scorer = last[team] ?? last[1 - team];
        if (!match.own) match.scorer.goals++;
        match.cheer = MATCH.cheer;
        ball.setEnabled(false); // it goes up in light
        hear('goal', { x: p.x, y: p.y, z: p.z, team });
      } else if (clock >= MATCH.lasts) {
        if (match.score[0] !== match.score[1]) match.over = true; else match.extra = true;
      }
    },

    // Nobody wants to wait for the rest of it.
    goOn() { if (match.cheer > 0) match.cheer = 1e-6; },

    // The winning team first, and in it who scored most
    order: () => [...racers].sort((a, b) => match.score[b.team] - match.score[a.team] || a.team - b.team || b.goals - a.goals),
  };
  return match;
}
