import { describe, expect, it } from 'vitest';
import { WaterGrid } from '../src/render/water/waterGrid';

describe('water on the ground', () => {
  it('spreads, stays level and loses none of itself', () => {
    const g = new WaterGrid({ drain: 0 });
    g.place(0, 0);
    g.add(0, 0, 400, 0.3);
    for (let i = 0; i < 900; i++) g.update(1 / 30);
    expect(g.volume()).toBeCloseTo(400, 0);
    expect(g.depthAt(0, 0)).toBeLessThan(0.02);
    expect(g.depthAt(1.5, 0)).toBeGreaterThan(0.003);
    expect(g.depthAt(1.5, 0)).toBeCloseTo(g.depthAt(-1.5, 0), 2);
    expect([...g.depth].every((d) => Number.isFinite(d) && d >= 0)).toBe(true);
  });
  it('runs downhill (a creek bed) and does not go through a wall', () => {
    const g = new WaterGrid({ drain: 0 });
    g.place(
      0,
      0,
      (x) => x * -0.05,
      (x) => x > 3 && x < 3.4,
    );
    for (let i = 0; i < 600; i++) {
      g.add(-4, 0, 3);
      g.update(1 / 30);
    }
    expect(g.depthAt(2.8, 0)).toBeGreaterThan(g.depthAt(-4, 2) + 0.02);
    expect(g.depthAt(4, 0)).toBe(0);
  });
  it('a hose left running for minutes never blows up, then it dries and costs nothing', () => {
    const g = new WaterGrid();
    g.place(0, 0);
    let ms = performance.now();
    for (let i = 0; i < 3600; i++) {
      g.add(Math.sin(i / 9), Math.cos(i / 7), 2);
      if (i % 5 === 0) g.push(Math.sin(i / 9), Math.cos(i / 7), 4);
      g.update(1 / 30);
    }
    ms = (performance.now() - ms) / 3600;
    expect(Math.max(...g.depth)).toBeLessThan(0.4);
    expect(ms).toBeLessThan(2);
    for (let i = 0; i < 30 * 900 && !g.dry; i++) g.update(1 / 30);
    expect(g.dry).toBe(true);
    expect(g.update(1 / 30)).toBe(false);
  });
});
