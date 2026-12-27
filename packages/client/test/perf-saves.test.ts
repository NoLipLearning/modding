import { describe, expect, test } from 'vitest';
import { createPerfGovernor, createProbe, FRAME_BUDGET_MS, presetFromProbe } from '../src/perf';
import { cleanCustom, drawScales, outputScale, presetKey, QUALITY } from '../src/quality';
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

  test('a machine between two presets settles, instead of going up and down with a stall each time (589)', () => {
    const g = createPerfGovernor('medium');
    let changes = 0;
    // Ten minutes: Medium is easy for it, High is too much.
    for (let t = 0; t < 600;) {
      const ms = g.quality === 'high' ? 24 : 9;
      if (g.frame(ms)) changes++;
      t += ms / 1000;
    }
    expect(changes).toBeLessThanOrEqual(8);
    expect(g.quality).toBe('medium');
  });

  test('stalls now and then are not a slow machine, but a slideshow is', () => {
    const g = createPerfGovernor('high');
    for (let i = 0; i < 1500; i++) expect(g.frame(i % 12 ? 14 : 220)).toBeNull();
    expect(feed(createPerfGovernor('high'), 200, 5)).toEqual(['medium']);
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

  test('the picture is sized to the screen, and browser tests stay at 720p', () => {
    expect(outputScale(720, '')).toBe(1);
    expect(outputScale(1080, '')).toBe(1.5);
    expect(outputScale(1440, '')).toBe(2);
    expect(outputScale(2160, '?test=1')).toBe(1);
    expect(outputScale(720, '?test=1&out=1.5')).toBe(1.5);
    expect(outputScale(720, '?out=7')).toBe(1);
  });

  test('low presets draw as before; high ones fill the canvas and smooth the edges', () => {
    // Low and Medium: the scene below 720p, the bodycam picture at 720p, whatever the screen.
    expect(drawScales(QUALITY.low.renderScale, 1.5)).toEqual({ post: 1, scene: 0.6 });
    expect(drawScales(QUALITY.medium.renderScale, 2)).toEqual({ post: 1, scene: 0.85 });
    // High on a 1080p screen: a 1080p picture from a scene drawn a little bigger.
    expect(drawScales(QUALITY.high.renderScale, 1.5)).toEqual({ post: 1.5, scene: 1.8 });
    // On a 720p screen the extra goes into smoothing, capped so it cannot run away.
    expect(drawScales(QUALITY.ultra.renderScale, 1)).toEqual({ post: 1, scene: 1.5 });
    expect(drawScales(QUALITY.ultra.renderScale, 1.5)).toEqual({ post: 1.5, scene: 2.25 });
  });
});
