import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHumanView } from '../src/render/humanView';

/** The K9 got him by the pants: underwear, bare shins, cloth over the shoes. And it can happen every shift. */
const look = { skin: 0xd1a07e, top: 0x4a5a3a, bottom: 0x2a4a8a, hair: 0x3b2618 };
const colorsOf = (h: ReturnType<typeof createHumanView>) => {
  const sums: number[] = [];
  h.root.traverse((o) => {
    const c = (o as THREE.Mesh).geometry?.getAttribute?.('color');
    if (c) sums.push(Array.from(c.array as Float32Array).reduce((a, b) => a + b, 0));
  });
  return sums;
};
const count = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse(() => n++);
  return n;
};

describe('pants down', () => {
  it('changes the legs and nothing else, and thirty times over leaves nothing behind', () => {
    const h = createHumanView(look, new THREE.Scene());
    const before = colorsOf(h),
      size = count(h.root);
    for (let i = 0; i < 30; i++) {
      h.setPants(true);
      h.setPants(true);
      const now = colorsOf(h);
      expect(now.filter((v, k) => v !== before[k])).toHaveLength(5);
      expect(count(h.root)).toBe(size + 4);
      h.setPants(false);
      expect(colorsOf(h)).toEqual(before);
      expect(count(h.root)).toBe(size);
    }
  });
});
