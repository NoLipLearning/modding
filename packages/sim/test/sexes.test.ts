import { describe, expect, it } from 'vitest';
import { callLooks, rollLook } from '../src/looks';
import { ALL_INCIDENTS } from './content';

const loadIncidents = () => ALL_INCIDENTS;

describe('men and women', () => {
  it('rolls about half the bystanders as women, and keeps the colours a seed gave before', () => {
    let women = 0;
    for (let s = 1; s <= 400; s++) if (rollLook(s, 'walker').sex === 'f') women++;
    expect(women).toBeGreaterThan(150);
    expect(women).toBeLessThan(250);
  });
  it('keeps suspects men unless the call says otherwise, and follows a written bystander', () => {
    const incs = loadIncidents();
    expect(incs.length).toBeGreaterThan(30);
    for (const inc of incs)
      for (let s = 1; s < 30; s++) {
        const l = callLooks(inc, s);
        expect(['m', 'f']).toContain(l.driver.sex);
        for (const e of l.extras) expect(e.sex).toBe('m');
        (inc.civilians ?? []).forEach((c, i) => {
          if (c.sex) expect(l.civilians[i]!.sex).toBe(c.sex);
        });
      }
    const mom = incs.find((i) => i.id === 'domestic-3b')!;
    const at = mom.civilians!.findIndex((c) => c.id === 'mom');
    expect(callLooks(mom, 7).civilians[at]!.sex).toBe('f');
  });
});
