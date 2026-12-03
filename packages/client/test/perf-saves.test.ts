import { describe, expect, test } from 'vitest';
import { createPerfGovernor, createProbe, FRAME_BUDGET_MS, presetFromProbe } from '../src/perf';
import { cleanCustom, presetKey, QUALITY } from '../src/quality';
import { confirmWindowMs, CONFIRM_MS } from '../src/ui/saveTools';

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

describe('auto graphics start', () => {
  test('a fast frame starts High, a slow one Low, software rendering always Low', () => {
    expect(presetFromProbe(3)).toBe('high');
    expect(presetFromProbe(9)).toBe('medium');
    expect(presetFromProbe(30)).toBe('low');
    expect(presetFromProbe(1, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))')).toBe('low');
    expect(presetFromProbe(1, 'llvmpipe (LLVM 15)')).toBe('low');
  });

  test('the probe answers once, with the median after the warm-up, ignoring one stall', () => {
    const p = createProbe(5, 2);
    const got = [100, 100, 4, 4, 900, 4, 5].map((ms) => p.feed(ms));
    expect(got.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(got[6]).toBe(4);
    expect(p.feed(4)).toBeNull();
    expect(p.done).toBe(true);
  });

  test('Ultra is a fixed choice: the ladder takes it back to High', () => {
    const g = createPerfGovernor('medium');
    g.reset('ultra');
    expect(g.quality).toBe('high');
  });
});

describe('graphics presets and custom mix', () => {
  test('every preset steps up in cost', () => {
    const order = [QUALITY.low, QUALITY.medium, QUALITY.high, QUALITY.ultra];
    for (let i = 1; i < order.length; i++) {
      expect(order[i]!.renderScale).toBeGreaterThanOrEqual(order[i - 1]!.renderScale);
      expect(order[i]!.shadowMap).toBeGreaterThanOrEqual(order[i - 1]!.shadowMap);
    }
    expect(new Set(order.map(presetKey)).size).toBe(4);
  });

  test('a stored custom mix is snapped to the listed choices; junk falls back to High', () => {
    expect(
      cleanCustom({ renderScale: 0.8, shadows: false, shadowMap: 3000, bloom: false, sculpt: 'low' }),
    ).toEqual({ renderScale: 0.85, shadows: false, shadowMap: 2048, bloom: false, sculpt: 'low' });
    expect(cleanCustom('nope')).toEqual(QUALITY.high);
    expect(cleanCustom({ renderScale: 'x', sculpt: 4 })).toEqual(QUALITY.high);
  });
});

describe('confirm window', () => {
  test('players get six seconds; a test page holds it open', () => {
    expect(confirmWindowMs('')).toBe(CONFIRM_MS);
    expect(confirmWindowMs('?dev')).toBe(CONFIRM_MS);
    expect(confirmWindowMs('?test=1')).toBeGreaterThan(60_000);
  });
});
