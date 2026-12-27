import type { TaseRun } from './tase';
import type { RagdollStyle } from '@ci/shared';
import { apply, BODY_SCALE, RIG, type Skeleton } from '../skeleton';

/** Particle indices. */
export const P = {
  head: 0,
  neck: 1,
  pelvis: 2,
  shoulderL: 3,
  elbowL: 4,
  handL: 5,
  shoulderR: 6,
  elbowR: 7,
  handR: 8,
  hipL: 9,
  kneeL: 10,
  footL: 11,
  hipR: 12,
  kneeR: 13,
  footR: 14,
} as const;
export const PARTICLE_COUNT = 15;
/**
 * As thick as the body that is drawn round each joint. They used to be thinner than that, and every body that
 * lay down was sunk into the floor: the chest 8 cm, the head 10, the toes 12 (Eric, Dec 24).
 */
export const PARTICLE_RADIUS: readonly number[] = [
  0.27, 0.165, 0.17, 0.1, 0.09, 0.08, 0.1, 0.09, 0.08, 0.13, 0.115, 0.05, 0.13, 0.115, 0.05,
].map((r) => r * BODY_SCALE);
/** A foot lying on its side or its toes needs this much more room under it than a sole that stands. */
export const FOOT_LYING = 0.06 * BODY_SCALE;
/**
 * Flesh between the joints: a spot on the line through two of them (`a * wa + b * wb`) and how thick it is.
 * With only the joints solid, a table edge went in between a hip and a neck, and the fingers (past the wrist)
 * into the counter (Eric, Dec 24: nothing goes through bodies).
 */
export type Flesh = { a: number; b: number; wa: number; wb: number; r: number };
/** From the elbow to the middle of the fingers, in forearms, and how thick a hand is (m, half). */
export const FINGERS = 2.2;
export const PALM = 0.06 * BODY_SCALE;
const between = (a: number, b: number, wb: number, r: number): Flesh => ({
  a,
  b,
  wa: 1 - wb,
  wb,
  r: r * BODY_SCALE,
});
export const FLESH: readonly Flesh[] = [
  between(P.head, P.neck, 0.5, 0.18),
  between(P.neck, P.pelvis, 0.33, 0.165),
  between(P.neck, P.pelvis, 0.67, 0.165),
  between(P.hipL, P.kneeL, 0.5, 0.12),
  between(P.hipR, P.kneeR, 0.5, 0.12),
  between(P.kneeL, P.footL, 0.5, 0.08),
  between(P.kneeR, P.footR, 0.5, 0.08),
  between(P.shoulderL, P.elbowL, 0.5, 0.08),
  between(P.shoulderR, P.elbowR, 0.5, 0.08),
  { a: P.elbowL, b: P.handL, wa: 1 - FINGERS, wb: FINGERS, r: PALM },
  { a: P.elbowR, b: P.handR, wa: 1 - FINGERS, wb: FINGERS, r: PALM },
];
export const TICK = 1 / 30;
export const SUBSTEPS = 4;
export const ITERATIONS = 10;

/** `tuck` is a soft limit: it eases the body toward a believable rest pose and never snaps. */
export type ConstraintKind = 'bone' | 'brace' | 'limit' | 'tuck';
/** Limits keep the distance within [min, max] × the reference length (chain length or rest distance). */
export type Constraint = {
  a: number;
  b: number;
  kind: ConstraintKind;
  min: number;
  max: number;
  /** The joints between `a` and `b`: the reference length is measured along them (-1 is ignored). */
  chain?: readonly number[];
  /** Style looseness widens this limit (false for the neck: a head can't sink into the chest). */
  loosen?: boolean;
  /** The minimum while muscles drive the body (getting up needs a deeper bend than a limp body shows). */
  driveMin?: number;
};

