import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FACES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

const base = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
/** The drawn face: the one mesh riding on the head. */
const faceOf = (h: ReturnType<typeof createHumanView>) => {
  const m = h.head.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh);
  expect(m.length).toBe(1);
  return m[0]!;
};

describe('faces by mood (plan C9)', () => {
  it('every mood is its own picture on the one face, and no mood means calm', () => {
    const h = createHumanView(base, new THREE.Scene());
    const face = faceOf(h);
    const calm = face.material;
    const seen = new Set<unknown>();
    for (const f of FACES) {
      h.setFace(f);
      seen.add(face.material);
    }
    expect(seen.size).toBe(FACES.length);
    h.setFace(undefined);
    expect(face.material).toBe(calm);
  });

  it('the face is wrapped on the front of the head, and hides with the body', () => {
    const h = createHumanView(base, new THREE.Scene());
    const face = faceOf(h);
    const pos = face.geometry.getAttribute('position');
    expect(pos.count).toBeGreaterThan(100);
    for (let i = 0; i < pos.count; i++) expect(pos.getZ(i)).toBeGreaterThan(0.03);
    expect(h.bodyMeshes).toContain(face);
  });

  it('a wound on the head takes that part of the face with it, and a new look keeps the face', () => {
    const h = createHumanView(base, new THREE.Scene());
    const whole = faceOf(h).geometry.getAttribute('position').count;
    h.carve('neck', new THREE.Vector3(0.057, 0.186, 0.12), 0.05, 7); // an eye
    h.update(0);
    expect(faceOf(h).geometry.getAttribute('position').count).toBeLessThan(whole);
    h.setLook({ ...base, hair: 0xd8b060, hat: 'cap' });
    expect(faceOf(h).geometry.getAttribute('position').count).toBeGreaterThan(100);
  });
});
