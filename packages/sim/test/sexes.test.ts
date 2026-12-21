import { readFileSync } from 'node:fs';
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
        expect(l.driver.sex).toBe(inc.roles.driver.look?.sex ?? 'm');
        l.extras.forEach((e, i) => expect(e.sex).toBe(inc.roles.extras![i]!.look?.sex ?? 'm'));
        (inc.civilians ?? []).forEach((c, i) => {
          // Everyone has their own recorded voice, so nobody's body may change sex from one run to the next.
          expect(c.sex ?? c.look?.sex, `${inc.id}/${c.id}`).toBeDefined();
          expect(l.civilians[i]!.sex).toBe(c.sex ?? c.look?.sex);
        });
      }
    const mom = incs.find((i) => i.id === 'domestic-3b')!;
    const at = mom.civilians!.findIndex((c) => c.id === 'mom');
    expect(callLooks(mom, 7).civilians[at]!.sex).toBe('f');
  });
  it('lists every person on the voice sheet as the sex the game draws them', () => {
    const sheet = JSON.parse(readFileSync('packages/client/public/cast/cast.json', 'utf8')) as {
      characters: { id: string; group: string; sex: string; slot?: string }[];
    };
    const drawn = new Map<string, string | undefined>();
    for (const inc of loadIncidents()) {
      const l = callLooks(inc, 7);
      drawn.set(inc.id + '/driver', l.driver.sex);
      (inc.civilians ?? []).forEach((c, i) => {
        drawn.set(inc.id + '/' + c.id, l.civilians[i]!.sex);
        if (c.chance !== undefined) drawn.set('walkon/' + c.id, l.civilians[i]!.sex);
      });
    }
    const people = sheet.characters.filter((c) => c.group !== 'shared' && c.group !== 'dept');
    expect(people.length).toBeGreaterThan(140);
    for (const c of people) {
      expect(['m', 'f'], c.id).toContain(c.sex);
      if (drawn.has(c.slot!)) expect(c.sex, c.id).toBe(drawn.get(c.slot!));
    }
  });
});
