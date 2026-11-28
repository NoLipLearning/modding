import { describe, expect, test } from 'vitest';
import { createPerfGovernor, FRAME_BUDGET_MS } from '../src/perf';

const feed = (g: ReturnType<typeof createPerfGovernor>, ms: number, seconds: number) => {
  const changes: string[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const q = g.frame(ms);
    if (q) changes.push(q);
  }
  return changes;
};

describe('auto graphics', () => {
  test('slow frames step the preset down one at a time, with a pause between steps', () => {
    const g = createPerfGovernor('high');
    expect(feed(g, 40, 2)).toEqual([]); // needs 2 s over budget
    expect(feed(g, 40, 1)).toEqual(['medium']);
    expect(feed(g, 40, 3)).toEqual([]); // 4 s cooldown
    expect(feed(g, 40, 1)).toEqual(['low']);
    expect(feed(g, 40, 20)).toEqual([]); // nothing below low
  });

  test('fast frames step it back up only after a long calm stretch', () => {
    const g = createPerfGovernor('low');
    expect(feed(g, 6, 7)).toEqual([]);
    expect(feed(g, 6, 6)).toEqual(['medium']);
    expect(feed(g, 6, 13)).toEqual(['high']);
  });

  test('frames on budget never change anything, and one hitch is ignored', () => {
    const g = createPerfGovernor('medium');
    expect(feed(g, FRAME_BUDGET_MS, 30)).toEqual([]);
    expect(g.frame(2000)).toBeNull();
    expect(feed(g, FRAME_BUDGET_MS, 5)).toEqual([]);
    expect(g.quality).toBe('medium');
  });
});
