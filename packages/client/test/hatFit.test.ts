import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BUILDS, HAIRDOS, HATS, type Hat } from '@ci/shared';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { variantFor } from '../src/render/sculpt';
import { WEAR_KINDS } from '../src/render/carryKit';
import { BAND_MID, coverOf, EDGE_DROP, EDGE_Y, EDGE_Z } from '../src/render/sculpt/hatLine';

/** Eric, Dec 23: hair stuck out through hats, and worn things sank into some bodies. Every kind on everyone. */
const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };

// Node has no canvas: one that takes every stroke and draws nothing.
beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const person = (extra: Partial<HumanColors>) => {
  const v = createHumanView({ ...LOOK, ...extra }, new THREE.Scene());
  v.root.updateMatrixWorld(true);
  return v;
};

/** How many spots of the head (hair included) that the hat should cover have no hat outside them, and how many were looked at. */
function bareSpots(look: Partial<HumanColors> & { hat: Hat }, above = 0.012): [number, number] {
  const v = person(look);
  const hat = v.root.getObjectByName('hat')!;
  const mount = hat.parent!;
  const shell: THREE.Triangle[] = [];
  const toMount = mount.matrixWorld.clone().invert();
  hat.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const to = toMount.clone().multiply(m.matrixWorld);
    const p = g.attributes.position!;
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(to);
    for (let i = 0; i < p.count; i += 3) shell.push(new THREE.Triangle(at(i), at(i + 1), at(i + 2)));
  });
  const band = coverOf(look.hat) === 'band';
  const head = v.head.geometry.attributes.position!;
  const to = toMount.clone().multiply(v.head.matrixWorld);
  const ray = new THREE.Ray();
  const at = new THREE.Vector3();
  const hit = new THREE.Vector3();
  let bare = 0;
  let seen = 0;
  // Every few corners: they are 1 cm apart, and what sticks out is wider than that.
  for (let i = 0; i < head.count; i += 7) {
    at.fromBufferAttribute(head, i).applyMatrix4(to);
    const h = at.y - EDGE_Y - EDGE_DROP * (at.z - EDGE_Z);
    if (band ? Math.abs(h - BAND_MID) > 0.008 : h < above) continue;
    seen++;
    ray.origin.copy(at);
    ray.direction.set(at.x, band ? 0 : Math.max(0, h) * 0.5, at.z).normalize();
    if (!shell.some((t) => ray.intersectTriangle(t.a, t.b, t.c, false, hit))) bare++;
  }
  return [bare, seen];
}

describe('hats', () => {
  it.each(HATS)('%s: no hair comes through, whatever the hairdo', (hat) => {
    const bad: string[] = [];
    for (const sex of ['m', 'f'] as const)
      for (const hairdo of HAIRDOS)
        for (const old of [false, true]) {
          const [bare, seen] = bareSpots({ hat, sex, hairdo, old });
          expect(seen).toBeGreaterThan(10);
          if (bare) bad.push(`${sex} ${hairdo}${old ? ' old' : ''}: ${bare} of ${seen}`);
        }
    expect(bad).toEqual([]);
  });

  it('bend with every kind of big head', () => {
    const done = new Set<string>();
    const bad: string[] = [];
    for (let i = 0; i < 200; i++) {
      const hat = HATS[i % HATS.length]!;
      if (coverOf(hat) === 'band') continue; // the height of a band is not known on a bent head
      const look = {
        big: true,
        hat,
        top: 0x47618a + i * 40,
        hairdo: HAIRDOS[i % HAIRDOS.length]!,
        sex: i % 3 ? ('m' as const) : ('f' as const),
      };
      const key = `${variantFor({ ...LOOK, ...look }).big}`;
      if (done.has(key)) continue;
      done.add(key);
      const [bare, seen] = bareSpots(look, 0.03);
      if (bare > seen * 0.01) bad.push(`${key} ${hat} ${look.hairdo}: ${bare} of ${seen}`);
    }
    expect(done.size).toBeGreaterThan(4);
    expect(bad).toEqual([]);
  });
});

describe('worn things', () => {
  // Not fire, and not what is on a wrist, the face or the head (hats, above).
  const ON_TRUNK = WEAR_KINDS.filter((k) => !/flame|smoulder|wristband|headlamp|fakeBeard/.test(k));
  /** How much of it may be inside: the foot of a collar rests in the shoulders, a gown ends at the arms, a stain is half in the shirt. */
  const REST: Record<string, number> = {
    neckBrace: 0.22,
    headphones: 0.1,
    gownTop: 0.1,
    waistGrip: 0.05,
    dyed: 0.3,
  };
  it.each(ON_TRUNK)('%s lies on every body, not in it', (kind) => {
    const bad: string[] = [];
    for (const sex of ['m', 'f'] as const)
      for (const build of BUILDS) {
        const v = person({ sex, build, hairdo: 'bald' });
        v.carry.wear([kind]);
        v.root.updateMatrixWorld(true);
        const g = v.root.getObjectByName(`wear:${kind}`);
        if (!g) return; // it is part of the leg
        const fit = v.fitOf('spine');
        const back = v.pivots.spine!.matrixWorld.clone().invert();
        const at = new THREE.Vector3();
        let inside = 0;
        let all = 0;
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || (m.material as THREE.Material).transparent) return; // steam
          const p = m.geometry.attributes.position!;
          for (let i = 0; i < p.count; i++) {
            at.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(back);
            if (Math.hypot(at.x, at.z) < 0.08) continue; // the middle of a lid
            all++;
            if (fit.depth(at) < -0.004) inside++;
          }
        });
        if (inside > all * (REST[kind] ?? 0.03)) bad.push(`${sex} ${build}: ${inside} of ${all}`);
      }
    expect(bad).toEqual([]);
  });
});
