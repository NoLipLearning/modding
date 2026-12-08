import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import { createShift, emptyInput, shiftWorld, stepShift } from '../src/index';
import { FILL_LINES, fillLine, toneOf, toneOptions } from '../src/laughs';

const incs = Object.values(CATALOG.incidents);
const opts = incs.map((inc) => ({ inc }));

describe('a laugh in every shift', () => {
  test('the second call is loud when the first was not, and never dry after dry', () => {
    expect(toneOptions(['wry'], opts).every((o) => toneOf(o.inc) === 'loud')).toBe(true);
    expect(toneOptions(['dry'], opts).some((o) => toneOf(o.inc) === 'dry')).toBe(false);
    expect(toneOptions(['loud', 'dry'], opts).some((o) => toneOf(o.inc) === 'dry')).toBe(false);
    expect(toneOptions(['loud'], opts)).toHaveLength(opts.length);
  });

  test('filler lines all play once before any repeats', () => {
    for (const seed of [1, 2, 99]) {
      const heard = new Set(FILL_LINES.map((_l, k) => fillLine(seed, k)));
      expect(heard.size).toBe(FILL_LINES.length);
    }
  });

  test('on patrol the radio is never quiet for more than 70 seconds (and dispatch does not talk non-stop)', () => {
    const hood = CATALOG.levels.neighborhood!;
    const s = createShift(hood, { seed: 4, incidents: incs.filter((i) => i.site), length: 600 });
    // Never answer: the shift stays on patrol, offers come and go.
    for (let i = 0; i < 30 * 400; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    const ts = s.radio.map((l) => l.t);
    let longest = ts[0] ?? 0;
    for (let i = 1; i < ts.length; i++) longest = Math.max(longest, ts[i]! - ts[i - 1]!);
    expect(longest).toBeLessThan(70);
    expect(s.fills ?? 0).toBeGreaterThan(0);
  });

  test('the last minute and a half of a shift, when no call comes out, is not silent', () => {
    const hood = CATALOG.levels.neighborhood!;
    const s = createShift(hood, { seed: 4, incidents: incs.filter((i) => i.site), length: 300 });
    for (let i = 0; i < 30 * 298 && s.t < 298; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    const ts = [200, ...s.radio.map((l) => l.t).filter((t) => t >= 200), s.t];
    let longest = 0;
    for (let i = 1; i < ts.length; i++) longest = Math.max(longest, ts[i]! - ts[i - 1]!);
    expect(longest).toBeLessThan(70);
  });
});
