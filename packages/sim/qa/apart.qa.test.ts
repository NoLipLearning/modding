// Two people never stand in the same spot (Eric, Dec 24): passers-by who turn up, and the two medics.
import { describe, expect, it } from 'vitest';
import { chaosBot } from '../src/chaos';
import { createWorld, step, type World } from '../src/index';
import { CATALOG } from '../test/content';

const start = (id: string, seed: number): World => {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  return createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'random', twists: 'random' });
};
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('standing apart', () => {
  it('everyone at every call starts on their own spot', () => {
    const inside: string[] = [];
    for (const { id } of CATALOG.incidents)
      for (const seed of [3, 12, 77]) {
        const w = start(id, seed);
        const on = w.civilians.filter((c) => c.pos.y > -1);
        on.forEach((a, i) => {
          for (const b of on.slice(i + 1))
            if (gap(a.pos, b.pos) < 0.4) inside.push(`${id} ${seed}: ${a.id} in ${b.id}`);
        });
      }
    expect(inside).toEqual([]);
  });

  it('the medics keep out of each other in a cramped house', () => {
    const w = start('case-the-will', 77);
    const bot = chaosBot(77);
    let together = 0;
    let there = 0;
    for (let i = 0; i < 70 * 30; i++) {
      step(w, bot(w, 0));
      const [a, b] = w.ems?.medics ?? [];
      if (!a || !b || a.gone || b.gone || a.seat || b.seat) continue;
      there++;
      if (gap(a.pos, b.pos) < 0.2) together++;
    }
    expect(there).toBeGreaterThan(300);
    expect(together / 30, 'seconds in the same spot').toBeLessThan(0.5);
  });
});
