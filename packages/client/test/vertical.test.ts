import { describe, expect, test } from 'vitest';
import { frameRect, verticalSize, wrapLines } from '../src/video/vertical';

/** A stand-in 2D context whose text is 10 px per character. */
const ctx = { measureText: (t: string) => ({ width: t.length * 10 }) } as unknown as CanvasRenderingContext2D;

describe('vertical share clip layout', () => {
  test('9:16 at 1080p and up, 720x1280 below', () => {
    expect(verticalSize(1440)).toEqual({ w: 1080, h: 1920 });
    expect(verticalSize(1080)).toEqual({ w: 1080, h: 1920 });
    expect(verticalSize(720)).toEqual({ w: 720, h: 1280 });
    for (const s of [verticalSize(1440), verticalSize(720)]) expect(s.w / s.h).toBeCloseTo(9 / 16, 5);
  });
  test('the whole 16:9 frame fits across, inside the canvas, a little above the middle', () => {
    const r = frameRect(1080, 1920, 2560, 1440);
    expect(r).toMatchObject({ x: 0, w: 1080, h: 608 });
    expect(r.y).toBeGreaterThan(0);
    expect(r.y + r.h).toBeLessThan(1920);
    expect(r.y + r.h / 2).toBeLessThan(1920 / 2);
  });
  test('titles wrap to the width and long ones end with an ellipsis', () => {
    expect(wrapLines(ctx, 'THE MAILBOX BANDIT', 120, 2)).toEqual(['THE MAILBOX', 'BANDIT']);
    const long = wrapLines(ctx, 'one two three four five six seven eight', 100, 2);
    expect(long).toHaveLength(2);
    expect(long[1]!.endsWith('…')).toBe(true);
    expect(wrapLines(ctx, '', 100, 2)).toEqual([]);
  });
});
