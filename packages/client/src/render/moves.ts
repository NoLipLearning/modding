import type { Gait } from './steps';
import type { LifeInput } from './life';

/**
 * A body with weight, worked out by something other than the drawing itself: in the Unity version C# has people shoved, hit and
 * limping carry their own weight (packages/unity/bridge/balance.ts). For the eye only: the rules still say where everybody
 * is, and the picture is back there within a second. In a browser nothing is set, and `life.ts` does it all as ever.
 */
export type Blow = {
  t: number;
  /** How hard: 1 is a pistol round. 0: only a push, as strong as the rules move them for it. */
  k: number;
  /** Which way it goes (world). */
  dx: number;
  dz: number;
  /** Where it lands: 0 the hips, 1 the shoulders, 1.5 the head. */
  up: number;
  /** How far to his left of the middle it lands (m). */
  side: number;
};
export type Mover = {
  hit(b: Blow): void;
  /** What to add in this picture (the places are in `SWAY`), or null: as before. */
  step(f: LifeInput, pose: readonly number[], g: Gait): ArrayLike<number> | null;
  reset(): void;
};
export const moves: { body?: () => Mover } = {};

/** Where each number of `step` is. `x`, `z`: how far from the rules' own spot he is drawn (m, world). Turns in radians. */
export const SWAY = {
  x: 0,
  z: 1,
  /** Hips down by this much (m). */
  sink: 2,
  /** Forward, to his left, and tipped to his right. */
  spine: 3,
  neck: 6,
  /** Swing, out to the side, elbow: left, then right. */
  arms: 9,
  hipRoll: 15,
} as const;
