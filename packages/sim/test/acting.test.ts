import { describe, expect, test } from 'vitest';
import { MOVES, type Move } from '@ci/shared';
import { movePose, moveInfo, pulledOut } from '../src/acting';
import { forwardKinematics, POSE_KEYS, POSES, type JointName } from '../src/skeleton';

const ORIGIN = { x: 0, y: 0, z: 0 };
/** On a seat the feet hang below it or rest on the car's floor. */
const SEATED: readonly Move[] = [
  'sill',
  'dig',
  'papers',
  'readPaper',
  'palms',
  'leanOut',
  'wheel',
  'sign',
  'pullDoor',
  'seatOut',
  'backSeat',
  'backSeatAway',
  'handsOnWheel',
  'headOnWheel',
  'wheelDrum',
];

describe('whole-body moves for close-up scenes', () => {
  test.each(MOVES)('%s: never jumps, never bends backwards, and keeps out of the ground', (name) => {
    let last = movePose(name, 0);
    for (let t = 0; t < moveInfo(name).lasts + 12; t += 1 / 30) {
      const p = movePose(name, t);
      expect(p).toHaveLength(POSE_KEYS.length);
      expect(p.every(Number.isFinite)).toBe(true);
      const jump = Math.max(...p.map((v, i) => Math.abs(v - last[i]!)));
      expect(jump, `at ${t.toFixed(2)} s`).toBeLessThan(0.75);
      for (const k of ['kneeL', 'kneeR'] as const) expect(p[POSE_KEYS.indexOf(k)]!).toBeGreaterThan(-0.05);
      for (const k of ['elL', 'elR'] as const) expect(p[POSE_KEYS.indexOf(k)]!).toBeLessThan(0.1);
      last = p;
      if (SEATED.includes(name)) continue;
      const s = forwardKinematics(p, ORIGIN, 0);
      for (const [joint, j] of Object.entries(s) as [JointName, (typeof s)[JointName]][])
        if (joint !== 'root') expect(j.p.y, `${joint} at ${t.toFixed(2)} s`).toBeGreaterThan(-0.06);
    }
  });

  test('the pull-out starts in the seat and ends face down, and a time outside it is safe', () => {
    const hips = (t: number) => pulledOut(t)[POSE_KEYS.indexOf('hipsY')]!;
    expect(hips(0)).toBeCloseTo(POSES.sit[POSE_KEYS.indexOf('hipsY')]!);
    expect(hips(1)).toBeCloseTo(0.15);
    expect(pulledOut(-1)).toEqual(pulledOut(0));
    expect(pulledOut(3)).toEqual(pulledOut(1));
  });

  test('the kick reaches full stretch and comes back', () => {
    const foot = (t: number) => forwardKinematics(movePose('kick', t), ORIGIN, 0).footL.p;
    expect(foot(0.4).y).toBeGreaterThan(foot(0).y + 0.08);
    expect(foot(0.4).z).toBeGreaterThan(foot(0.22).z + 0.12);
    expect(Math.abs(foot(2).z - foot(0).z)).toBeLessThan(0.1);
  });
});

test('sat on the ground, the heels rest on it too', () => {
  for (const move of ['elbow', 'cuffedSit'] as const) {
    const s = forwardKinematics(movePose(move, 1), { x: 0, y: 0, z: 0 }, 0);
    for (const foot of ['footL', 'footR'] as const) {
      const y = s[foot].p.y;
      expect(y, `${move} ${foot}`).toBeLessThan(0.075);
      expect(y, `${move} ${foot}`).toBeGreaterThan(0);
    }
  }
});
