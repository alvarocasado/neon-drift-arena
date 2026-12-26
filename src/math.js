// Small sums that several files need.
export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// The shortest way to turn from one heading to another, in radians.
export const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// Standing upright with this heading, in the form the physics wants.
export const facing = (heading) => ({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) });
