import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BODY_SCALE, HIT_PARTS, POSES } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import { createGore } from '../src/render/gore';
import { createHumanView, type HumanColors, type HumanView } from '../src/render/humanView';

const MAN: HumanColors = { skin: 0x8d5a3b, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };

// Node has no canvas: this one writes down what is painted, and how.
type Stroke = { what: string; mode: string; halo: string };
let ink: Stroke[] = [];
beforeEach(() => {
  ink = [];
  const kept: Record<string, unknown>[] = [];
  let s: Record<string, unknown> = {};
  const g: object = new Proxy(
    {},
    {
      get: (_t, k) => {
        if (k === 'then') return undefined;
        return () => {
          if (k === 'save') kept.push({ ...s });
          if (k === 'restore') s = kept.pop() ?? {};
          if (k === 'fill' || k === 'stroke')
            ink.push({
              what: k,
              mode: String(s.globalCompositeOperation ?? 'source-over'),
              halo: String(s.shadowColor ?? 'transparent'),
            });
          return g;
        };
      },
      set: (_t, k, v) => ((s[String(k)] = v), true),
    },
  );
  const canvas = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });
});
afterEach(() => vi.unstubAllGlobals());

const play = (v: HumanView, from: number, to: number) => {
  for (let t = from; t < to; t += 1 / 30) {
    v.applyPose(POSES.idle);
    v.update(t);
    v.setFace('pain');
  }
};
/** One round into the face from the front, through the game's own gore. */
const shoot = (v: HumanView, x: number, y: number, gun?: 'shotgun' | 'rifle') => {
  const spec = HIT_PARTS[0]!;
  const pivot = v.pivots[spec.pivot]!;
  v.root.updateMatrixWorld(true);
  const p = pivot.localToWorld(new THREE.Vector3(x, y, 0.02 + spec.r).multiplyScalar(v.head.scale.x));
  const at = pivot.worldToLocal(p.clone()).multiplyScalar(BODY_SCALE);
  const hit = {
    kind: 'driver',
    zone: spec.zone,
    part: 0,
    local: { ...at },
    p: { ...p },
    n: { x: 0, y: 0, z: 1 },
  };
  const e = { t: 1, type: 'shot', by: 'officer', weapon: 'pistol', o: { x: p.x, y: p.y, z: p.z + 4 } };
  createGore(new THREE.Scene(), () => 1).applyEvent(
    { ...e, ...(gun ? { gun } : {}), dir: { x: 0, y: 0, z: -1 }, hit } as unknown as SimEvent,
    v,
    true,
  );
};
const person = (look: Partial<HumanColors> = {}) => {
  const v = createHumanView({ ...MAN, ...look }, new THREE.Scene());
  play(v, 0, 1);
  return v;
};
const facePatch = (v: HumanView) =>
  v.head.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh).map((m) => m.geometry);

describe('a wound in a face that goes on moving', () => {
  it.each([
    ['a man', {}],
    ['a woman', { sex: 'f' as const }],
    ['an old man', { old: true }],
    ['a big head', { big: true }],
  ])('leaves the picture whole and rubs the hole out of it: %s', (_who, look) => {
    const v = person(look);
    const before = facePatch(v);
    expect(before.length).toBeGreaterThan(0);
    shoot(v, 0.05, 0.12);
    ink = [];
    play(v, 1, 1.5);
    expect(facePatch(v)).toEqual(before);
    expect(ink.some((s) => s.mode === 'destination-out')).toBe(true);
    v.heal();
    play(v, 2, 2.2);
    ink = [];
    play(v, 2.2, 2.6);
    expect(ink.some((s) => s.mode === 'destination-out')).toBe(false);
  });

  it('one handgun round in the lips leaves a mouth that talks, a shotgun takes it off', () => {
    // The last thing painted: the mouth, over the hole; or the hole, over what was the mouth.
    const last = (gun?: 'shotgun') => {
      const v = person();
      shoot(v, 0, 0.08, gun);
      ink = [];
      play(v, 1, 1.5);
      return ink.at(-1)!.mode;
    };
    expect(last()).toBe('source-over');
    expect(last('shotgun')).toBe('destination-out');
  });

  it('bleeds, in red: no pale halo of the ink on top of it', () => {
    const v = person();
    shoot(v, 0.05, 0.12);
    ink = [];
    play(v, 1, 3);
    const runs = ink.filter((s) => s.mode === 'destination-over');
    expect(runs.length).toBeGreaterThan(0);
    expect(new Set(runs.map((s) => s.halo))).toEqual(new Set(['transparent']));
  });

  it.each(['skiMask', 'cap', 'beanie', 'fireHelmet'] as const)(
    'a %s gets a hole, it does not vanish',
    (hat) => {
      const v = person({ hat: hat as HumanColors['hat'] });
      const worn: THREE.Mesh[] = [];
      v.root.getObjectByName('hat')?.traverse((o) => o instanceof THREE.Mesh && worn.push(o));
      const sizes = worn.map((m) => m.scale.x);
      shoot(v, 0.05, 0.25, 'shotgun');
      play(v, 1, 1.2);
      expect(worn.map((m) => m.scale.x)).toEqual(sizes);
      if (hat === 'skiMask') {
        expect(worn.length).toBeGreaterThan(1);
        // The hole goes in underneath the bend: patched twice, the shader does not build.
        for (const m of worn) {
          const mat = m.material as THREE.Material;
          const s = {
            uniforms: {},
            vertexShader: 'void main() {\n#include <begin_vertex>\n}',
            fragmentShader: '#include <color_fragment>',
          };
          mat.onBeforeCompile(s as never, null as never);
          expect(s.vertexShader.match(/vec3 bendHead\(/g)).toHaveLength(1);
          expect(s.fragmentShader).toContain('uHoles');
        }
      }
    },
  );
});
