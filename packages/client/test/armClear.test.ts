import { expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { callLooks } from '@ci/sim';
import { contentFolder } from '../../sim/test/content';
import { AWAY } from '../src/render/armClear';
import { SEGMENT_BY_NAME, type Variant } from '../src/render/sculpt/anatomy';
import { variantFor } from '../src/render/sculpt';

/**
 * `armClear.ts` doesn't measure a hand against a head or a chest that is far off: how far it is outside the box the part
 * was made in says enough. That is only right while everybody, in all their clothes, stays inside that box.
 */
test('nobody is nearer than their box says', () => {
  const calls = [
    ...buildCatalog(contentFolder('levels'), contentFolder('incidents')).incidents,
    ...buildCatalog(contentFolder('levels'), contentFolder('real')).incidents,
  ];
  const kinds = new Map<string, ['neck' | 'spine', Variant]>();
  for (const call of calls) {
    const looks = callLooks(call, 7);
    for (const l of [looks.driver, ...looks.civilians, ...looks.extras]) {
      const v = variantFor(l);
      for (const part of ['neck', 'spine'] as const)
        kinds.set(part + SEGMENT_BY_NAME.get(part)!.variantKey(v), [part, v]);
    }
  }
  expect(kinds.size, 'kinds of heads and trunks').toBeGreaterThan(100);
  let seed = 5;
  const dice = () => (seed = (seed * 48271) % 2147483647) / 1073741823.5 - 1;
  for (const [kind, [part, v]] of kinds) {
    const { box, sample } = SEGMENT_BY_NAME.get(part)!;
    let nearest = Infinity;
    for (let i = 0; i < 1500; i++) {
      const [x, y, z] = [dice(), dice(), dice()];
      const out = Math.max(box[0] - x, x - box[1], box[2] - y, y - box[3], box[4] - z, z - box[5]);
      if (out > 0.02) nearest = Math.min(nearest, sample(x, y, z, v) / out);
    }
    expect(nearest, kind).toBeGreaterThan(AWAY);
  }
});
