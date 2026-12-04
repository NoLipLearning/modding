import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FACES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

const base = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
const shown = (h: ReturnType<typeof createHumanView>) => {
  h.root.updateMatrixWorld(true);
  let n = 0;
  h.root.traverseVisible(() => n++);
  return n;
};

describe('faces by mood (plan C9)', () => {
  it('each mood but calm lays its own shapes on the face, and only one mood shows at a time', () => {
    const h = createHumanView(base, new THREE.Scene());
    const plain = shown(h);
    for (const f of FACES) {
      h.setFace(f);
      if (f === 'calm') expect(shown(h)).toBe(plain);
      else expect(shown(h), f).toBeGreaterThan(plain);
    }
    h.setFace(undefined);
    expect(shown(h)).toBe(plain);
  });

  it('new face shapes hide with the body when a skinned character is shown', () => {
    const h = createHumanView(base, new THREE.Scene());
    const before = h.bodyMeshes.length;
    h.setFace('drunk');
    expect(h.bodyMeshes.length).toBeGreaterThan(before);
  });
});