export const BONES: readonly [number, number][] = [
  [P.head, P.neck],
  [P.neck, P.pelvis],
  [P.neck, P.shoulderL],
  [P.neck, P.shoulderR],
  [P.shoulderL, P.elbowL],
  [P.elbowL, P.handL],
  [P.shoulderR, P.elbowR],
  [P.elbowR, P.handR],
  [P.pelvis, P.hipL],
  [P.pelvis, P.hipR],
  [P.hipL, P.kneeL],
  [P.kneeL, P.footL],
  [P.hipR, P.kneeR],
  [P.kneeR, P.footR],
];
/** Cross-braces that make the torso a rigid box. */
const BRACES: readonly [number, number][] = [
  [P.shoulderL, P.hipR],
  [P.shoulderR, P.hipL],
  [P.shoulderL, P.hipL],
  [P.shoulderR, P.hipR],
  [P.shoulderL, P.shoulderR],
  [P.hipL, P.hipR],
  [P.shoulderL, P.pelvis],
  [P.shoulderR, P.pelvis],
];
/** Joint limits so elbows, knees and the neck can't fold to absurd angles. */
const LIMITS: readonly Constraint[] = [
  { a: P.handL, b: P.shoulderL, kind: 'limit', min: 0.35, max: 1, chain: [P.elbowL, -1] },
  { a: P.handR, b: P.shoulderR, kind: 'limit', min: 0.35, max: 1, chain: [P.elbowR, -1] },
  // A knee bends to about a right angle and no further: legs used to fold flat under the body
  // ("the legs fold so weirdly", Eric, Dec 8).
  {
    a: P.footL,
    b: P.hipL,
    kind: 'limit',
    min: 0.72,
    max: 1,
    chain: [P.kneeL, -1],
    loosen: false,
    driveMin: 0.45,
  },
  {
    a: P.footR,
    b: P.hipR,
    kind: 'limit',
    min: 0.72,
    max: 1,
    chain: [P.kneeR, -1],
    loosen: false,
    driveMin: 0.45,
  },
  { a: P.head, b: P.pelvis, kind: 'limit', min: 0.94, max: 1.05, loosen: false },
  // The head stays above the shoulder line: a neck can loll about 40 degrees any way but never
  // fold flat, which used to push the head through the chest ("inside out", playtest Dec 7).
  { a: P.head, b: P.shoulderL, kind: 'limit', min: 0.8, max: 1.22, loosen: false },
  { a: P.head, b: P.shoulderR, kind: 'limit', min: 0.8, max: 1.22, loosen: false },
  { a: P.kneeL, b: P.hipR, kind: 'limit', min: 0.7, max: 1.18, loosen: false, driveMin: 0.45 },
  { a: P.kneeR, b: P.hipL, kind: 'limit', min: 0.7, max: 1.18, loosen: false, driveMin: 0.45 },
  // A thigh lifts to about a right angle with the spine and no further, so a leg cannot fold back
  // up over the belly and lie beside the chest ("the legs just shouldn't fold over like that").
  {
    a: P.kneeL,
    b: P.neck,
    kind: 'limit',
    min: 0.64,
    max: 1.1,
    chain: [P.hipL, P.pelvis],
    loosen: false,
    driveMin: 0.4,
  },
  {
    a: P.kneeR,
    b: P.neck,
    kind: 'limit',
    min: 0.64,
    max: 1.1,
    chain: [P.hipR, P.pelvis],
    loosen: false,
    driveMin: 0.4,
  },
  // Rest poses: arms come to lie within about 55 degrees of the body and the legs do not splay
  // wide, so a body does not end up flat on its back like a star.
  { a: P.handL, b: P.pelvis, kind: 'tuck', min: 0, max: 0.62, chain: [P.elbowL, P.shoulderL, P.neck] },
  { a: P.handR, b: P.pelvis, kind: 'tuck', min: 0, max: 0.62, chain: [P.elbowR, P.shoulderR, P.neck] },
  {
    a: P.footL,
    b: P.footR,
    kind: 'tuck',
    min: 0,
    max: 0.45,
    chain: [P.kneeL, P.hipL, P.pelvis, P.hipR, P.kneeR],
  },
];
/** How much of a tuck's error is taken up each solver pass. */
export const TUCK_PULL = 0.05;
export const CONSTRAINTS: readonly Constraint[] = [
  ...BONES.map(([a, b]): Constraint => ({ a, b, kind: 'bone', min: 1, max: 1 })),
  ...BRACES.map(([a, b]): Constraint => ({ a, b, kind: 'brace', min: 1, max: 1 })),
  ...LIMITS,
];
/** Particles joined by a bone to each particle (impulses spread half to these). */
export const NEIGHBOURS: readonly number[][] = Array.from({ length: PARTICLE_COUNT }, (_, i) =>
  BONES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])),
);

export type Ragdoll = {
  pos: Float64Array;
  prev: Float64Array;
  /** Distance of every constraint at creation (index-aligned with CONSTRAINTS). */
  rest: Float64Array;
  /** Reference length for limits: chain length for limbs, else the rest distance. */
  ref: Float64Array;
  style: RagdollStyle;
  stiffUntil: number;
  sleeping: boolean;
  calmTime: number;
  handsBehind: boolean;
  /**
   * Muscles: while set, every particle is pulled toward `target` (particle positions of a pose),
   * `strength` 0-1. A tased suspect fighting to get up uses it to push himself onto hands and knees.
   */
  drive: { target: Float64Array; strength: number } | null;
  /** 1 for the joints of a wounded arm or leg: they hang fully loose and no muscle moves them. */
  limp: Uint8Array;
  /** A taser cycle running through them. */
  tased?: TaseRun;
  /** World time they started to fall, awake: they fight it (see `brace.ts`). */
  brace?: number;
  settledOnce: boolean;
  /** Came to rest against others: how many limp bodies were close by then (see `limpCars.ts`). */
  piled?: number;
  /** Seconds they have been rolling about on somebody, or in cuffs. */
  pileTime?: number;
  /** Seconds the hands have been on their way behind the back, or there. */
  behindFor?: number;
  /** Stood on the road once, right after going limp (see `standOn` in the solver). */
  stood?: boolean;
  /** Ticks since it was last up on a car, and how hard it has hit one this tick (m/s): see `carSolid.ts`. */
  onCar?: number;
  /** Seconds they have lain on a car that has stopped. */
  draped?: number;
  thump?: number;
  /** Positions at the end of the previous tick (sleep detection). */
  lastTick: Float64Array;
};

