import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import {
  createShift,
  emptyInput,
  EN_ROUTE_LINES,
  EN_ROUTE_UPDATES,
  enRouteLine,
  shiftWorld,
  stepShift,
} from '../src/index';

const incs = Object.values(CATALOG.incidents);

describe('livelier drives', () => {
  test('a long drive to a call gets caller updates, and the radio is never quiet for 30 seconds', () => {
    const hood = CATALOG.levels.neighborhood!;
    const s = createShift(hood, { seed: 7, incidents: incs.filter((i) => i.site), length: 900 });
    // Answer the first offer, then sit still: the longest drive there is.
    let accepted = -1;
    for (let i = 0; i < 30 * 400 && s.t < 400; i++) {
      const c = s.calls.at(-1);
      const answer = accepted < 0 && c?.state === 'offered';
      stepShift(s, [{ ...emptyInput(shiftWorld(s)), answer }]);
      if (answer && s.calls.at(-1)?.state === 'enRoute') accepted = s.t;
      if (accepted >= 0 && s.calls.at(-1)?.state !== 'enRoute') break;
    }
    expect(accepted).toBeGreaterThan(0);
    const call = s.calls.find((c) => c.acceptedAt !== undefined)!;
    expect(call.updates).toBeGreaterThanOrEqual(3);
    expect(s.radio.some((l) => l.text.includes(call.address) && l.text.startsWith('Update'))).toBe(true);
    const ts = s.radio.map((l) => l.t).filter((t) => t >= accepted);
    let longest = 0;
    for (let i = 1; i < ts.length; i++) longest = Math.max(longest, ts[i]! - ts[i - 1]!);
    expect(longest).toBeLessThan(30);
  });

  test('every update fills in the address, and a call never hears the same one twice', () => {
    for (const l of EN_ROUTE_LINES) if (l.startsWith('Update')) expect(l).toContain('{address}');
    for (let n = 0; n < 20; n++) {
      const heard = EN_ROUTE_UPDATES.map((_a, k) => enRouteLine(3, n, k, 'Elm St'));
      expect(new Set(heard).size).toBe(heard.length);
      for (const h of heard) expect(h).not.toContain('{address}');
    }
  });
});
