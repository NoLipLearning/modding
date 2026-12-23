import { describe, expect, test } from 'vitest';
import {
  createHandSway,
  LOW_AFTER,
  NERVE_SECONDS,
  SWAY_LIMIT,
  TUCK_FULL,
  TUCK_START,
  type SwayIn,
} from '../src/render/handSway';

const still: SwayIn = { yaw: 0, pitch: 0, speed: 0, wall: Infinity, aim: 0, busy: false, fx: 1 };
const run = (s: ReturnType<typeof createHandSway>, seconds: number, at: (t: number) => SwayIn, fps = 60) => {
  let out = s.update(at(0), 1 / fps);
  for (let t = 1 / fps; t < seconds; t += 1 / fps) out = s.update(at(t), 1 / fps);
  return out;
};

describe('hand sway', () => {
  test('standing still with the tool in use, nothing moves', () => {
    const s = createHandSway();
    const o = run(s, 2, () => ({ ...still, busy: true }));
    expect(o).toEqual({
      x: 0,
      y: 0,
      z: 0,
      pitch: 0,
      yaw: 0,
      roll: 0,
      lagYaw: 0,
      lagPitch: 0,
      tuck: 0,
      low: 0,
    });
  });

  test('the tool trails a turn and catches up when the turn stops', () => {
    const s = createHandSway();
    const turning = run(s, 0.5, (t) => ({ ...still, busy: true, yaw: t * 3 }));
    expect(turning.yaw).toBeLessThan(-0.04);
    const stopped = run(s, 1, () => ({ ...still, busy: true, yaw: 1.5 }));
    expect(Math.abs(stopped.yaw)).toBeLessThan(0.001);
  });

  test('it lowers after a few seconds unused and comes straight back up to aim', () => {
    const s = createHandSway();
    expect(run(s, LOW_AFTER - 0.2, () => still).low).toBe(0);
    const lowered = run(s, 2.5, () => still);
    expect(lowered.low).toBe(1);
    expect(lowered.pitch).toBeLessThan(-0.3);
    expect(lowered.y).toBeLessThan(-0.05);
    expect(run(s, 0.3, () => ({ ...still, aim: 1 })).low).toBeLessThan(0.02);
  });

  test('it pulls in the moment a wall is close, fully by the near distance, and eases out', () => {
    const s = createHandSway();
    expect(s.update({ ...still, busy: true, wall: TUCK_START + 0.1 }, 1 / 60).tuck).toBe(0);
    // One frame is enough: it must never poke through.
    expect(s.update({ ...still, busy: true, wall: TUCK_FULL }, 1 / 60).tuck).toBe(1);
    const mid = createHandSway().update({ ...still, busy: true, wall: (TUCK_START + TUCK_FULL) / 2 }, 1 / 60);
    expect(mid.tuck).toBeCloseTo(0.5, 5);
    const leaving = s.update({ ...still, busy: true }, 1 / 60);
    expect(leaving.tuck).toBeGreaterThan(0.8);
    expect(run(s, 1.5, () => ({ ...still, busy: true })).tuck).toBe(0);
  });

  test('a fright makes the hands shake for a few seconds, then they are steady', () => {
    const s = createHandSway();
    s.rattle(1);
    let most = 0;
    run(s, 1, () => ({ ...still, busy: true }));
    for (let i = 0; i < 60; i++)
      most = Math.max(most, Math.abs(s.update({ ...still, busy: true }, 1 / 60).pitch));
    expect(most).toBeGreaterThan(0.004);
    run(s, NERVE_SECONDS, () => ({ ...still, busy: true }));
    expect(s.nerves()).toBe(0);
    expect(s.update({ ...still, busy: true }, 1 / 60).pitch).toBe(0);
  });

  test('a sprint leaves the hands unsteady', () => {
    const s = createHandSway();
    run(s, 3, () => ({ ...still, busy: true, speed: 5.7 }));
    expect(s.nerves()).toBeGreaterThan(0.3);
    run(s, NERVE_SECONDS, () => ({ ...still, busy: true }));
    expect(s.nerves()).toBe(0);
  });

  test('sway and shake stay under the limit for the camera effects setting, and are nothing at zero', () => {
    for (const fx of [1, 0.5, 0.2, 0]) {
      for (const fps of [30, 60, 144]) {
        const s = createHandSway();
        s.rattle(1);
        let rot = 0;
        let pos = 0;
        for (let t = 0; t < 3; t += 1 / fps) {
          // Whipping the view about as hard as a mouse can, while sprinting.
          const o = s.update(
            { ...still, busy: true, fx, speed: 5.7, yaw: Math.sin(t * 9) * 2, pitch: Math.cos(t * 7) },
            1 / fps,
          );
          rot = Math.max(rot, Math.abs(o.pitch), Math.abs(o.yaw), Math.abs(o.roll));
          pos = Math.max(pos, Math.abs(o.x), Math.abs(o.y), Math.abs(o.z));
        }
        expect(rot).toBeLessThanOrEqual(SWAY_LIMIT.rot * fx);
        expect(pos).toBeLessThanOrEqual(SWAY_LIMIT.pos * fx);
        if (fx === 1) expect(rot).toBeGreaterThan(0.05);
      }
    }
  });
});
