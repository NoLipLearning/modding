import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cellOf, measureBody, type Part } from '../src/render/bodyShape';
import { createHumanView } from '../src/render/humanView';
import { createNetCloth, NET_SIDE, type Limb } from '../src/render/netCloth';

const LOOK = { skin: 0x6b4226, top: 0xe0b020, bottom: 0x334a66, hair: 0x2a1810 };
const PEOPLE = {
  'a woman with a bun': { ...LOOK, sex: 'f', hairdo: 'bun' },
  'a heavy man in a hat': { ...LOOK, sex: 'm', build: 'heavy', hat: 'cap' },
  'a slim woman': { ...LOOK, sex: 'f', build: 'slim' },
} as const;
const limbs = (h: ReturnType<typeof createHumanView>, parts: Part[]): Limb[] =>
  parts.map((p) => {
    const m = h.pivots[p.joint as 'neck']!.matrixWorld;
    const turn = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().extractRotation(m)).transpose();
    return { a: p.from.clone().applyMatrix4(m), b: p.to.clone().applyMatrix4(m), r: p.most + 0.012, shape: p.map, turn }; // prettier-ignore
  });

describe('a net round somebody', () => {
  for (const [who, look] of Object.entries(PEOPLE))
    it(`goes round the hair and clothes of ${who}, not through them`, () => {
      const h = createHumanView(look as never, new THREE.Scene());
      const parts = measureBody(h.root, h.pivots);
      const all = limbs(h, parts);
      const top = all[0]!.b;
      const net = createNetCloth();
      net.lay(
        (x, z) => new THREE.Vector3(top.x + x * NET_SIDE, top.y + all[0]!.r + 0.05, top.z + z * NET_SIDE),
      );
      for (let k = 0; k < 45; k++) net.step(1 / 30, all, 0, { drawn: Math.min(1, k / 20) });
      // Every spot of the head as it is drawn, hair and all: is there a knot further in, straight behind it?
      const head = parts[0]!;
      const back = h.pivots.neck!.matrixWorld.clone().invert();
      const p = new THREE.Vector3();
      let through = 0;
      let deepest = 0;
      for (let o = 0; o < net.pos.length; o += 3) {
        p.fromArray(net.pos, o).applyMatrix4(back);
        const t = Math.min(1, Math.max(0, (p.y - head.from.y) / (head.to.y - head.from.y)));
        p.y -= head.from.y + (head.to.y - head.from.y) * t;
        const deep = head.map[cellOf(t, p.x, p.y, p.z)]! - p.length() * h.root.scale.y;
        if (deep > 0.02) through++;
        deepest = Math.max(deepest, deep);
      }
      expect(through, `deepest ${deepest.toFixed(3)} m`).toBeLessThanOrEqual(2);
      // And it is on their head, not on the floor round them.
      const high = Math.max(...Array.from({ length: net.pos.length / 3 }, (_, k) => net.pos[k * 3 + 1]!));
      expect(high).toBeGreaterThan(top.y + 0.1);
    });
});
