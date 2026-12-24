import { describe, expect, test } from 'vitest';

import { setState } from '../src/driver/actions';
import { P } from '../src/ragdoll/body';
import { DOING, HAPPENS, him, run, type Setup } from './pairs';

/**
 * One thing happening on top of another (Dec 24). `tools/pairs.ts` tries every pair; the ones that
 * went wrong are kept here so they can't come back.
 */
const at = (s: Setup, k: number) => {
  const r = him(s).ragdoll!.pos;
  return { x: r[k * 3]!, y: r[k * 3 + 1]!, z: r[k * 3 + 2]! };
};

describe('hit in the seat, or halfway out of the car: he falls out of it, limp', () => {
  // Seconds into getting out (0: still behind the wheel, where only a round reaches him).
  test.each([
    [0, 'shot dead', 'down'],
    [0, 'shot in the leg', 'prone'],
    [0.3, 'shot dead', 'down'],
    [1.1, 'shot in the leg', 'prone'],
    [1.1, 'taser', 'tased'],
    [1.5, 'beanbag', 'tased'],
  ])('%s s out, %s', (wait, what, state) => {
    const s = DOING['sitting in his car']!();
    const seat = { ...s.w.driver.pos };
    if (wait) {
      setState(s.w, 'exiting');
      run(s.w, wait);
    }
    HAPPENS[what]!(s);
    expect(him(s).state).toBe(state);
    run(s.w, 3);
    expect(him(s).ragdoll, 'stiff as a board').not.toBeNull();
    // His hips are out beside the car (its side is half a metre from the middle of the seat).
    const hips = at(s, P.pelvis);
    expect(Math.hypot(hips.x - seat.x, hips.z - seat.z)).toBeGreaterThan(0.5);
    expect(hips.y).toBeLessThan(0.6);
  });
});
