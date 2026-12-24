import { expect, it } from 'vitest';
import { POSES } from '../src/render/handPoses';
import { digitsLayout, drawDigits } from '../src/render/handRig';

// A finger was a tube with an open end in the palm: a fist turned it outward and one could look into it.
it('closes every finger at the knuckle, so nobody looks into a bent one', () => {
  for (const left of [false, true]) {
    const { verts, index, nails } = digitsLayout(left);
    const pos = new Float32Array(verts * 3);
    drawDigits(POSES.fist, left ? -1 : 1, pos, new Float32Array(verts * 3));
    // Edges with a triangle on one side only are the rim of a hole.
    const seen = new Set<string>();
    for (let i = 0; i < index.length; i += 3)
      for (let k = 0; k < 3; k++) seen.add(`${index[i + k]}-${index[i + ((k + 1) % 3)]}`);
    const at = (v: number) => [0, 1, 2].map((k) => pos[v * 3 + k]!);
    let widest = 0;
    for (const e of seen) {
      const [a, b] = e.split('-').map(Number) as [number, number];
      if (nails[a] || seen.has(`${b}-${a}`)) continue;
      const [p, q] = [at(a), at(b)];
      widest = Math.max(widest, Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!));
    }
    expect(widest, left ? 'left' : 'right').toBeLessThan(0.001);
  }
});
