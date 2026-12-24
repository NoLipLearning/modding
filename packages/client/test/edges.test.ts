import { describe, expect, it } from 'vitest';
import { getBuilt } from '../src/render/sculpt/body';
import { out, SEGMENT_BY_NAME, type SegmentName, type Variant } from '../src/render/sculpt/anatomy';
import { edgeOf } from '../src/render/sculpt/edges';

/**
 * Dec 24: hair, beards and women's necklines met the skin in a chewed, blurred edge. The shader draws the edge
 * where the corners say it is half and half; measured here is how far that is from where it really is.
 */
function worst(name: SegmentName, v: Variant): { off: number; n: number } {
  const seg = SEGMENT_BY_NAME.get(name)!;
  const { mesh, grid } = getBuilt(seg, v, 'high');
  const e = edgeOf(seg, v)!;
  const { position: p, slots, index } = mesh;
  const much = (i: number) => {
    const [a, b, w] = [slots[i * 3]!, slots[i * 3 + 1]!, slots[i * 3 + 2]!];
    if (e.over.has(a) && e.skin.has(b)) return 1 - w;
    return e.skin.has(a) && e.over.has(b) ? w : null;
  };
  const off: number[] = [];
  for (let t = 0; t < index.length; t++) {
    const i = index[t]!;
    const j = index[t % 3 === 2 ? t - 2 : t + 1]!;
    const [a, b] = [much(i), much(j)];
    if (a === null || b === null || a > 0.5 === b > 0.5) continue;
    const k = (0.5 - a) / (b - a);
    const at = [0, 1, 2].map((c) => p[i * 3 + c]! + (p[j * 3 + c]! - p[i * 3 + c]!) * k);
    seg.sample(at[0]!, at[1]!, at[2]!, v);
    off.push(Math.abs(out.over - out.skin) / grid.cell);
  }
  off.sort((x, y) => x - y);
  return { off: off[Math.floor(off.length * 0.95)] ?? 9, n: off.length };
}
const base = { belly: 0, shirt: 0, beard: false } as unknown as Variant;

describe('clean edges', () => {
  for (const hair of ['short', 'long', 'buzz', 'curly', 'set', 'crop', 'bob', 'bun', 'cap'] as const)
    for (const fem of [false, true])
      it(`${hair}${fem ? ', a woman' : ', a man with a beard'}`, () => {
        const r = worst('neck', { ...base, hair, fem, beard: !fem } as Variant);
        expect(r.n).toBeGreaterThan(30);
        expect(r.off).toBeLessThan(0.35); // of a cell: about 4 mm
      });
  for (const neckline of ['v', 'blouse', 'scoop', 'square', 'tank', 'off'] as const)
    it(`a ${neckline} neckline`, () => {
      const r = worst('spine', { ...base, hair: 'long', fem: true, neckline } as Variant);
      expect(r.n).toBeGreaterThan(30);
      expect(r.off).toBeLessThan(0.35);
    });
});
