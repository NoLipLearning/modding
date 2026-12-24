import { POSE_KEYS, pose } from './skeleton';
import { seedOf } from './unsteady';
import type { World } from './types';

/**
 * What a taser does to a body, the same for everybody (Eric, Dec 23: "the taser should work on everyone the
 * same when they get tased, not suppose to be a jump in the air, just a really shaky tense up to the ground").
 *
 *  1. every muscle locks where they stand, shaking hard;
 *  2. they go over stiff, nobody bends to break the fall;
 *  3. they lie there rigid, shaking, until the cycle is over, and then go slack.
 *
 * Everybody on foot is a ragdoll, and which way each one goes over is dealt in `ragdoll/tase.ts`. Somebody in
 * a car seat only locks up in it (`zapped`).
 */
export const TASED = {
  /** The cycle: the same as `equipment.taser.tasedFor`. */
  cycle: 5.5,
} as const;

/** Tased in the seat: when the probes landed. */
export type Tased = { at: number };
/** The same in a frame: seconds since. */
export type TasedFrame = { for: number };

/** Tased where he sits, and it is still running. */
export const zapped = (world: World, d: { zapped?: Tased }): boolean =>
  !!d.zapped && world.t - d.zapped.at < TASED.cycle;

/** For the picture. */
export const tasedFrame = (t: Tased, now: number): { tased: TasedFrame } => ({
  tased: { for: Math.round((now - t.at) * 1000) / 1000 },
});

const LOCKED = pose({
  spineX: -0.12,
  headX: -0.28,
  shLx: -0.3,
  shLz: 0.04,
  elL: -1.75,
  shRx: -0.3,
  shRz: -0.04,
  elR: -1.75,
});
const HIPS = 0;
const TIP = 1;
const LEGS = [12, 13, 14, 15];

/** The body locked: arms, back and neck clenched. Somebody kneeling or lying locks as they are. */
export function lockedPose(from: readonly number[]): number[] {
  const out = LOCKED.slice();
  if ((from[HIPS] ?? 1) < 0.8 || Math.abs(from[TIP] ?? 0) > 0.6)
    for (const i of [HIPS, TIP, ...LEGS]) out[i] = from[i] ?? out[i]!;
  return out;
}

/** How hard they shake, 0 to 1: hardest at the start, and over when the cycle is. */
export const tasedPower = (s: number): number =>
  s < 0 || s >= TASED.cycle
    ? 0
    : Math.min(1, s / 0.06, (TASED.cycle - s) / 0.25) * (1 - 0.4 * (s / TASED.cycle));

/** How far each joint shakes (radians), in the order of a pose. The hips stay where they are. */
const SHAKE: Record<(typeof POSE_KEYS)[number], number> = {
  hipsY: 0,
  hipsRX: 0.012,
  spineX: 0.05,
  spineY: 0.05,
  headX: 0.07,
  headY: 0.07,
  shLx: 0.12,
  shLz: 0.07,
  elL: 0.16,
  shRx: 0.12,
  shRz: 0.07,
  elR: 0.16,
  hipLx: 0.05,
  kneeL: 0.07,
  hipRx: 0.05,
  kneeR: 0.07,
};
const SIZES = POSE_KEYS.map((k) => SHAKE[k]);

/** Lays the shaking over a pose: every joint on its own beat, ten to thirteen times a second. */
export function tasedShake(out: number[], id: number | string, s: number): void {
  const k = tasedPower(s);
  if (k <= 0) return;
  const seed = typeof id === 'string' ? seedOf(id) : id;
  for (let i = 0; i < SIZES.length; i++) {
    const w = 2 * Math.PI * (10 + ((i * 7 + seed) % 5) * 0.7);
    out[i]! += k * SIZES[i]! * (Math.sin(w * s + i * 2.4) + 0.4 * Math.sin(w * 0.37 * s + i));
  }
}
