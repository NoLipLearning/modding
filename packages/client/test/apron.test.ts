import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { isCloth } from '../src/render/clothHoles';
import { createHumanView, type HumanColors } from '../src/render/humanView';

/** Seen on the menu film once it was sharp (Dec 25): a knee stuck out through the apron at every step. */
const LOOK: HumanColors = {
  skin: 0x8a5a3c,
  top: 0x3e6a78,
  bottom: 0x3a3a44,
  hair: 0x14110f,
  outfit: 'apron',
};
const [HIP_L, KNEE_L, HIP_R, KNEE_R] = [12, 13, 14, 15];

// Node has no canvas: one that takes every stroke and draws nothing.
beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('an apron', () => {
  it.each(['average', 'heavy', 'stocky'] as const)('hangs in front of a lifted knee (%s)', (build) => {
    const v = createHumanView({ ...LOOK, build }, new THREE.Scene());
    let panel: THREE.Mesh | undefined;
    v.root.traverse((o) => {
      if (o instanceof THREE.Mesh && isCloth(o)) panel = o;
    });
    const w = new THREE.Vector3();
    /** How far the trousers come out in front of the cloth, at worst (metres). */
    const through = (): number => {
      v.root.updateMatrixWorld(true);
      const back = panel!.matrixWorld.clone().invert();
      const pos = panel!.geometry.getAttribute('position');
      const cell = (x: number, y: number) => `${Math.round(x / 0.02)}|${Math.round(y / 0.02)}`;
      const cloth = new Map<string, number>();
      for (let i = 0; i < pos.count; i++) {
        const k = cell(pos.getX(i), pos.getY(i));
        cloth.set(k, Math.max(cloth.get(k) ?? -9, pos.getZ(i)));
      }
      let worst = -9;
      const shin = (o: THREE.Object3D) => o.parent === v.pivots.kneeL || o.parent === v.pivots.kneeR;
      const leg = (o: THREE.Object3D) => {
        if (!(o instanceof THREE.Mesh) || !o.visible) return;
        const n = o.geometry.getAttribute('position').count;
        for (let i = 0; i < n; i++) {
          o.getVertexPosition(i, w);
          if (shin(o) && w.y < -0.222) continue; // the shoe: a toe may peek out under the hem
          w.applyMatrix4(o.matrixWorld).applyMatrix4(back);
          // Below the belt, above the hem.
          const z = w.y < 0.16 && w.y > -0.2 ? cloth.get(cell(w.x, w.y)) : undefined;
          if (z !== undefined) worst = Math.max(worst, w.z - z);
        }
      };
      v.pivots.hipL!.traverse(leg);
      v.pivots.hipR!.traverse(leg);
      return worst;
    };
    for (const [hip, knee] of [
      [HIP_L, KNEE_L],
      [HIP_R, KNEE_R],
    ] as const)
      // prettier-ignore
      for (const [lift, bend] of [[0, 0], [0.3, 0.6], [0.5, 1.1], [0.8, 1.2], [1.2, 1.4]] as const) {
        const p = [...POSES.idle];
        p[hip] = -lift;
        p[knee] = bend;
        v.applyPose(p);
        v.update(0);
        expect(through(), `lifted ${lift}, bent ${bend}`).toBeLessThan(0);
      }
    // Out for a brisk walk, as in the menu film.
    let worst = -9;
    for (let f = 0; f < 60; f++) {
      const t = 100 + f / 24;
      v.root.position.z = 1.8 * (f / 24);
      v.applyLivePose(POSES.idle, { t, x: 0, z: v.root.position.z, yaw: 0, lookAt: null });
      v.update(t);
      worst = Math.max(worst, through());
    }
    expect(worst, 'walking').toBeLessThan(0);
    // And it hangs straight again after.
    v.applyPose(POSES.idle);
    v.update(110);
    const pos = panel!.geometry.getAttribute('position');
    const rest = panel!.geometry.getAttribute('rest');
    for (let i = 0; i < pos.count; i++) expect(Math.abs(pos.getZ(i) - rest.getZ(i))).toBeLessThan(0.02);
  });
});
