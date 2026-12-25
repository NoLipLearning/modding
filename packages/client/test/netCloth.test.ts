import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createNetCloth, NET_SIDE, type Limb } from '../src/render/netCloth';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Somebody standing at x: head, trunk, two legs. */
const person = (x: number): Limb[] => [
  { a: V(x, 1.1, 0), b: V(x, 1.28, 0), r: 0.25 },
  { a: V(x, 0.6, 0), b: V(x, 1, 0), r: 0.215 },
  { a: V(x + 0.1, 0.55, 0), b: V(x + 0.1, 0.1, 0), r: 0.13 },
  { a: V(x - 0.1, 0.55, 0), b: V(x - 0.1, 0.1, 0), r: 0.13 },
];
const spread = (c: ReturnType<typeof createNetCloth>) => {
  const xs = Array.from({ length: c.pos.length / 3 }, (_, k) => c.pos[k * 3]!);
  return { min: Math.min(...xs), max: Math.max(...xs), mid: xs.reduce((a, b) => a + b, 0) / xs.length };
};
const top = (c: ReturnType<typeof createNetCloth>) =>
  Math.max(...Array.from({ length: c.pos.length / 3 }, (_, k) => c.pos[k * 3 + 1]!));

describe('the net as cloth', () => {
  it('lies over a head, draws together and goes where they go', () => {
    const c = createNetCloth();
    c.lay((u, v) => V(u * NET_SIDE, 1.75, v * NET_SIDE));
    let x = 0;
    for (let k = 0; k < 90; k++) {
      if (k > 30) x += 0.04;
      c.step(1 / 30, person(x), 0, { drawn: Math.min(1, k / 20) });
      expect(c.pos.every(Number.isFinite)).toBe(true);
    }
    expect(top(c)).toBeGreaterThan(1.4);
    const s = spread(c);
    expect(Math.abs(s.mid - x)).toBeLessThan(0.35);
    expect(s.max - s.min).toBeLessThan(1.7);
  });

  it('comes up in the hands that pull it, and ends in a heap where it is thrown', () => {
    const c = createNetCloth();
    c.lay((u, v) => V(u * NET_SIDE, 0.05, v * NET_SIDE));
    const at = V(0.9, 0.9, 0);
    const [k] = c.grab([at]);
    for (let i = 0; i < 30; i++) c.step(1 / 30, [], 0, { drawn: 0, held: [{ k: k!, at }] });
    expect(new Vector3().fromArray(c.pos, k! * 3).distanceTo(at)).toBeLessThan(0.1);
    const to = V(3, 0, 1);
    c.throwAt(V(3, 3, 1));
    for (let i = 0; i < 60; i++) c.step(1 / 30, [], 0, { drawn: 0.8, heap: Math.min(1, i / 15), to });
    const s = spread(c);
    expect(Math.abs(s.mid - to.x)).toBeLessThan(0.3);
    expect(top(c)).toBeLessThan(0.6);
  });
});
