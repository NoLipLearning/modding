import { OUTFITS } from '@ci/shared';
import { rollLook } from '@ci/sim';
import { describe, expect, it } from 'vitest';
import { getBuilt, SEGMENTS, Slot, variantFor } from '../src/render/sculpt';

type Look = Parameters<typeof variantFor>[0];
const seg = (n: string) => SEGMENTS.find((s) => s.name === n)!;
const looks = (sex: 'm' | 'f', n = 300): Look[] =>
  Array.from({ length: n }, (_, i) => ({ ...rollLook(i, 'civ'), sex }));
const slots = (name: string, v: ReturnType<typeof variantFor>) => {
  const m = getBuilt(seg(name), v, 'low').mesh;
  const seen = new Set<number>();
  for (let i = 0; i < m.vertexCount; i++) seen.add(m.slots[i * 3]!);
  return seen;
};
/** Half the width (or the front depth) of a part at a height in its own pivot space. */
const reach = (name: string, v: ReturnType<typeof variantFor>, y: number, axis: 'x' | 'z') => {
  const s = seg(name);
  let out = 0;
  for (let d = 0; d < 0.35; d += 0.001)
    if (s.sample(axis === 'x' ? d : 0, y, axis === 'z' ? d : 0, v) < 0) out = d;
  return out;
};

describe("women's tops and sizes (Eric, Dec 23)", () => {
  it('a crowd of women wears different cuts and comes in three chest sizes', () => {
    const vs = looks('f').map(variantFor);
    const cuts = new Set(vs.map((v) => v.neckline));
    for (const cut of ['v', 'scoop', 'square', 'blouse', 'tank', 'off', undefined] as const)
      expect(cuts.has(cut), String(cut)).toBe(true);
    for (const b of [0, 1, 2]) expect(vs.filter((v) => v.bust === b).length).toBeGreaterThan(30);
    const front = ([0, 1, 2] as const).map((bust) => {
      const v = { ...vs[0]!, wear: undefined, belly: 1 as const, bust };
      let z = 0;
      for (let d = 0; d < 0.35; d += 0.001) if (seg('spine').sample(0.1, 0.3, d, v) < 0) z = d;
      return z;
    });
    expect(front[1]! - front[0]!).toBeGreaterThan(0.01);
    expect(front[2]! - front[1]!).toBeGreaterThan(0.01);
  });

  // Eric, Dec 25: "Why do some of the boobs look so weirdly big shaped again?"
  it('every chest is part of the body: no balls standing off it, wider than it, or with a ledge under them', () => {
    const sample = seg('spine').sample;
    const base = { ...variantFor(looks('f')[0]!), wear: undefined, neckline: undefined };
    const front = (v: ReturnType<typeof variantFor>, x: number, y: number) => {
      let z = 0;
      for (let d = 0; d < 0.35; d += 0.001) if (sample(x, y, d, v) < 0) z = d;
      return z;
    };
    for (const old of [undefined, true])
      for (const belly of [0, 1, 2] as const)
        for (const bust of [0, 1, 2] as const) {
          const v = { ...base, belly, bust, old };
          const flat = { ...v, fem: false };
          const name = `belly ${belly} bust ${bust} ${old ? 'old' : ''}`;
          for (let y = 0.16; y < 0.44; y += 0.01) {
            for (const x of [0, 0.04, 0.08, 0.12, 0.16])
              expect(front(v, x, y) - front(flat, x, y), `${name} stands off`).toBeLessThan(0.085);
            // Never steeper than a slope: a ball has an overhang under it.
            expect(Math.abs(front(v, 0.09, y) - front(v, 0.09, y - 0.01)), `${name} ledge`).toBeLessThan(
              0.016,
            );
            // The cloth spans the middle instead of diving between two balls.
            expect(front(v, 0.09, y) - front(v, 0, y), `${name} gap`).toBeLessThan(0.03);
          }
          let wide = 0;
          for (let y = 0.16; y < 0.4; y += 0.01)
            for (let z = 0; z < 0.25; z += 0.01)
              for (let x = 0.15; x < 0.28; x += 0.002) if (sample(x, y, z, v) < 0) wide = Math.max(wide, x);
          expect(wide, `${name} width`).toBeLessThan(0.216); // the shoulders are 0.212
        }
  });

  it('a cut neckline shows skin, and men keep their collars', () => {
    const base = variantFor({ ...looks('f')[0]!, outfit: 'tee' });
    for (const neckline of ['v', 'scoop', 'square', 'blouse', 'tank', 'off'] as const)
      expect(slots('spine', { ...base, neckline }).has(Slot.skin), neckline).toBe(true);
    for (const l of looks('m', 60)) {
      expect(variantFor(l).neckline).toBeUndefined();
      expect(variantFor(l).bust).toBeUndefined();
    }
  });
});

