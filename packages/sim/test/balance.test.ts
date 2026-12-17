import { describe, expect, test } from 'vitest';
import { CATALOG as cat } from './content';
import { balanceCall } from '../src/index';

const inc_ = (id: string) => Object.values(cat.incidents).find((i) => i.id === id)!;

describe('the long-gun balance bot (plan L7)', () => {
  test('a long gun on an ordinary call costs points; the same seed with the pistol does not', () => {
    const inc = inc_('noise-complaint');
    const level = cat.levels[inc.level]!;
    // Seed 1: most seeds show it (1, 2, 5-8 on every version). Seed 3 flipped when on-foot movement
    // got weightier (Dec 17): the bot's pistol run went wrong on its own, as seed 4 used to.
    const pistol = balanceCall(level, inc, { seed: 1 });
    const bag = balanceCall(level, inc, { seed: 1, gun: 'beanbag' });
    expect(pistol.gun).toBeNull();
    expect(bag.warranted).toBe(false);
    expect(bag.raw).toBeLessThan(pistol.raw);
  }, 60_000);

  test('no penalty on a call that warrants one', () => {
    const inc = inc_('barricaded-man');
    const r = balanceCall(cat.levels[inc.level]!, inc, { seed: 3, gun: 'shotgun' });
    expect(r.warranted).toBe(true);
    expect(r.raw).toBeGreaterThan(0);
  }, 60_000);
});
