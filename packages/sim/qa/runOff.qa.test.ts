import { buildCatalog, dist2d } from '@ci/shared';
import { expect, it } from 'vitest';
import { setState } from '../src/driver/actions';
import { createWorld, emptyInput, step } from '../src/index';
import { contentFolder } from '../test/content';

/**
 * Dec 23: on ten calls in town, a suspect who ran was moved up to 74 metres in one tick, because running
 * without a named place to go was written for one short road. Nobody jumps, and everybody gets away in the end.
 */
it('nobody who runs jumps across the map, on any call', () => {
  const cat = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
  const jumped: string[] = [];
  const stuck: string[] = [];
  for (const inc of cat.incidents) {
    const w = createWorld(cat.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply' });
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    setState(w, 'flee');
    let far = 0;
    for (let i = 0; i < 1500 && w.driver.state === 'flee' && !w.driver.escaped; i++) {
      const was = { ...w.driver.pos };
      step(w, emptyInput(w));
      far = Math.max(far, dist2d(was, w.driver.pos));
    }
    if (far > 1.2) jumped.push(`${inc.id}: ${far.toFixed(1)} m`);
    if (w.driver.state === 'flee' && !w.driver.escaped)
      stuck.push(`${inc.id} ${w.driver.pos.x.toFixed(0)},${w.driver.pos.z.toFixed(0)}`);
  }
  expect(jumped).toEqual([]);
  expect(stuck).toEqual([]);
}, 60_000);
