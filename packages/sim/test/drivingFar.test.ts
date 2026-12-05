import { describe, expect, test } from 'vitest';
import { CATALOG as cat } from './content';
import { createShift, matchingSites, rookieBot, shiftWorld, stepShift } from '../src/index';
import { UNSTICK_AFTER } from '../src/vehicle';

const hood = cat.levels.neighborhood!;
const incs = Object.values(cat.incidents).filter((i) => i.site && !i.case && !i.tutorial);

describe('getting around (plan W12)', () => {
  test('the rookie drives from the station to the farthest place a call can be, with no unstick', () => {
    for (const seed of [1, 2, 4]) {
      const s = createShift(hood, { seed, incidents: incs, length: 900 });
      const bot = rookieBot(seed);
      s.nextCallAt = s.t + 1;
      s.nextOnViewAt = 1e9;
      for (let i = 0; i < 30 * 200 && !s.calls.length; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
      const c = s.calls[0]!;
      // Send it to the call's farthest possible address from the station.
      const inc = incs.find((i) => i.id === c.incidentId)!;
      const o = s.patrol.officers[0]!.pos;
      let far = { d: -1, id: '', at: o };
      for (const site of matchingSites(hood, inc)) {
        const p = site.points?.playerStart ?? hood.points.playerStart;
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        if (d > far.d) far = { d, id: site.id, at: p };
      }
      c.siteId = far.id;
      c.at = { ...far.at };
      let worst = 0;
      for (let i = 0; i < 30 * 400 && c.state !== 'onScene' && c.state !== 'done'; i++) {
        stepShift(s, [bot.input(s, shiftWorld(s))]);
        for (const car of s.patrol.cars) worst = Math.max(worst, car.stuck ?? 0);
      }
      expect(c.state, `seed ${seed}`).toBe('onScene');
      expect(worst, `seed ${seed}: wedged for ${worst.toFixed(1)} s`).toBeLessThan(UNSTICK_AFTER);
      expect(bot.stuck).toEqual([]);
    }
  });
});