describe('the waist (Eric, Dec 23: "the blockyness of the waist and belt")', () => {
  const everyone = OUTFITS.flatMap((outfit) =>
    (['m', 'f'] as const).flatMap((sex) =>
      (['slim', 'average', 'heavy'] as const).map((build) =>
        variantFor({ ...looks(sex)[7]!, outfit, build }),
      ),
    ),
  );

  it('a belt shows only on a tucked shirt', () => {
    for (const v of everyone) expect(slots('hips', v).has(Slot.belt), v.wear).toBe(!v.loose);
  });

  it('a tucked shirt runs into the belt without a ledge, and the hips cover the tops of the legs', () => {
    for (const v of everyone) {
      if (v.loose) continue;
      // The trunk is drawn 1.36 wide and the hips 1.5, both 0.08 above the hip pivot at the belt.
      for (const axis of ['x', 'z'] as const) {
        const shirt = reach('spine', { ...v, wear: undefined }, 0.012, axis) * 1.36;
        const belt = reach('hips', { ...v, wear: undefined }, 0.09, axis) * 1.5;
        expect(belt - shirt, `${v.wear} ${axis}`).toBeGreaterThan(0);
        expect(belt - shirt, `${v.wear} ${axis}`).toBeLessThan(0.045);
      }
    }
    for (const v of everyone) {
      const leg = 0.125 + 0.097 * 1.5; // hip joint plus the thigh, as drawn
      expect(Math.abs(reach('hips', v, -0.05, 'x') * 1.5 - leg)).toBeLessThan(0.05);
    }
  });

  it('the root of the neck is flesh, so a chest wound never shows a patch of clean skin', () => {
    const m = getBuilt(seg('neck'), everyone[0]!, 'high').mesh;
    let front = 0;
    for (let i = 0; i < m.vertexCount; i++)
      if (m.position[i * 3 + 1]! < -0.06 && m.position[i * 3 + 2]! > 0) {
        front++;
        expect(m.slots[i * 3]).toBe(Slot.flesh);
      }
    expect(front).toBeGreaterThan(5);
  });

  it('the back of that root is skin, so a head bowed right down shows no red above the collar', () => {
    const m = getBuilt(seg('neck'), everyone[0]!, 'high').mesh;
    let back = 0;
    for (let i = 0; i < m.vertexCount; i++) {
      const [x, y, z] = [m.position[i * 3]!, m.position[i * 3 + 1]!, m.position[i * 3 + 2]!];
      // The root is a thinner one since Dec 24 (long necks, seen from behind).
      if (y > -0.045 || z > -0.012 || Math.hypot(x, z - 0.008) < 0.037) continue;
      back++;
      expect(m.slots[i * 3]).toBe(Slot.skin);
    }
    expect(back).toBeGreaterThan(5);
  });
});

describe('shoes (Eric, Dec 23: "what about the shoes")', () => {
  const v = variantFor(looks('m')[3]!);
  const KINDS = ['sneaker', 'boot', 'dress', 'flat', 'slipper', 'bare'] as const;

  it('every kind stands on the ground, sticks out in front and has a real height', () => {
    for (const shoe of KINDS) {
      const { mesh } = getBuilt(seg('kneeL'), { ...v, shoe }, 'high');
      let low = 9;
      let front = -9;
      let top = -9; // the highest point of the foot in front of the shin
      for (let i = 0; i < mesh.vertexCount; i++) {
        const [y, z] = [mesh.position[i * 3 + 1]!, mesh.position[i * 3 + 2]!];
        low = Math.min(low, y);
        front = Math.max(front, z);
        if (z > 0.09) top = Math.max(top, y);
      }
      expect(Math.abs(low + 0.501), shoe).toBeLessThan(0.008);
      expect(front, shoe).toBeGreaterThan(0.13);
      expect(front, shoe).toBeLessThan(0.22);
      expect(top + 0.501, shoe).toBeGreaterThan(0.09);
      expect(mesh.vertexCount, shoe).toBeLessThan(6000);
    }
  });

  it('shoes suit the outfit, have a sole and laces, and bare feet are all skin', () => {
    const of = (o: Partial<Look>) => variantFor({ ...looks('m')[3]!, vest: undefined, ...o }).shoe;
    expect(of({ outfit: 'tee' })).toBe('sneaker');
    expect(of({ outfit: 'workwear' })).toBe('boot');
    expect(of({ outfit: 'suit' })).toBe('dress');
    expect(of({ outfit: 'robe' })).toBe('slipper');
    expect(of({ outfit: 'suit', barefoot: true })).toBe('bare');
    const worn = slots('kneeL', { ...v, shoe: 'sneaker' });
    for (const s of [Slot.shoe, Slot.sole, Slot.lace]) expect(worn.has(s)).toBe(true);
    const bare = slots('kneeL', { ...v, shoe: 'bare' });
    expect(bare.has(Slot.shoe) || bare.has(Slot.sole)).toBe(false);
    expect(bare.has(Slot.skin)).toBe(true);
  });
});
