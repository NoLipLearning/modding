import { expect, test } from 'vitest';
import { dist2d } from '@ci/shared';
import { createWorld, step } from '../src/index';
import { chaosBot } from '../src/chaos';
import { allSuspects } from '../src/suspects';
import { CATALOG } from '../test/content';

/**
 * On the log's list of known problems (Dec 26): robbers crouched behind cover slid along the floor. They
 * set off while they were still down on the knee, and legs that kneel take no steps.
 */
test.each(['robbery-in-progress', 'bank-heist', 'cartel-shootout'])(
  'nobody slides along on a knee in a shootout: %s',
  (id) => {
    const inc = CATALOG.incidents.find((i) => i.id === id)!;
    let slid = 0;
    let went = 0;
    for (const seed of [1, 2, 3]) {
      const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'fight', twists: 'none' });
      const bot = chaosBot(seed);
      for (let i = 0; i < 30 * 90; i++) {
        const was = allSuspects(w).map((d) => ({ ...d.pos }));
        step(w, bot(w, i));
        allSuspects(w).forEach((d, k) => {
          if (d.ragdoll || d.state !== 'armed' || !was[k]) return;
          const m = dist2d(d.pos, was[k]);
          if (m > 0.6) return;
          went += m;
          if (d.stride || m * 30 < 0.3) return;
          slid += m;
        });
      }
    }
    expect(went, 'metres moved in the fight').toBeGreaterThan(5);
    expect(slid, 'metres slid on a knee').toBeLessThan(0.05);
  },
  40_000,
);
