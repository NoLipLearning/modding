import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { planReel, REEL_AWARDS_S, REEL_CARD_S, REEL_S } from '../src/index';

const rec = (events: Partial<SimEvent>[], duration = 180) => ({ events: events as SimEvent[], duration });
const length = (parts: { start: number; end: number }[]) =>
  parts.reduce((s, p) => s + p.end - p.start + REEL_CARD_S, REEL_AWARDS_S);

describe('shift recap reel (plan V7)', () => {
  test('a four-call shift gives four moments that fit in 45 seconds, in shift order', () => {
    const recs = [
      rec([{ t: 30, type: 'flee' }]),
      rec([{ t: 90, type: 'shot', by: 'officer', hit: { kind: 'driver' } as never }]),
      rec([{ t: 12, type: 'taser', hit: true }], 40),
      rec([]),
    ];
    const parts = planReel(recs);
    expect(parts.map((p) => p.index)).toEqual([0, 1, 2, 3]);
    expect(length(parts)).toBeLessThanOrEqual(REEL_S + 1e-6);
    for (const [i, p] of parts.entries()) {
      expect(p.end).toBeGreaterThan(p.start);
      expect(p.start).toBeGreaterThanOrEqual(0);
      expect(p.end).toBeLessThanOrEqual(recs[i]!.duration);
    }
    // The shooting is in its cut.
    expect(parts[1]!.start).toBeLessThanOrEqual(90);
    expect(parts[1]!.end).toBeGreaterThanOrEqual(90);
    expect(parts[1]!.label).toBe('Shots fired');
  });

  test('a long shift keeps only the best moments, still in order', () => {
    const recs = Array.from({ length: 9 }, (_, i) =>
      rec(i === 7 ? [{ t: 50, type: 'shot', by: 'officer', hit: { kind: 'driver' } as never }] : []),
    );
    const parts = planReel(recs);
    expect(parts.length).toBeLessThan(9);
    expect(parts.map((p) => p.index)).toContain(7);
    expect([...parts.map((p) => p.index)].sort((a, b) => a - b)).toEqual(parts.map((p) => p.index));
    expect(length(parts)).toBeLessThanOrEqual(REEL_S + 1e-6);
  });

  test('one call gets one moment, and an empty shift gets nothing', () => {
    expect(planReel([rec([{ t: 20, type: 'flee' }])])).toHaveLength(1);
    expect(planReel([])).toEqual([]);
  });
});
