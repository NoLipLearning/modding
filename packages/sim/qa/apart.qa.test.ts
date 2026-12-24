// Two people never stand in the same spot (Eric, Dec 24): passers-by who turn up, and the two medics.
import { describe, expect, it } from 'vitest';
import { chaosBot } from '../src/chaos';
import { createWorld, step, type World } from '../src/index';
import { geometryNow } from '../src/stopCar';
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

describe('letting people by', () => {
  it('patrons on their way out of the bar do not walk through whoever stands in the doorway', () => {
    const through: string[] = [];
    for (const seed of [2, 5, 9]) {
      const w = start('bar-fight', seed);
      const bot = chaosBot(seed);
      for (let i = 0; i < 60 * 30; i++) {
        step(w, bot(w, 0));
        const up = w.civilians.filter((c) => c.state !== 'gone' && c.state !== 'down' && !w.bodies?.[c.id]);
        for (const a of up)
          for (const b of up)
            if (a.path.length && !b.path.length && gap(a.pos, b.pos) < 0.4)
              through.push(`${seed} ${(i / 30).toFixed(1)} s: ${a.id} in ${b.id}`);
      }
    }
    expect(through.length / 30, through.slice(0, 5).join(', ')).toBeLessThan(0.2);
  });
});

describe('nobody stands in the furniture', () => {
  it('they step out of the sofa they were sitting on, and a walk-on never starts in the sink', () => {
    for (const [id, who] of [
      ['free-refill', 'otherMan'],
      ['gamer-welfare', 'roommate'],
      ['case-union-party', null],
    ] as const) {
      const w = start(id, 77);
      const bot = chaosBot(77);
      for (let i = 0; i < 40 * 30; i++) step(w, bot(w, 0));
      for (const c of w.civilians) {
        if (who && c.id !== who) continue;
        if (c.path.length || w.bodies?.[c.id] || c.state === 'gone' || c.pos.y < -1) continue;
        if (c.state === 'idle' && c.stage?.body && c.stage.body !== 'stand') continue;
        const { x, z } = c.pos;
        const s = geometryNow(w).solids.find((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
        expect(s, `${c.id} at ${id}`).toBeUndefined();
      }
    }
  });

  it('and somebody outside the edges of the level stays where the call has them', () => {
    const w = start('noise-complaint', 77);
    const mom = w.civilians.find((c) => c.id === 'mom')!;
    const { x, z } = mom.pos;
    const bot = chaosBot(77);
    for (let i = 0; i < 3; i++) step(w, bot(w, 0));
    expect(Math.hypot(mom.pos.x - x, mom.pos.z - z)).toBeLessThan(0.4);
  });
});
