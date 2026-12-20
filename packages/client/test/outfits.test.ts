import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OUTFITS } from '@ci/shared';
import { createHumanView } from '../src/render/humanView';

const base = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };

describe('outfits and wearables (plan C8)', () => {
  it('every outfit but the plain tee changes the body: sculpted into the trunk or added on', () => {
    const scene = new THREE.Scene();
    const shape = (outfit: (typeof OUTFITS)[number]) => {
      const h = createHumanView({ ...base, outfit }, scene);
      // The shape and the paint (a stained tank top only changes the colours).
      return h.bodyMeshes
        .map((m) => {
          const c = m.geometry.getAttribute('color');
          let sum = 0;
          for (let i = 0; c && i < c.count; i++) sum += c.getX(i) + c.getY(i) * 3 + c.getZ(i) * 7;
          return `${m.geometry.getAttribute('position')?.count ?? 0}:${sum.toFixed(2)}`;
        })
        .join(',');
    };
    const plain = shape('tee');
    for (const outfit of OUTFITS.filter((o) => o !== 'tee')) expect(shape(outfit), outfit).not.toBe(plain);
  });

  it('a hat comes off on a head hit, falls to the ground and goes back on when healed', () => {
    const scene = new THREE.Scene();
    const h = createHumanView({ ...base, outfit: 'jogger', hat: 'cap', glasses: true }, scene);
    h.root.updateMatrixWorld(true);
    expect(h.knockOff(1, 1, 0, 'all')).toBe(true);
    const fallen = scene.children.filter((c) => c !== h.root);
    expect(fallen.length).toBe(2);
    for (let t = 1; t < 4; t += 1 / 30) h.update(t);
    for (const f of fallen) {
      expect(f.position.y).toBeCloseTo(0.03, 2);
      expect(f.position.x).toBeGreaterThan(0.2);
    }
    expect(h.knockOff(5, 1, 0, 'all')).toBe(false); // nothing left to lose
    h.heal();
    expect(scene.children.filter((c) => c !== h.root).length).toBe(0);
  });

  it('a new look with a new build rebuilds the body; the same look does not', () => {
    const scene = new THREE.Scene();
    const h = createHumanView({ ...base, build: 'slim' }, scene);
    const before = h.head;
    h.setLook({ ...base, build: 'slim' });
    expect(h.head).toBe(before);
    h.setLook({ ...base, build: 'heavy', outfit: 'robe' });
    expect(h.head).not.toBe(before);
    expect(h.bodyMeshes.every((m) => m.parent)).toBe(true);
  });
  it("hi-vis is part of the body, so it fits a woman's chest and a wound tears through it", () => {
    const scene = new THREE.Scene();
    const plain = createHumanView({ ...base, sex: 'f', outfit: 'tee' }, scene);
    const her = createHumanView({ ...base, sex: 'f', outfit: 'hivis' }, scene);
    // No flat boards stuck on: the same pieces as a plain tee, the vest is in the sculpt.
    expect(her.bodyMeshes.length).toBe(plain.bodyMeshes.length);
    her.root.updateMatrixWorld(true);
    const a = her.probe('spine', { x: 0.05, y: 0.32, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    const b = plain.probe('spine', { x: 0.05, y: 0.32, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    expect(a.z - b.z).toBeGreaterThan(0.005); // the vest stands on the chest...
    expect(a.z - b.z).toBeLessThan(0.03); // ...and hugs it
    her.carve('spine', a, 0.07, 5);
    expect(her.probe('spine', { x: 0.05, y: 0.32, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!.z).toBeLessThan(
      a.z,
    );
  });
});
