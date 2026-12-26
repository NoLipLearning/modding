import { describe, expect, test } from 'vitest';
import { STRETCHES, createShift, emptyInput, spikePoints, startPursuit, stepShift } from '../src/index';
import type { Style } from '../src/pursuitStyles';
import { inWorks, needsWorks } from '../src/roadwork';
import { CATALOG } from '../test/content';

/**
 * A chase never comes through a street that is dug up, whatever the runaway is like: over a lawn, through a
 * car park, down the wrong side. Every road is driven once and held against every stretch it is offered with.
 */
const hood = CATALOG.levels.neighborhood!;
const STYLES: Style[] = ['plain', 'hider', 'rammer', 'polite', 'lawn', 'lot', 'wrong'];

describe('a chase keeps clear of the roadworks', () => {
  for (const point of spikePoints(hood)) {
    const open = STRETCHES.filter((s) => !needsWorks(s, point.path));
    test.runIf(open.length)(point.id, () => {
      for (const style of STYLES) {
        const shift = createShift(hood, { seed: 1, incidents: CATALOG.incidents, length: 1200, time: 'day' });
        shift.nextCallAt = shift.nextOnViewAt = shift.nextSightAt = 1e9;
        const w = shift.patrol;
        // Nobody else about: only the chase matters here.
        w.walkers = [];
        w.cars = w.cars.filter((c) => !c.ai);
        startPursuit(w, { point: point.id, seed: 5, countdown: 1, style });
        let ran = 0;
        for (let i = 0; i < 90 * 30 && w.pursuit!.phase !== 'over'; i++) {
          stepShift(shift, [emptyInput(w, 0)]);
          for (const c of w.cars.filter((x) => x.rail !== undefined)) {
            ran++;
            const hit = open.find((s) => inWorks(s, c.pos));
            if (hit) throw new Error(`${style} ${c.id} drives through ${hit.id}`);
          }
        }
        expect(ran, style).toBeGreaterThan(0);
      }
    });
  }
});
