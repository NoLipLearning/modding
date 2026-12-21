import { describe, expect, it } from 'vitest';
import { CAST, CAST_LINES, castFor, dressAs } from '../src/cast';
import { rollLook } from '../src/looks';

describe('comic cast', () => {
  it('any skin can roll as any type, and dressing keeps skin and hair', () => {
    const seen = new Map<string, Set<number>>();
    for (let seed = 1; seed < 4000; seed++) {
      const t = castFor(seed, 'driver');
      if (!t) continue;
      const look = rollLook(seed, 'driver');
      const d = dressAs(look, t, seed, 'driver');
      expect(d.skin).toBe(look.skin);
      expect(d.hair).toBe(look.hair);
      expect(d.outfit).toBe(t.wear.outfit);
      if (!seen.has(t.id)) seen.set(t.id, new Set());
      seen.get(t.id)!.add(look.skin);
    }
    // Every type but the grandmother: rolled suspects are men with men's voices (she is in the horde).
    expect([...seen.keys()].sort()).toEqual(
      CAST.filter((t) => t.sex !== 'f')
        .map((t) => t.id)
        .sort(),
    );
    // Every type turns up with light and deep skin alike.
    for (const skins of seen.values()) expect(skins.size).toBeGreaterThanOrEqual(10);
  });

  it('the suspect is cast about 40% of the time; horde slots always, in a mix', () => {
    let n = 0;
    for (let s = 0; s < 2000; s++) if (castFor(s, 'driver')) n++;
    expect(n / 2000).toBeGreaterThan(0.33);
    expect(n / 2000).toBeLessThan(0.47);
    const wave = new Set(Array.from({ length: 8 }, (_, i) => castFor(7, `h${i}`)!.id));
    expect(wave.size).toBe(8);
    expect(castFor(7, 'bob')).toBeNull();
  });

  it('every line is short enough to shout', () => {
    for (const l of CAST_LINES) expect(l.length).toBeLessThan(50);
  });
});