/** Particle positions for a skeleton. Head and feet sit on their bone axes (see ragdollSkeleton). */
export function particlesFromSkeleton(s: Skeleton): Float64Array {
  const out = new Float64Array(PARTICLE_COUNT * 3);
  const set = (i: number, v: { x: number; y: number; z: number }) => {
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  };
  const off = (j: { p: { x: number; y: number; z: number }; R: Parameters<typeof apply>[0] }, y: number) => {
    const o = apply(j.R, { x: 0, y: y * BODY_SCALE, z: 0 });
    return { x: j.p.x + o.x, y: j.p.y + o.y, z: j.p.z + o.z };
  };
  set(P.head, off(s.neck, RIG.headY));
  set(P.neck, s.neck.p);
  set(P.pelvis, s.hips.p);
  set(P.shoulderL, s.shoulderL.p);
  set(P.elbowL, s.elbowL.p);
  set(P.handL, s.handL.p);
  set(P.shoulderR, s.shoulderR.p);
  set(P.elbowR, s.elbowR.p);
  set(P.handR, s.handR.p);
  set(P.hipL, s.hipL.p);
  set(P.kneeL, s.kneeL.p);
  set(P.footL, off(s.kneeL, -RIG.shin));
  set(P.hipR, s.hipR.p);
  set(P.kneeR, s.kneeR.p);
  set(P.footR, off(s.kneeR, -RIG.shin));
  return out;
}

export function particleDistance(pos: ArrayLike<number>, a: number, b: number): number {
  return Math.hypot(
    pos[a * 3]! - pos[b * 3]!,
    pos[a * 3 + 1]! - pos[b * 3 + 1]!,
    pos[a * 3 + 2]! - pos[b * 3 + 2]!,
  );
}

/**
 * Builds a ragdoll from the animated body at this tick (`now`) and the previous tick (`prev`),
 * so the body carries on moving instead of freezing when it goes limp.
 */
export function createRagdoll(now: Skeleton, prev: Skeleton, style: RagdollStyle): Ragdoll {
  const pos = particlesFromSkeleton(now);
  const before = particlesFromSkeleton(prev);
  const h = TICK / SUBSTEPS;
  const p = new Float64Array(pos.length);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    let vx = (pos[i * 3]! - before[i * 3]!) / TICK;
    let vy = (pos[i * 3 + 1]! - before[i * 3 + 1]!) / TICK;
    let vz = (pos[i * 3 + 2]! - before[i * 3 + 2]!) / TICK;
    const sp = Math.hypot(vx, vy, vz);
    if (sp > style.maxSpeed) {
      const k = style.maxSpeed / sp;
      vx *= k;
      vy *= k;
      vz *= k;
    }
    p[i * 3] = pos[i * 3]! - vx * h;
    p[i * 3 + 1] = pos[i * 3 + 1]! - vy * h;
    p[i * 3 + 2] = pos[i * 3 + 2]! - vz * h;
  }
  const rest = new Float64Array(CONSTRAINTS.length);
  const ref = new Float64Array(CONSTRAINTS.length);
  CONSTRAINTS.forEach((c, i) => {
    rest[i] = particleDistance(pos, c.a, c.b);
    if (!c.chain) ref[i] = rest[i]!;
    else {
      const path = [c.a, ...c.chain.filter((k) => k >= 0), c.b];
      let sum = 0;
      for (let k = 1; k < path.length; k++) sum += particleDistance(pos, path[k - 1]!, path[k]!);
      ref[i] = sum;
    }
  });
  return {
    pos,
    prev: p,
    rest,
    ref,
    style,
    stiffUntil: 0,
    sleeping: false,
    calmTime: 0,
    handsBehind: false,
    drive: null,
    limp: new Uint8Array(PARTICLE_COUNT),
    settledOnce: false,
    lastTick: pos.slice(),
  };
}

/** The shape he is in now is the shape a rigid body holds from here on. */
export function lockShape(rd: Ragdoll): void {
  CONSTRAINTS.forEach((c, i) => {
    if (c.kind === 'limit') rd.rest[i] = particleDistance(rd.pos, c.a, c.b);
  });
}
