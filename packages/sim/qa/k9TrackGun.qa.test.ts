import { expect, test } from 'vitest';
import { CALLS, fled, run } from './k9TrackKit';

/** The longest check of runners who hide, on its own so it holds nothing up. */
test('somebody with a surprise gun does not hide, so nobody shoots from a hiding place', () => {
  for (const id of ['fakeQuit', 'secondGun'] as const)
    for (const call of CALLS)
      for (let seed = 1; seed <= 6; seed++) {
        const w = fled(call, seed);
        w.wildcard = { id, tellAt: -1, firedAt: -1, away: 0 };
        run(w, 20, () => w.driver.escaped);
        expect(w.driver.hide, `${call} ${seed}`).toBeUndefined();
      }
});
