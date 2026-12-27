import { dist2d } from '@ci/shared';
import { expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, POSES, step } from '../src/index';
import { CATALOG } from '../test/content';

/** The one with the drip caught on the bakery's door stood there for 22 seconds, and the stretcher rolled off without them. */
test('the medic with the drip keeps up with the stretcher', () => {
  const inc = CATALOG.incidents.find((x) => x.id === 'case-last-cruller')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', twists: 'none', boom: 0 }); // prettier-ignore
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
  issueCommand(w, 'ems');
  let wheeled = 0;
  let worst = 0;
  for (let i = 0; i < 30 * 120 && w.ems?.phase !== 'gone'; i++) {
    step(w, emptyInput(w));
    if (w.ems?.phase !== 'wheel') continue;
    wheeled++;
    worst = Math.max(worst, dist2d(w.ems.medics[0]!.pos, w.ems.gurney.pos));
  }
  expect(wheeled).toBeGreaterThan(30 * 10);
  expect(worst).toBeLessThan(9);
});
