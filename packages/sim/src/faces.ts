import { POSES, POSE_KEYS, type PoseKey } from './skeleton';
import type { Driver } from './types';

/**
 * Faces and body language by mood (character plan C9). A player should be able to guess how a
 * person feels before opening the notebook: the face shows it, and so does how they stand. Both come
 * from the person's state in the sim, so co-op players and the replay see the same.
 */
export type Face = 'calm' | 'nervous' | 'drunk' | 'hostile' | 'pain' | 'out';
export const FACES: readonly Face[] = ['calm', 'nervous', 'drunk', 'hostile', 'pain', 'out'];

/** The face a suspect wears right now. */
export function faceOf(d: Driver, startedDown = false): Face {
  // Someone who fell before the call is awake on the floor and talks: his eyes are open.
  const awake = startedDown && d.hp > 0 && !d.ragdoll && !d.wounds.some((w) => w > 0);
  if ((d.state === 'down' && !awake) || d.hp <= 0) return 'out';
  if (d.state === 'tased' || d.state === 'struggling' || d.flinch > 0 || d.wounds.some((w) => w > 0))
    return 'pain';
  return d.temper.kind;
}

const at = (o: Partial<Record<PoseKey, number>>): number[] => {
  const p = POSES.idle.slice();
  for (const [k, v] of Object.entries(o)) p[POSE_KEYS.indexOf(k as PoseKey)] = v as number;
  return p;
};

/** Standing poses by mood (the old arms-out "agitated" stance is gone from standing idle). */
export const MOOD_POSES = {
  /** Calm: arms hanging easy at the sides, weight on one leg, not quite the same on both sides. */
  calm: at({
    shLx: -0.03,
    shLz: 0.01,
    elL: -0.2,
    shRx: -0.1,
    shRz: -0.02,
    elR: -0.34,
    spineY: 0.05,
    headY: 0.03,
    hipLx: -0.09,
    kneeL: 0.18,
  }),
  /** Hostile: squared up, fists low and a little out, chest out, chin down in a glare. */
  hostile: at({
    shLx: 0.12,
    shLz: 0.2,
    elL: -0.45,
    shRx: 0.12,
    shRz: -0.2,
    elR: -0.45,
    spineX: -0.08,
    headX: 0.08,
  }),
  /** Nervous: hands up near the chest, wringing. */
  nervous: at({ shLx: -0.45, shLz: -0.2, elL: -1.35, shRx: -0.45, shRz: 0.2, elR: -1.35, headX: 0.08 }),
  /** Drunk: loose arms, a lean (the sway is added on top). */
  drunk: at({ shLz: 0.22, shRz: -0.22, elL: -0.3, elR: -0.3, spineX: 0.1, headX: 0.18 }),
  /** A gun is pointed at them: hands half up. */
  halfUp: at({ shLx: -0.8, shLz: 0.75, elL: -1.4, shRx: -0.8, shRz: -0.75, elR: -1.4 }),
} as const;

/**
 * How a standing suspect holds themselves: by mood, moving a little with the clock `t` (a drunk
 * sways, a nervous one fidgets and glances about). `aimedAt`: a gun is on them.
 */
export function moodPose(d: Driver, t: number, aimedAt: boolean): number[] {
  const kind = d.temper.kind;
  if (aimedAt && kind !== 'hostile' && kind !== 'drunk') return MOOD_POSES.halfUp.slice();
  const p = MOOD_POSES[kind].slice();
  const i = (k: PoseKey) => POSE_KEYS.indexOf(k);
  if (kind === 'drunk') {
    p[i('spineY')] = 0.16 * Math.sin(t * 0.9);
    p[i('spineX')] = 0.1 + 0.06 * Math.sin(t * 1.3);
    p[i('shLz')] = 0.22 + 0.1 * Math.sin(t * 1.1);
    p[i('shRz')] = -0.22 - 0.1 * Math.sin(t * 1.1 + 1);
  } else if (kind === 'nervous') {
    p[i('elL')] = -1.35 + 0.18 * Math.sin(t * 8.5);
    p[i('elR')] = -1.35 + 0.18 * Math.sin(t * 7.3 + 2);
    p[i('headY')] = 0.35 * Math.sin(t * 1.7);
  } else if (kind === 'hostile') {
    p[i('headY')] = 0.08 * Math.sin(t * 0.6);
  }
  return p;
}
