import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createBoomFx, wreckPose } from '../src/render/boomFx';

const wreck = (at: number) =>
  ({ id: 'w', pos: { x: 3, y: 0, z: 4 }, yaw: 0.4, speed: 0, ambulance: true, wreck: at }) as never;
const snap = (root: THREE.Object3D) => {
  const out: number[] = [];
  root.traverse((o) => {
    if (!o.visible) return;
    o.updateMatrix();
    out.push(...o.matrix.elements);
    if (o instanceof THREE.InstancedMesh) out.push(...o.instanceMatrix.array);
  });
  return out;
};

describe('an ambulance blowing up', () => {
  test('looks the same at the same moment, played on, rewound or jumped to', () => {
    const [a, b] = [new THREE.Scene(), new THREE.Scene()];
    const [fa, fb] = [createBoomFx(a), createBoomFx(b)];
    for (let t = 10; t < 13; t += 1 / 30) fa.apply([wreck(10)], t);
    fa.apply([wreck(10)], 11.5);
    fb.apply([wreck(10)], 11.5);
    expect(snap(a)).toEqual(snap(b));
    expect(snap(a).every(Number.isFinite)).toBe(true);
  });

  test('thirty of them, one after the other, add nothing to the scene, and no lights', () => {
    const scene = new THREE.Scene();
    const fx = createBoomFx(scene);
    const count = () => {
      let n = 0;
      scene.traverse((o) => {
        n++;
        expect((o as THREE.Light).isLight).toBeFalsy();
      });
      return n;
    };
    const before = count();
    for (let i = 0; i < 30; i++) {
      for (let k = 0; k < 20; k++) fx.apply([wreck(i * 10)], i * 10 + k);
      expect(fx.shown()).toBe(1);
      fx.apply([], i * 10 + 9);
      expect(fx.shown()).toBe(0);
    }
    expect(count()).toBe(before);
  });

  test('the van goes up, comes down, and stays down', () => {
    expect(wreckPose(0.35).up).toBeGreaterThan(0.8);
    expect(wreckPose(3)).toEqual(wreckPose(30));
    expect(Math.abs(wreckPose(3).up)).toBeLessThan(0.3);
  });
});
