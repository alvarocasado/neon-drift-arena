// Turns an arena from arenas.js into walls, pillars and blocks, and answers what is where in it.
import { ARENAS } from './arenas.js';
import { facing } from './math.js';

// Sizes are half extents, except barrels, which use x as the radius.
export const KINDS = {
  crate: { size: [0.6, 0.6, 0.6], mass: 30, color: '#ffb43d' },
  barrel: { size: [0.55, 0.8, 0.55], mass: 30, color: '#ff3d7f', round: true },
  heavy: { size: [1.5, 1.2, 1.5], mass: 420, color: '#8f7bff' },
};

export const START = { x: 0, z: 0, heading: Math.PI / 2 }; // in free drive
const THICK = 1, CELL = 5;

export function build(arena) {
  const { outline, round, boxes } = arena;
  const wide = Math.max(...outline.map(([x]) => x)), long = Math.max(...outline.map(([, z]) => z));
  const turnsRight = outline.reduce((s, [x, z], i) => { const [a, b] = outline[(i + 1) % outline.length]; return s + x * b - a * z; }, 0) < 0;
  const sides = outline.map(([x, z], i) => {
    const [a, b] = outline[(i + 1) % outline.length], far = Math.hypot(a - x, b - z), way = turnsRight ? 1 : -1;
    const nx = (-(b - z) / far) * way, nz = ((a - x) / far) * way; // points out
    return { nx, nz, edge: x * nx + z * nz, x: (x + a) / 2, z: (z + b) / 2, half: far / 2, turn: Math.atan2(-(b - z), a - x) };
  });

  // Whether a shot or a missile here would be in a wall, a pillar or a block. room: metres to stay away from them.
  const solid = (x, z, room = 0) => sides.some((s) => x * s.nx + z * s.nz > s.edge - room)
    || round.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + room)
    || boxes.some(([px, pz, hx, hz]) => Math.abs(x - px) < hx + room && Math.abs(z - pz) < hz + room);

  // Whether nothing stands between two places
  const sees = (a, b, room = 0) => {
    const far = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(far / 2);
    for (let i = 1; i < steps; i++) if (solid(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps, room)) return false;
    return true;
  };

  // The way there: the goal itself when it is in sight, or else the furthest point of the shortest way that is.
  const across = Math.ceil(wide / CELL) * 2 + 1, down = Math.ceil(long / CELL) * 2 + 1;
  const spot = (i) => ({ x: ((i % across) - (across - 1) / 2) * CELL, z: (Math.floor(i / across) - (down - 1) / 2) * CELL });
  let open; // the cells a car fits in, worked out the first time
  const cell = ({ x, z }) => {
    const col = Math.round(x / CELL) + (across - 1) / 2, row = Math.round(z / CELL) + (down - 1) / 2;
    let best = -1, near = Infinity;
    for (let r = row - 2; r <= row + 2; r++) for (let c = col - 2; c <= col + 2; c++) {
      if (r < 0 || c < 0 || r >= down || c >= across || !open[r * across + c]) continue;
      const p = spot(r * across + c), d = Math.hypot(p.x - x, p.z - z);
      if (d < near) { near = d; best = r * across + c; }
    }
    return best;
  };
  function route(from, to) {
    if (sees(from, to, 1.5)) return to;
    open ??= Array.from({ length: across * down }, (_, i) => { const { x, z } = spot(i); return !solid(x, z, 3); });
    const start = cell(from), end = cell(to);
    if (start < 0 || end < 0) return to;
    const next = new Int16Array(across * down).fill(-1), queue = [end];
    next[end] = end;
    for (let k = 0; k < queue.length && next[start] < 0; k++) {
      const i = queue[k], col = i % across;
      for (const j of [i - across, i + across, col ? i - 1 : -1, col < across - 1 ? i + 1 : -1]) {
        if (j >= 0 && j < open.length && open[j] && next[j] < 0) { next[j] = i; queue.push(j); }
      }
    }
    if (next[start] < 0) return to;
    let at = start, seen = spot(start);
    while (at !== end) {
      at = next[at];
      const p = spot(at);
      if (!sees(from, p, 1.5)) break;
      seen = p;
    }
    return seen;
  }

  return {
    ...arena, wide, long, solid, sees, route,
    spawns: arena.spawns.map(([x, z, degrees]) => ({ x, z, heading: (degrees * Math.PI) / 180 })),
    walls: sides.map((s) => ({ x: s.x + s.nx * THICK, z: s.z + s.nz * THICK, hx: s.half + THICK, hz: THICK, turn: s.turn, h: 1.6 })),
  };
}

const built = {};
export const isArena = (place) => ARENAS.some((a) => a.id === place);
// The arena with this id, or the first one, which free drive uses.
export const arenaOf = (place) => { const arena = ARENAS.find((a) => a.id === place) ?? ARENAS[0]; return (built[arena.id] ??= build(arena)); };

// Things only bump into each other when they share a deck: 1 is on a bridge, 2 is under it, 3 is both.
export const decks = (deck) => (deck << 16) | deck;

// Taller than they look, so nothing gets knocked over them.
export function pushWall(RAPIER, world, w) {
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(w.hx, 12, w.hz).setTranslation(w.x, 12, w.z).setRotation(facing(w.turn)).setFriction(0.1).setRestitution(0.4).setCollisionGroups(decks(w.deck ?? 3)),
  );
}

export function buildArena(RAPIER, world, { walls, round, boxes, things }) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(160, 1, 160).setTranslation(0, -1, 0).setFriction(0.7));
  for (const w of walls) pushWall(RAPIER, world, w);
  for (const [x, z, hx, hz] of boxes) pushWall(RAPIER, world, { x, z, hx, hz, turn: 0 });
  for (const [x, z, r] of round) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(12, r).setTranslation(x, 12, z).setFriction(0.1).setRestitution(0.4));
  }
  return addThings(RAPIER, world, things.map(([kind, x, y, z, turn = 0]) => ({ kind, x, y, z, turn })));
}

export function addThings(RAPIER, world, list) {
  const things = list.map((at) => {
    const kind = KINDS[at.kind];
    const [x, y, z] = kind.size;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.25).setAngularDamping(0.5));
    const shape = kind.round ? RAPIER.ColliderDesc.cylinder(y, x) : RAPIER.ColliderDesc.cuboid(x, y, z);
    world.createCollider(shape.setMass(kind.mass).setFriction(0.5).setRestitution(0.3), body);
    return { kind: at.kind, body, at };
  });
  const reset = () => {
    for (const { body, at } of things) {
      body.setTranslation(at, true);
      body.setRotation(facing(at.turn), true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  };
  reset();
  return { things, reset };
}
