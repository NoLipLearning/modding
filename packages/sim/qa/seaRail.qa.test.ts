import { expect, it } from 'vitest';
import { overWater } from '@ci/shared';
import { chaosBot } from '../src/chaos';
import { createWorld, step } from '../src/index';
import { CATALOG } from '../test/content';

/** Nobody climbs over the railing and walks on the sea (it is over a metre down since Dec 24). */
it.each([1, 2, 6])(
  'the officer stays on the pier, seed %i',
  (seed) => {
    const inc = CATALOG.incidents.find((i) => i.id === 'end-of-the-pier')!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'random', twists: 'random' });
    const bot = chaosBot(seed);
    let wet = 0;
    for (let i = 0; i < 60 * 30; i++) {
      step(w, bot(w, 0));
      if (overWater(w.level, w.officer.pos.x, w.officer.pos.z)) wet++;
    }
    expect(wet).toBe(0);
  },
  60000,
);
