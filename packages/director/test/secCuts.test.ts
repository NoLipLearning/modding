import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import type { Recording } from '@ci/sim';
import { secCuts } from '../src/index';

const rec = (events: Partial<SimEvent>[], duration = 120) =>
  ({ events: events as SimEvent[], duration, frames: [] }) as unknown as Recording;

describe('security camera cuts (plan V6)', () => {
  test('a robbery with shots gets security cuts around them, away from the arrival', () => {
    const cuts = secCuts(
      rec([
        { t: 5, type: 'carExit' },
        { t: 30, type: 'shot', by: 'driver' } as never,
        { t: 31, type: 'shot', by: 'officer' } as never,
        { t: 60, type: 'taser', hit: true } as never,
      ]),
    );
    expect(cuts.length).toBeGreaterThanOrEqual(2);
    expect(cuts[0]![0]).toBeLessThanOrEqual(30);
    expect(cuts[0]![1]).toBeGreaterThan(30);
    for (const [a] of cuts) expect(a).toBeGreaterThan(9);
  });

  test('a quiet call gets none, and never more than three', () => {
    expect(secCuts(rec([{ t: 10, type: 'speak' } as never]))).toEqual([]);
    const busy = secCuts(
      rec(
        Array.from({ length: 20 }, (_, i) => ({ t: 20 + i * 10, type: 'shot', by: 'officer' }) as never),
        400,
      ),
    );
    expect(busy.length).toBe(3);
  });
});
