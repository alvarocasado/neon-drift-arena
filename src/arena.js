// The arena: floor, walls, pillars to drift around and loose things to ram.
import { facing } from './math.js';

export const ARENA = { x: 95, z: 62, corner: 26 }; // half sizes, and how much each corner is cut

export const PILLARS = [
  { x: -46, z: 0, r: 7 },
  { x: 46, z: 0, r: 7 },
  { x: 0, z: 26, r: 3.5 },
  { x: 0, z: -26, r: 3.5 },
];

// Sizes are half extents, except barrels, which use x as the radius.
export const KINDS = {
  crate: { size: [0.6, 0.6, 0.6], mass: 30, color: '#ffb43d' },
  barrel: { size: [0.55, 0.8, 0.55], mass: 30, color: '#ff3d7f', round: true },
  heavy: { size: [1.5, 1.2, 1.5], mass: 420, color: '#8f7bff' },
};

export const START = { x: 0, z: 0, heading: Math.PI / 2 };

// Whether a shot or a missile here would be in a wall or a pillar.
export function solid(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  return ax > ARENA.x || az > ARENA.z || ax + az > ARENA.x + ARENA.z - ARENA.corner || PILLARS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
}

// The corners of the arena, in order around it
export const outline = () => {
  const { x, z, corner } = ARENA;
  return [[x - corner, z], [x, z - corner], [x, corner - z], [x - corner, -z], [corner - x, -z], [-x, corner - z], [-x, z - corner], [corner - x, z]];
};

export function walls() {
  const { x, z, corner } = ARENA;
  const t = 1, h = 1.6;
  const cut = (corner * Math.SQRT2) / 2;
  const list = [
    { x: 0, z: z + t, hx: x - corner + t, hz: t, turn: 0 },
    { x: 0, z: -z - t, hx: x - corner + t, hz: t, turn: 0 },
    { x: x + t, z: 0, hx: z - corner + t, hz: t, turn: Math.PI / 2 },
    { x: -x - t, z: 0, hx: z - corner + t, hz: t, turn: Math.PI / 2 },
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const out = t * Math.SQRT1_2;
    list.push({
      x: sx * (x - corner / 2 + out), z: sz * (z - corner / 2 + out),
      hx: cut + t, hz: t, turn: (sx * sz * Math.PI) / 4,
    });
  }
  return list.map((w) => ({ ...w, h }));
}

function layout() {
  const list = [];
  const add = (kind, x, y, z, turn = 0) => list.push({ kind, x, y, z, turn });
  // Two pyramids of crates to drive through
  for (const [px, pz] of [[70, 34], [-70, -34]]) {
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 5 - row; i++) add('crate', px, 0.6 + row * 1.2, pz + (i - (4 - row) / 2) * 1.24);
    }
  }
  // Barrel clusters
  for (const [px, pz] of [[70, -34], [-70, 34]]) {
    for (let a = 0; a < 7; a++) {
      const r = a ? 1.9 : 0, t = (a / 6) * Math.PI * 2;
      add('barrel', px + Math.cos(t) * r, 0.8, pz + Math.sin(t) * r);
    }
  }
  // A gate of barrels down the middle, which rewards a tidy slide
  for (const px of [-22, 22]) for (const pz of [-9, -5.5, 5.5, 9]) add('barrel', px, 0.8, pz);
  // Heavy blocks that shove back
  for (const [px, pz] of [[24, 44], [-24, 44], [24, -44], [-24, -44]]) add('heavy', px, 1.2, pz, 0.4);
  return list;
}

// Things only bump into each other when they share a deck: 1 is on a bridge, 2 is under it, 3 is both.
export const decks = (deck) => (deck << 16) | deck;

// Taller than they look, so nothing gets knocked over them.
export function pushWall(RAPIER, world, w) {
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(w.hx, 12, w.hz).setTranslation(w.x, 12, w.z).setRotation(facing(w.turn)).setFriction(0.1).setRestitution(0.4).setCollisionGroups(decks(w.deck ?? 3)),
  );
}

export function buildArena(RAPIER, world) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(160, 1, 160).setTranslation(0, -1, 0).setFriction(0.7));
  for (const w of walls()) pushWall(RAPIER, world, w);
  for (const p of PILLARS) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(12, p.r).setTranslation(p.x, 12, p.z).setFriction(0.1).setRestitution(0.4));
  }
  return addThings(RAPIER, world, layout());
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
