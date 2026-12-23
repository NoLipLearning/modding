import { describe, expect, it } from 'vitest';
import { callClock, clockJumps } from '@ci/shared';
import { clockStr } from '@ci/director';

describe('the clock of a call that jumps to later in the day', () => {
  const at = (t: number, jumps = [{ t: 200, clock: '16:08:30' }]) =>
    clockStr(t, false, callClock(jumps, t, '08:52:00'));
  it('runs from the start until the jump, then from the new time', () => {
    expect(at(0)).toBe('8:52:00');
    expect(at(199)).toBe('8:55:19');
    expect(at(200)).toBe('16:08:30');
    expect(at(260)).toBe('16:09:30');
  });
  it("is the call's own when nothing jumps", () => {
    expect(at(60, [])).toBe('8:53:00');
    expect(clockJumps([{ t: 1, type: 'exit' } as never])).toEqual([]);
  });
});
