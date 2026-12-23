import { pose, POSE_KEYS, POSES, type PoseKey } from './skeleton';

/** What the acted moves are written with (acting.ts and moreMoves.ts). */
export type Angles = Partial<Record<PoseKey, number>>;
export type MoveDef = {
  /** Key poses and when they are reached (seconds). The last one holds until the next act. */
  keys: readonly (readonly [at: number, pose: readonly number[]])[];
  /** Small motion on top, `t` seconds into the move. */
  live?: (out: number[], t: number) => void;
  /**
   * Which way they turn: to the officer, straight ahead in the seat, out of the car's left door, round
   * to put their back to the officer or (`round`) to end up facing them, or (left out) as they were.
   */
  turn?: 'officer' | 'ahead' | 'out' | 'away' | 'round';
  /** Eyes: on the officer, or on what they are doing. */
  eyes: 'officer' | 'own';
  /** How quickly the body gets into it (higher is snappier). */
  rate?: number;
};

export const ix = (k: PoseKey) => POSE_KEYS.indexOf(k);
export const over = (base: readonly number[], o: Angles): number[] =>
  POSE_KEYS.map((k, i) => o[k] ?? base[i]!);
export const add = (out: number[], k: PoseKey, v: number) => (out[ix(k)]! += v);
/** A bump that comes and goes: `on` seconds out of every `every`, 0 to 1 and back. */
export const now = (t: number, every: number, on: number, from = 0) => {
  const a = (((t - from) % every) + every) % every;
  return a < on ? Math.sin((a / on) * Math.PI) : 0;
};

export const seat = (o: Angles) => over(POSES.sit, o);
/** Wrists together behind the back. */
export const CUFFS: Angles = { shLx: 0.6, shLz: -0.25, elL: -0.75, shRx: 0.6, shRz: 0.25, elR: -0.75 };
/** Cuffed and sat back against them: the arms go in behind the back, so none shows beside the body. */
export const SAT_ON_CUFFS: Angles = { shLx: 0.55, shLz: -0.6, elL: -0.15, shRx: 0.55, shRz: 0.6, elR: -0.15 };
export const CUFFED_SIT = pose({
  ...CUFFS,
  hipsY: 0.14,
  hipsRX: -0.12,
  spineX: 0.18,
  headX: -0.12,
  hipLx: -1.24,
  kneeL: 0.12,
  hipRx: -1.22,
  kneeR: 0.06,
});
export const CUFFED_STAND = pose({ ...CUFFS, spineX: 0.12, headX: 0.05 });
