import { describe, expect, it } from 'vitest';
import { CATALOG as cat } from './content';
import { callLooks } from '../src/index';
import { apart, SAME, WALK_ON_WARDROBE, WARDROBE } from '../src/wardrobe';

const calls = Object.values(cat.incidents);

describe('clothes, call by call', () => {
  it('no two people in a call wear the same colour top', () => {
    const same: string[] = [];
    for (const c of calls.filter((x) => !x.real))
      for (let seed = 1; seed <= 25; seed++) {
        const l = callLooks(c, seed);
        const own = l.civilians.filter((_, i) => !WALK_ON_WARDROBE[c.civilians![i]!.id]);
        const all = [l.driver, ...l.extras, ...own];
        all.forEach((a, i) => {
          for (const b of all.slice(0, i)) if (apart(a.top, b.top) < SAME) same.push(`${c.id} ${seed}`);
        });
      }
    expect(same).toEqual([]);
  });

  it('dresses only people who are there, and never the suspect dispatch describes', () => {
    for (const [id, people] of Object.entries(WARDROBE)) {
      const c = calls.find((x) => x.id === id);
      expect(c, id).toBeDefined();
      const there = [
        ...(c!.civilians ?? []).map((p) => p.id),
        ...(c!.roles.extras ?? []).map((_, i) => `extra${i + 1}`),
      ];
      for (const who of Object.keys(people)) expect(there, id).toContain(who);
    }
  });

  it('the Real Calls keep the clothes from their videos', () => {
    for (const c of calls.filter((x) => x.real))
      callLooks(c, 3).civilians.forEach((l, i) => {
        const own = c.civilians![i]!.look;
        if (own) expect(l, c.id).toMatchObject(own);
      });
  });
});
