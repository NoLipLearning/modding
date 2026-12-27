import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { hasShapes } from '../src/render/sculpt/body';
import { swell } from '../src/render/swell';

/** The grill call's powder (Eric, Dec 23): everybody gets a big head, and gets their own one back after. */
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

/** Every shape on the body: where it hangs, its size and its points. */
const shapes = (root: THREE.Object3D) => {
  root.updateMatrixWorld(true);
  const out: string[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const box = new THREE.Box3().setFromBufferAttribute(
      m.geometry.attributes.position as THREE.BufferAttribute,
    );
    const s = box.applyMatrix4(m.matrixWorld).getSize(new THREE.Vector3());
    out.push([m.geometry.attributes.position!.count, ...s.toArray().map((x) => x.toFixed(3))].join(' '));
  });
  return out.sort();
};
const headSize = (v: ReturnType<typeof createHumanView>) => {
  v.root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(v.pivots.neck!).getSize(new THREE.Vector3()).x;
};
const person = (extra: Partial<HumanColors> = {}) => {
  const scene = new THREE.Scene();
  const v = createHumanView({ ...LOOK, ...extra }, scene);
  v.applyPose(POSES.idle);
  v.update(0);
  return { v, scene };
};

describe('the big heads of the grill call', () => {
  it('swell every head, and put exactly the same person back after', () => {
    for (const extra of [
      {},
      { hat: 'cap', glasses: true },
      { sex: 'f', hairdo: 'bun' },
      { sex: 'f', outfit: 'robe' },
      { build: 'heavy', outfit: 'apron' },
    ] as Partial<HumanColors>[]) {
      const { v } = person(extra);
      const before = shapes(v.root);
      const size = headSize(v);
      v.setBig(true);
      expect(headSize(v), JSON.stringify(extra)).toBeGreaterThan(size * 1.25);
      v.setBig(false);
      expect(shapes(v.root), JSON.stringify(extra)).toEqual(before);
    }
  });

  it('do not pile up shapes over thirty trips', () => {
    const { v, scene } = person({ hat: 'cap' });
    const freed = new Set<THREE.BufferGeometry>();
    const live = () => {
      const all = new Set<THREE.BufferGeometry>();
      scene.traverse((o) => (o as THREE.Mesh).isMesh && all.add((o as THREE.Mesh).geometry));
      return all;
    };
    // A big head bends each part of its hat, so parts that share a shape stop sharing it until it is over.
    v.setBig(true);
    const bigCount = live().size;
    v.setBig(false);
    const count = live().size;
    expect(bigCount - count).toBeLessThan(4);
    for (let i = 0; i < 30; i++) {
      const old = [...v.bodyMeshes].map((m) => m.geometry);
      old.forEach((g) => g.addEventListener('dispose', () => freed.add(g)));
      v.setBig(i % 2 === 0);
      expect(live().size).toBe(i % 2 === 0 ? bigCount : count);
    }
    expect(freed.size).toBeGreaterThan(100);
  });

  it('a new look for the next call is never a big head', () => {
    const { v } = person();
    const size = headSize(v);
    v.setBig(true);
    v.setLook(LOOK);
    expect(headSize(v)).toBeCloseTo(size, 3);
  });

  it('a bow tie shot off him stays off when his head changes, and comes back the right size', () => {
    const { v } = person({ build: 'heavy', outfit: 'bartender' });
    const pristine = shapes(v.root);
    const tie = () => {
      const box = new THREE.Vector3();
      v.root.updateMatrixWorld(true);
      return Math.max(
        0,
        ...v.pivots
          .spine!.children.filter((o) => (o as THREE.Mesh).geometry?.type === 'BoxGeometry')
          .map((o) => new THREE.Box3().setFromObject(o).getSize(box).y),
      );
    };
    expect(tie()).toBeGreaterThan(0.02);
    v.setBig(true);
    v.carve('spine', { x: 0, y: 0.57, z: 0.17 }, 0.08, 7);
    expect(tie()).toBeLessThan(0.005);
    v.setBig(false);
    expect(tie()).toBeLessThan(0.005);
    v.setBig(true);
    expect(tie()).toBeLessThan(0.005);
    v.setBig(false);
    v.heal();
    expect(shapes(v.root)).toEqual(pristine);
  });

  it('come one after another, so that the powder never freezes the picture', () => {
    const looks = [0x101010, 0x8a5a2b, 0xd8b070].map((hair, i): HumanColors => ({
      ...LOOK,
      hair,
      hairdo: (['short', 'bun', 'long'] as HumanColors['hairdo'][])[i],
      old: i === 2 || undefined,
    }));
    const people = looks.map((l) => createHumanView(l, new THREE.Group()));
    const away = createHumanView({ ...LOOK, top: 0x777777 }, new THREE.Group());
    away.root.visible = false;
    let pictures = 0;
    for (; people.some((h) => !h.look().big); pictures++) {
      expect(pictures).toBeLessThan(60);
      const ready = () => people.filter((h) => hasShapes({ ...h.look(), big: true })).length;
      const before = ready();
      swell([...people, null, away], true);
      expect(ready() - before).toBeLessThan(2);
      if (!pictures) expect(people.some((h) => h.look().big)).toBe(false);
    }
    expect(pictures).toBeGreaterThan(1);
    expect(away.look().big).toBeFalsy();
    swell([...people, away], false);
    expect(people.every((h) => !h.look().big)).toBe(true);
  });
});
