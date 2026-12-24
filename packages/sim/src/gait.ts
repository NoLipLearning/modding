import { clamp } from '@ci/shared';

/**
 * Walking and running, in numbers both the rules and the picture use. The sim swings the legs (they are
 * what a shot hits); the client takes that swing out again, plants each foot on the ground in the same
 * step (client `render/steps.ts`) and bends the leg to it, so what is drawn is what gets hit.
 */

/** Metres covered by a left and a right step together at `v` metres a second. Short legs take short steps. */
export const strideLength = (v: number): number => 0.32 + 0.36 * Math.max(0, v);
/** The share of a stride each foot is on the ground: well over half walking, a quarter in a sprint. */
export const groundShare = (v: number): number => clamp(0.7 - 0.11 * v, 0.24, 0.68);
/** Radians of stride a second. */
export const strideRate = (v: number): number => (2 * Math.PI * v) / strideLength(v);
/** Slower than this is a shuffle, not a walk. */
export const WALK_FROM = 0.3;

/** Setting off: with the legs together, one foot down and the other half way through its step. */
export const setOff = (phase: number): number => Math.ceil(phase / Math.PI) * Math.PI;

/** Which legs. */
export type Legs = 'L' | 'R' | 'LR';
/** Someone limping walks and runs at this much of the usual speed. */
export const LIMP_PACE = 0.8;

/** Where someone is in their stride: 0 is the left foot on the ground right under them. */
export type Stride = {
  phase: number;
  /** 0 standing, 1 a sprint. */
  amt: number;
  /** The leg they favour. */
  limp?: Legs;
  /** How unsteady they are, 0 to 1 (unsteady.ts): the hips roll and the feet land wide. */
  loose?: number;
  /** The arms that don't swing with it: they are doing something else. */
  held?: Legs;
};

/** Adds (or, `sign` -1, takes out) a stride's swing: 16 pose angles. */
export function swing(out: number[], s: Stride, sign: 1 | -1 = 1): void {
  const sn = Math.sin(s.phase) * s.amt * sign;
  const c = Math.cos(s.phase) * s.amt * sign;
  const left = s.limp?.includes('L') ? 0.4 : 1;
  const right = s.limp?.includes('R') ? 0.4 : 1;
  out[12]! += sn * 0.9 * left;
  out[14]! -= sn * 0.9 * right;
  // The knee folds while its leg comes forward.
  const fold = (k: number) => (k * sign > 0 ? k * 1.3 : 0);
  out[13]! += fold(-c) * left;
  out[15]! += fold(c) * right;
  if (!s.held?.includes('L')) out[6]! -= sn * 0.8;
  if (!s.held?.includes('R')) out[9]! += sn * 0.8;
}
/**
 * Puts a stride into a pose that something else is still laid over (a wound, a gesture): an arm that `over`
 * moves is that arm's own business and doesn't swing. Notes which on the stride, so it can be taken out again.
 */
export function strideUnder(out: number[], s: Stride | undefined, over: () => void): void {
  if (!s) return over();
  const legs: Stride = { ...s, held: 'LR' };
  swing(out, legs);
  const arms = out.slice(6, 12);
  over();
  // Moved by what is on top, or already up (aiming, hands in the air).
  const moved = (i: number) =>
    Math.abs(arms[i] ?? 0) > 0.7 || arms.slice(i, i + 3).some((v, j) => v !== out[6 + i + j]);
  const held = ((moved(0) ? 'L' : '') + (moved(3) ? 'R' : '')) as 'L' | 'R' | 'LR' | '';
  if (held) s.held = held;
  swing(out, legs, -1);
  swing(out, s);
}
/**
 * What a limp does to the rest of the body, on top of a pose: walking, a dip onto the bad leg and a lean
 * forward; standing, the weight comes off it. `running` is the stride's phase when on the move.
 */
export function limpPose(out: number[], legs: string, running: number | null): void {
  if (!legs) return;
  if (running !== null) {
    const s = Math.sin(running);
    if (legs.includes('L')) out[0]! -= Math.max(0, -s) * 0.07;
    if (legs.includes('R')) out[0]! -= Math.max(0, s) * 0.07;
    out[2]! += 0.18;
    return;
  }
  if (legs.includes('L')) {
    out[12]! -= 0.18;
    out[13]! += 0.38;
  }
  if (legs.includes('R')) {
    out[14]! -= 0.18;
    out[15]! += 0.38;
  }
  out[0]! -= 0.015;
}
/** A shot arm hangs from the shoulder. */
export function hangArm(out: number[], side: 'L' | 'R', k = 1): void {
  const at = side === 'L' ? 6 : 9;
  const to = [0.08, side === 'L' ? 0.06 : -0.06, -0.05];
  to.forEach((v, j) => (out[at + j] = (out[at + j] ?? 0) * (1 - k) + v * k));
}

/** On their feet: not sitting, crouching or lying in the pose they are in. */
export const onFeet = (pose: readonly number[]): boolean =>
  (pose[0] ?? 0) > 0.9 && Math.abs(pose[1] ?? 0) < 0.3;

/** How big the swing is at `v` metres a second. */
export const strideAmount = (v: number): number => clamp(0.22 + v * 0.17, 0.25, 1);
