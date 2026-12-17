import { describe, expect, test } from 'vitest';
import { MAX_PITCH, MAX_ROLL, newMotion, skidding, stepMotion } from '../src/render/carMotion';

/** Feeds a car's speed and heading at 60 frames a second for `s` seconds. */
function drive(m = newMotion(), s: number, at: (t: number) => { speed: number; yaw: number }, t0 = 0) {
  for (let i = 1; i <= Math.round(s * 60); i++) stepMotion(m, at(t0 + i / 60), t0 + i / 60);
  return m;
}

describe('car body motion (plan 16 V1)', () => {
  test('a hard stop dips the nose, then the body settles flat within a second of stopping', () => {
    // 20 m/s braking at 14 m/s² (the sim's brake).
    const brake = (t: number) => ({ speed: Math.max(0, 20 - 14 * t), yaw: 0 });
    const m = drive(undefined, 1, brake);
    expect(m.pitch).toBeGreaterThan(0.03);
    expect(m.pitch).toBeLessThanOrEqual(MAX_PITCH * 1.5);
    // Stopped at 20/14 = 1.43 s; one second later it is level.
    drive(m, 1.43, brake, 1);
    expect(Math.abs(m.pitch)).toBeLessThan(0.1 * (Math.PI / 180));
  });

  test('flooring it squats the tail (nose up)', () => {
    const m = drive(undefined, 0.6, (t) => ({ speed: 10 * t, yaw: 0 }));
    expect(m.pitch).toBeLessThan(-0.02);
  });

  test('a left turn leans the body right (left side up), a right turn the other way', () => {
    const left = drive(undefined, 1, (t) => ({ speed: 12, yaw: 0.8 * t }));
    const right = drive(undefined, 1, (t) => ({ speed: 12, yaw: -0.8 * t }));
    expect(left.roll).toBeGreaterThan(0.02);
    expect(right.roll).toBeLessThan(-0.02);
    expect(Math.abs(left.roll)).toBeLessThanOrEqual(MAX_ROLL * 1.5);
  });

  test('a crash kicks the body instead of pinning it at full lean', () => {
    const m = drive(undefined, 0.5, () => ({ speed: 15, yaw: 0 }));
    stepMotion(m, { speed: -2, yaw: 0 }, 0.5 + 1 / 60);
    drive(m, 0.15, () => ({ speed: -2, yaw: 0 }), 0.5 + 1 / 60);
    expect(m.pitch).toBeGreaterThan(0.02);
    expect(m.heave).toBeLessThan(0);
    drive(m, 2, () => ({ speed: 0, yaw: 0 }), 0.7);
    expect(Math.abs(m.heave)).toBeLessThan(0.002);
  });

  test('rewinding a replay starts the springs again instead of jolting', () => {
    const m = drive(undefined, 1, (t) => ({ speed: Math.max(0, 20 - 14 * t), yaw: 0 }));
    stepMotion(m, { speed: 20, yaw: 0 }, 0.1);
    expect(m.pitch).toBe(0);
  });

  test('skid marks: a hard stop and a fast tight turn skid; cruising and gentle braking do not', () => {
    const stop = drive(undefined, 0.4, (t) => ({ speed: 20 - 14 * t, yaw: 0 }));
    expect(skidding(stop, 15)).toBe(true);
    const gentle = drive(undefined, 0.4, (t) => ({ speed: 20 - 4 * t, yaw: 0 }));
    expect(skidding(gentle, 18)).toBe(false);
    const cruise = drive(undefined, 1, () => ({ speed: 20, yaw: 0 }));
    expect(skidding(cruise, 20)).toBe(false);
    const turn = drive(undefined, 0.5, (t) => ({ speed: 15, yaw: 1.6 * t }));
    expect(skidding(turn, 15)).toBe(true);
  });
});
