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
  test('a long drive to a call gets the briefing and caller updates, and the radio is never quiet for a minute', () => {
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
    expect(call.updates).toBeGreaterThanOrEqual(2);
    // The call's details come on the drive, so the scene does not open with them.
    if (call.brief) expect(s.radio.some((l) => l.text === call.brief)).toBe(true);
    const ts = s.radio.map((l) => l.t).filter((t) => t >= accepted);
    let longest = 0;
    for (let i = 1; i < ts.length; i++) longest = Math.max(longest, ts[i]! - ts[i - 1]!);
    expect(longest).toBeLessThan(60);
  });

  test('the briefing is given on the drive, and the scene does not say it again', () => {
    const hood = CATALOG.levels.neighborhood!;
    const only = incs.filter((i) => i.id === 'drunk-disorderly');
    const s = createShift(hood, { seed: 7, incidents: only, length: 900 });
    for (let i = 0; i < 30 * 200 && s.calls.at(-1)?.state !== 'enRoute'; i++)
      stepShift(s, [{ ...emptyInput(shiftWorld(s)), answer: s.calls.at(-1)?.state === 'offered' }]);
    const call = s.calls.at(-1)!;
    expect(call.brief).toContain(call.address);
    for (let i = 0; i < 30 * 6; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    expect(call.briefed).toBe(true);
    expect(s.radio.filter((l) => l.text === call.brief)).toHaveLength(1);
    // Arrive: the briefing is on the call's record (the incident video opens with it) but marked as heard.
    const o = s.patrol.officers[0]!;
    o.pos.x = call.at.x;
    o.pos.z = call.at.z;
    for (let i = 0; i < 30 * 3; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    const first = shiftWorld(s).events.find((e) => e.type === 'radio');
    expect(first).toMatchObject({ text: call.brief, heard: true });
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
