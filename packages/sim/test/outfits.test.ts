import { describe, expect, test } from 'vitest';
import { BUILDS, OUTFITS } from '@ci/shared';
import { CATALOG as cat } from './content';
import { callLooks, describeWear, rollLook } from '../src/index';

const inc = (id: string) => Object.values(cat.incidents).find((i) => i.id === id)!;

describe('builds, outfits and wearables (plan C8)', () => {
  test('rolled people cover every build and most outfits, with hats and glasses now and then', () => {
    const looks = Array.from({ length: 300 }, (_, i) => rollLook(i * 31 + 5, 'driver'));
    expect(new Set(looks.map((l) => l.build)).size).toBe(BUILDS.length);
    expect(new Set(looks.map((l) => l.outfit)).size).toBeGreaterThanOrEqual(10);
    expect(looks.every((l) => OUTFITS.includes(l.outfit!))).toBe(true);
    expect(looks.some((l) => l.hat)).toBe(true);
    expect(looks.some((l) => l.glasses)).toBe(true);
  });

  test('the same seed always dresses the same person (co-op and the replay agree)', () => {
    expect(rollLook(42, 'civ:a')).toEqual(rollLook(42, 'civ:a'));
  });

  test('a call that names an outfit gets it, and its pinned colour still wins', () => {
    const l = callLooks(inc('shoplifter'), 7).driver;
    expect(l.outfit).toBe('hoodie');
    expect(l.top).toBe(inc('shoplifter').roles.driver.look!.top);
    expect(describeWear(l)).toContain('hoodie');
    const dad = callLooks(inc('case-captains-father'), 3).driver;
    expect(dad).toMatchObject({ outfit: 'cardigan', glasses: true });
    expect(inc('case-captains-father').stage!.people!.driver!.wear).toContain('headlamp');
  });

  test('a call that pins colours but names no outfit is dressed plainly, so dispatch stays right', () => {
    for (let seed = 0; seed < 20; seed++) expect(callLooks(inc('bar-fight'), seed).driver.outfit).toBe('tee');
  });
});
