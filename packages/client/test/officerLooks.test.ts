import { MAX_OFFICERS } from '@ci/sim';
import { describe, expect, it } from 'vitest';
import { OFFICER_LOOKS, officerLook } from '../src/render/officerLooks';

describe('officers in co-op', () => {
  it('has another look for every seat, told apart by outline and not only by colour', () => {
    expect(OFFICER_LOOKS).toHaveLength(MAX_OFFICERS);
    const outline = OFFICER_LOOKS.map((l) => [l.build, l.hat, l.hairdo, l.glasses].join());
    expect(new Set(outline).size).toBe(MAX_OFFICERS);
    expect(new Set(OFFICER_LOOKS.map((l) => l.skin)).size).toBe(MAX_OFFICERS);
  });
  it('keeps them all men in police gear (Eric, Dec 24)', () => {
    for (const l of OFFICER_LOOKS) {
      expect(l.sex ?? 'm').toBe('m');
      expect(l.vest && l.gloves).toBe(true);
    }
  });
  it('gives somebody who only watches a look too', () => {
    expect(officerLook(-1)).toBe(OFFICER_LOOKS[0]);
  });
});
