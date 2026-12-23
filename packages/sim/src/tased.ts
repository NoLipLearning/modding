import type { Vec3 } from '@ci/shared';
import { POSE_KEYS, POSES, pose } from './skeleton';
import { seedOf } from './unsteady';
import type { World } from './types';

/**
 * What a taser does to a body, the same for everybody (Eric, Dec 23: "the taser should work on everyone the
 * same when they get tased, not suppose to be a jump in the air, just a really shaky tense up to the ground").
 *
 *  1. every muscle locks where they stand: arms clenched in, knees straight, shaking hard;
 *  2. they go over like a plank, nobody bends to break the fall;
 *  3. they lie there rigid, shaking, until the cycle is over, and then go slack.
 *
 * Suspects are ragdolls, so walls and cars stop them, and use the timing and the locked pose
 * (`ragdoll/control.ts`). Everyone else is posed from `tasedPose`.
 */
export const TASED = {
  /** Locked up on their feet. */
  lock: 0.55,
  /** Going over. */
  fall: 0.55,
  /** The cycle: the same as `equipment.taser.tasedFor`. */
  cycle: 5.5,
  /** Going slack afterwards. */
  slack: 0.5,
} as const;

/** `at`: when the probes landed. `back`: he goes over backwards (he was facing whoever fired). */
export type Tased = { at: number; back: boolean; from?: number[] };
/** The same in a frame: seconds since. */
export type TasedFrame = { for: number; back: boolean };

/** Tased now by the acting officer: they go over away from the officer. */
export function tasedNow(world: World, pos: Vec3, yaw: number, from?: readonly number[]): Tased {
  const o = world.officer.pos;
  const back = Math.sin(yaw) * (o.x - pos.x) + Math.cos(yaw) * (o.z - pos.z) >= 0;
  return { at: world.t, back, ...(from ? { from: from.slice() } : {}) };
}

/** Tased where he sits, and it is still running. */
export const zapped = (world: World, d: { zapped?: Tased }): boolean =>
  !!d.zapped && world.t - d.zapped.at < TASED.cycle;

/** For the picture, while there is still something to see. */
export const tasedFrame = (t: Tased | undefined, now: number): { tased?: TasedFrame } =>
  t ? { tased: { for: Math.round((now - t.at) * 1000) / 1000, back: t.back } } : {};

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
/** Down on his front the arms are locked at his sides: there is no room for them under him. */
const AT_SIDES: readonly (readonly [number, number])[] = [
  [6, 0.12],
  [8, -0.3],
  [9, 0.12],
  [11, -0.3],
];
/** On their back the neck and spine come forward: arched, the head would go through the floor. */
const ON_BACK: readonly (readonly [number, number])[] = [
  [2, 0],
  [4, 0.2],
];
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

const ease = (u: number) => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (3 - 2 * k);
};
const mix = (a: readonly number[], b: readonly number[], k: number) =>
  a.map((v, i) => v + ((b[i] ?? 0) - v) * k);

/** The pose `s` seconds into it, for somebody who was in `from`. The shaking is on top (`tasedShake`). */
export function tasedPose(from: readonly number[], s: number, back: boolean): number[] {
  const lock = lockedPose(from);
  const out = mix(from, lock, ease(s / 0.14));
  const lies = Math.abs(from[TIP] ?? 0) > 0.6;
  const end = lies ? from[TIP]! : back ? -1.52 : 1.5;
  // Tips slowly at first and then all at once, as anything stiff does.
  const u = Math.min(1, Math.max(0, (s - TASED.lock) / TASED.fall));
  const tip = u * u;
  if (!lies) {
    const angle = (tip * Math.PI) / 2;
    out[TIP] = (from[TIP] ?? 0) + (end - (from[TIP] ?? 0)) * tip;
    out[HIPS] = 0.14 + (out[HIPS]! - 0.14) * Math.cos(angle);
    // Legs that were bent under them are thrown straight.
    for (const i of LEGS) out[i] = out[i]! * (1 - tip);
  }
  const down = lies ? ease(s / 0.14) : tip;
  for (const [i, v] of end > 0 ? AT_SIDES : ON_BACK) out[i] = out[i]! + (v - out[i]!) * down;
  // The charge stops: the whole of them goes slack.
  const slack = ease((s - TASED.cycle) / TASED.slack);
  return slack > 0 ? mix(out, end < 0 ? POSES.down : POSES.prone, slack) : out;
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
