import { describe, expect, it } from 'vitest';
import { callDepth } from '@ci/shared';
import { ALL_INCIDENTS } from './content';

// Places-and-calls plan: P1 reported the calls under the depth rules; P7 brought every call up to
// the bar, so now a call under it fails the build.
describe('content depth', () => {
  const rows = ALL_INCIDENTS.filter((i) => !i.tutorial).map((i) => callDepth(i));

  it('measures every call', () => {
    expect(rows.length).toBeGreaterThan(20);
    for (const r of rows) {
      expect(r.endings.length).toBeGreaterThan(0);
      expect(r.lines.length).toBeGreaterThan(0);
    }
  });

  it('every call meets the depth bar', () => {
    const under = rows.filter((r) => r.under.length).map((r) => `${r.id}: ${r.under.join('; ')}`);
    expect(under).toEqual([]);
  });

  it('pins the case mood rule: a case may set its suspect mood', () => {
    const c = rows.find((r) => r.isCase && r.moods.length === 1);
    if (c) expect(c.under.some((u) => u.startsWith('mood'))).toBe(false);
  });
});
