import { wrapAngle, type Vec3 } from '@ci/shared';
import { settle, type Medic } from './emsCrew';
import { ease, medicPose } from './emsPose';
import { BODY_SCALE, forwardKinematics, RIG } from './skeleton';
import { AMBULANCE_HALF, carPoint } from './vehicle';
import { DT, type Vehicle, type World } from './types';

/**
 * The ambulance's four doors, and hands that really have hold of them. Eric, Dec 26: "polish the animations for the
 * ambulance and their interactions with the door". Before, the cab doors were painted on and the medics came out
 * through them, and the back ones swung by themselves with somebody waving in front of them.
 *
 * Every door is an angle in `car.leaves`: back left, back right, cab left, cab right (its left is +x), 0 shut.
 * Whoever moves one follows its edge with a hand (`reach`), and the client only turns the hinges.
 */
export type Leaf = 0 | 1 | 2 | 3;
/** How far the back doors and the cab doors swing (radians). */
export const OPEN = 2.1;
export const CAB_OPEN = 1.3;
export const BACK = -AMBULANCE_HALF.z;

/** Where each hinge is, and how far along the door its handle and its edge are (m). As drawn: `ambulanceShape.ts`. */
export const HINGE = {
  back: { x: 0.99, z: -2.92, handle: 0.88, edge: 0.96, y: 1.24 },
  cab: { x: 0.98, z: 1.47, handle: 0.61, edge: 0.75, y: 1.2 },
} as const;

/** A spot on a door that is open this far, `r` along it from the hinge, in the ambulance's own frame. */
export function onLeaf(leaf: Leaf, angle: number, r: number): { x: number; z: number } {
  const s = leaf % 2 ? -1 : 1;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  if (leaf < 2) return { x: s * (HINGE.back.x - cos * r), z: HINGE.back.z - sin * r };
  return { x: s * (HINGE.cab.x + sin * r), z: HINGE.cab.z - cos * r };
}

export const leafAt = (car: Vehicle, leaf: Leaf): number => car.leaves?.[leaf] ?? 0;
/** Swings one. `rear` stays what the rest of the game reads: how far the gap at the back is open. */
export function swing(car: Vehicle, leaf: Leaf, angle: number): void {
  const all = (car.leaves ?? [0, 0, 0, 0]).slice() as NonNullable<Vehicle['leaves']>;
  all[leaf] = angle < 0.005 ? 0 : angle;
  if (all.some(Boolean)) car.leaves = all;
  else delete car.leaves;
  const gap = Math.min(all[0], all[1]);
  if (gap) car.rear = gap;
  else delete car.rear;
}

/** A door nobody has hold of any more (they were knocked down beside it, or it is being driven off) falls shut. */
export function letFall(car: Vehicle, medics: readonly Medic[]): void {
  if (!car.leaves || car.wreck !== undefined) return;
  for (const leaf of [2, 3] as const) {
    const on = medics.some((m) => m.door && !m.gone && m.door.side === (leaf === 2 ? 1 : -1));
    if (!on && leafAt(car, leaf)) swing(car, leaf, leafAt(car, leaf) - 2.5 * DT);
  }
}

const UPPER = RIG.upperArm * BODY_SCALE;
const FORE = RIG.foreArm * BODY_SCALE;

/**
 * Turns one arm of `pose` so that its hand is at `to` (world), as near as it reaches, `k` of the way from how it
 * hung. The pose's own order: up and down at the shoulder, then out, then the elbow.
 */
export function reach(pose: number[], at: Vec3, yaw: number, hand: 'L' | 'R', to: Vec3, k = 1): void {
  const sk = forwardKinematics(pose, at, yaw);
  const from = hand === 'L' ? sk.shoulderL.p : sk.shoulderR.p;
  const R = sk.spine.R;
  const d = [to.x - from.x, to.y - from.y, to.z - from.z] as const;
  // Into the chest's own frame (its rotation the other way round).
  const [x, y, z] = [0, 1, 2].map((i) => R[i]! * d[0] + R[3 + i]! * d[1] + R[6 + i]! * d[2]) as [number, number, number]; // prettier-ignore
  const far = Math.max(0.08, Math.min(UPPER + FORE - 0.004, Math.hypot(x, y, z)));
  const s = far / (Math.hypot(x, y, z) || 1);
  const cos = (far * far - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE);
  const el = -Math.acos(Math.max(-1, Math.min(1, cos)));
  const down = UPPER + FORE * Math.cos(el);
  const fwd = -FORE * Math.sin(el);
  const out = Math.asin(Math.max(-1, Math.min(1, (x * s) / down)));
  let up = Math.atan2(z * s, y * s) - Math.atan2(fwd, -down * Math.cos(out));
  up = wrapAngle(up);
  // Up past the front, never round the back.
  if (up > 1.2) up -= Math.PI * 2;
  const n = hand === 'L' ? 6 : 9;
  [up, out, el].forEach((v, i) => (pose[n + i] = (pose[n + i] ?? 0) * (1 - k) + v * k));
}

/** Has them stand at a spot in the ambulance's frame, turned `turn` from the way it faces, in this pose. */
export function stand(
  world: World,
  car: Vehicle,
  m: Medic,
  spot: { x: number; z: number; turn?: number },
  act: Medic['act'],
  grips: readonly { hand: 'L' | 'R'; leaf: Leaf; r: number; y: number; k: number }[] = [],
): void {
  m.pos = { ...carPoint(car, spot), y: 0 };
  m.yaw = wrapAngle(car.yaw + (spot.turn ?? 0));
  m.path = [];
  delete m.goal;
  if (m.act !== act) m.since = world.t;
  m.act = act;
  const pose = medicPose(act, world.t - m.since).slice();
  for (const g of grips) hold(car, m, pose, g);
  settle(m, pose, grips.length ? 26 : 10);
}
/** A hand on a door: `r` along it from its hinge, `y` up. */
export function hold(
  car: Vehicle,
  m: Medic,
  pose: number[],
  g: { hand: 'L' | 'R'; leaf: Leaf; r: number; y: number; k: number },
): void {
  if (g.k <= 0) return;
  const p = carPoint(car, onLeaf(g.leaf, leafAt(car, g.leaf), g.r));
  reach(pose, { ...m.pos, y: m.up ?? 0 }, m.yaw, g.hand, { ...p, y: g.y }, ease(g.k));
}
