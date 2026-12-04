import { describe, expect, it } from 'vitest';
import { callDepth } from '@ci/shared';
import { ALL_INCIDENTS } from './content';

// Places-and-calls plan, step P1: report the calls under the depth rules. Report only for now;
// step P7 brings every call up to the bar and turns this into a failing test.
describe('content depth (report only)', () => {
  const rows = ALL_INCIDENTS.filter((i) => !i.tutorial).map((i) => callDepth(i));

  it('measures every call', () => {
    expect(rows.length).toBeGreaterThan(20);
    for (const r of rows) {
      expect(r.endings.length).toBeGreaterThan(0);
      expect(r.lines.length).toBeGreaterThan(0);
    }
  });

  it('lists the calls under the bar', () => {
    const under = rows.filter((r) => r.under.length);
    if (under.length)
      console.log(
        `${under.length} of ${rows.length} calls under the depth bar:\n${under.map((r) => `  ${r.id}: ${r.under.join('; ')}`).join('\n')}`,
      );
    expect(under.length).toBeLessThanOrEqual(rows.length);
  });

  it('pins the case mood rule: a case may set its suspect mood', () => {
    const c = rows.find((r) => r.isCase && r.moods.length === 1);
    if (c) expect(c.under.some((u) => u.startsWith('mood'))).toBe(false);
  });
});
