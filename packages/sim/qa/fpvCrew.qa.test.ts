import { describe, expect, test } from 'vitest';
import { addOfficer } from '../src/index';
import { pilotBot } from '../test/fpvPilots';
import { shadowed, twoOnCall } from './coopNew';

/** Four officers, four drones: every copy of the call has to see the same chase, to the end of it. */
describe('the drone call with a full crew', () => {
  test.each([1, 2])('seed %i stays the same on every machine, and ends', (seed) => {
    const w = twoOnCall('real-drone-shoplifters', seed);
    addOfficer(w, 'Third');
    addOfficer(w, 'Fourth');
    shadowed(w, 175, (x, k) => (x.fpv!.phase === 'done' ? {} : pilotBot(x, k, seed === 2)), { rebuild: 211 });
    expect(w.fpv!.phase).toBe('done');
    // Everybody got a pass in, and it is on their own name.
    const by = new Set(w.events.filter((e) => e.type === 'fpvSwipe').map((e) => e.oi ?? 0));
    expect([...by].sort()).toEqual([0, 1, 2, 3]);
  });
});
