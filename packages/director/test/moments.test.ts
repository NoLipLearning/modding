import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { pickBestMoment, pickMoments } from '../src/index';

const rec = (events: Partial<SimEvent>[], duration = 180) => ({ events: events as SimEvent[], duration });

describe('best moments (plan V2)', () => {
  test('a busy call gets up to three cards, best first, each a different stretch', () => {
    const r = rec([
      { t: 20, type: 'flee' },
      { t: 60, type: 'taser', hit: true },
      { t: 61, type: 'cmd' },
      { t: 120, type: 'shot', by: 'officer', hit: { kind: 'driver' } as never },
      { t: 121, type: 'down', dead: false },
      { t: 123, type: 'cmd' },
    ]);
    const ms = pickMoments(r);
    expect(ms.length).toBe(3);
    expect(ms[0]!.label).toBe('Shots fired');
    expect(ms.map((m) => m.label)).toContain('Taser');
    for (let i = 0; i < ms.length; i++)
      for (let j = i + 1; j < ms.length; j++)
        expect(Math.abs(ms[i]!.peak - ms[j]!.peak)).toBeGreaterThanOrEqual(8);
    expect(pickBestMoment(r)).toEqual(ms[0]);
  });

  test('a quiet call gets one card, not three forced ones', () => {
    expect(pickMoments(rec([{ t: 30, type: 'speak', who: 'driver' } as never]))).toHaveLength(1);
    expect(pickMoments(rec([]))).toHaveLength(1);
    // One big moment and a faint one far away: the faint one is not worth a card.
    const ms = pickMoments(
      rec([
        { t: 40, type: 'shot', by: 'officer', hit: { kind: 'driver' } as never },
        { t: 150, type: 'emsArrived' },
      ]),
    );
    expect(ms).toHaveLength(1);
  });

  test('shooting a partner is the headline moment', () => {
    const ms = pickMoments(
      rec([
        { t: 30, type: 'taser', hit: true },
        { t: 90, type: 'officerHit', hp: 40, ff: 1 },
      ]),
    );
    expect(ms[0]!.label).toBe('Friendly fire');
  });
});
