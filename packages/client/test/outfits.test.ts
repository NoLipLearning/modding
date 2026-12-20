import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OUTFITS } from '@ci/shared';
import { createHumanView } from '../src/render/humanView';

const base = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };

describe('outfits and wearables (plan C8)', () => {
  it('every outfit but the plain tee adds its own pieces', () => {
    const scene = new THREE.Scene();
    const plain = createHumanView({ ...base, outfit: 'tee' }, scene).bodyMeshes.length;
    for (const outfit of OUTFITS.filter((o) => o !== 'tee'))
      expect(createHumanView({ ...base, outfit }, scene).bodyMeshes.length, outfit).toBeGreaterThan(plain);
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
  it("a woman's chest pieces hug her (no boards standing off), and a chest wound tears them", () => {
    const scene = new THREE.Scene();
    const flat = createHumanView({ ...base, sex: 'm', outfit: 'hivis' }, scene).bodyMeshes.length;
    const her = createHumanView({ ...base, sex: 'f', outfit: 'hivis' }, scene);
    // The front panel and its stripes are cut into strips that follow the curve of the chest.
    expect(her.bodyMeshes.length).toBeGreaterThan(flat + 6);
    her.root.updateMatrixWorld(true);
    const hit = her.probe('spine', { x: 0.05, y: 0.32, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    expect(hit).toBeTruthy();
    const shown = () => her.bodyMeshes.filter((m) => m.scale.x > 0.01).length;
    const before = shown();
    her.carve('spine', hit, 0.07, 5);
    expect(shown()).toBeLessThan(before); // the hi-vis over the hole is shot off, not floating over it
  });
});
