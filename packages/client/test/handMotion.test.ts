import { describe, expect, test } from 'vitest';
import {
  createHandMotion,
  DRAW_TIME,
  HOLSTER_TIME,
  IN_VIEW_ABOVE,
  SWITCH_DRAW_TIME,
  SWITCH_HOLSTER_TIME,
} from '../src/render/handMotion';

const DT = 1 / 60;

describe('hand motion', () => {
  test('a draw comes up from the belt and settles in the hand', () => {
    const m = createHandMotion();
    expect(m.pose()).toEqual({ shown: 0, up: 0, phase: 'idle' });
    let last = 0;
    for (let t = 0; t < DRAW_TIME - DT; t += DT) {
      const p = m.update(1, DT);
      expect(p.shown).toBe(1);
      expect(p.up).toBeGreaterThan(last);
      last = p.up;
    }
    for (let i = 0; i < 3; i++) m.update(1, DT);
    expect(m.pose()).toEqual({ shown: 1, up: 1, phase: 'idle' });
  });

  test('a holster lowers the tool, then shows nothing', () => {
    const m = createHandMotion();
    m.snap(2);
    let p = m.update(0, DT);
    expect(p).toMatchObject({ shown: 2, phase: 'holster' });
    for (let t = 0; t < HOLSTER_TIME + DT; t += DT) p = m.update(0, DT);
    expect(p).toEqual({ shown: 0, up: 0, phase: 'idle' });
  });

  test('switching never leaves the view empty for more than a tenth of a second', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 12]) {
      for (const [a, b] of [
        [1, 2],
        [2, 3],
        [3, 1],
      ] as const) {
        const m = createHandMotion();
        m.snap(a);
        let empty = 0;
        let worst = 0;
        let seenB = false;
        for (let t = 0; t < 1; t += dt) {
          const p = m.update(b, dt);
          // Only ever the old tool or the new one, never anything else.
          expect([a, b]).toContain(p.shown);
          if (p.shown === b) seenB = true;
          else expect(seenB).toBe(false);
          empty = p.up < IN_VIEW_ABOVE ? empty + dt : 0;
          worst = Math.max(worst, empty);
        }
        expect(m.pose()).toEqual({ shown: b, up: 1, phase: 'idle' });
        // One slow frame can add its own length on top.
        expect(worst).toBeLessThanOrEqual(Math.max(0.1, dt * 2));
      }
    }
    expect(SWITCH_HOLSTER_TIME + SWITCH_DRAW_TIME).toBeLessThan(DRAW_TIME + HOLSTER_TIME);
  });

  test('changing your mind mid-draw lowers it from where it got to, with no jump', () => {
    const m = createHandMotion();
    for (let i = 0; i < 6; i++) m.update(1, DT);
    const before = m.pose().up;
    expect(before).toBeGreaterThan(0.1);
    expect(before).toBeLessThan(1);
    const after = m.update(0, DT);
    expect(after.phase).toBe('holster');
    expect(Math.abs(after.up - before)).toBeLessThan(0.1);
    // And back again mid-holster.
    const back = m.update(1, DT);
    expect(back.phase).toBe('draw');
    expect(Math.abs(back.up - after.up)).toBeLessThan(0.15);
  });

  test('a paused frame (no time) changes nothing visible', () => {
    const m = createHandMotion();
    m.snap(1);
    m.update(3, DT);
    const a = m.pose();
    expect(m.update(3, 0)).toEqual(a);
  });

  test('snap jumps straight there', () => {
    const m = createHandMotion();
    m.update(1, DT);
    expect(m.snap(3)).toEqual({ shown: 3, up: 1, phase: 'idle' });
    expect(m.snap(0)).toEqual({ shown: 0, up: 0, phase: 'idle' });
  });
});
