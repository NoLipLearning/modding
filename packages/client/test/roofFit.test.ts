import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { HAIRDOS, HATS } from '@ci/shared';
import { CAR_ROOF, POSES } from '@ci/sim';
import { SPEC_OF } from '../src/render/carShapes';
import { createHumanView, type HumanColors } from '../src/render/humanView';

/** Dec 24: a man's bun came through his car's roof, and in a sedan so did most other hair. */
const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };
const UNDER = CAR_ROOF - 0.07;

// Node has no canvas: one that takes every stroke and draws nothing.
beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** How high anything drawn on them reaches. */
function top(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  let y = -9;
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const at = m.geometry.attributes.position!;
    for (let i = 0; i < at.count; i += 2)
      y = Math.max(y, p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld).y);
  });
  return y;
}
/** Sitting up, and nodding forward and back. */
const SITS = [0, 0.35, -0.3].map((headX) => POSES.sit.map((v, i) => (i === 4 ? headX : v)));

describe('heads in cars', () => {
  it('every ordinary car has the roof people are fitted under', () => {
    for (const t of ['sedan', 'hatch', 'pickup', 'patrolSuv'] as const)
      expect(SPEC_OF[t].roof).toBeGreaterThanOrEqual(CAR_ROOF);
  });

  it('nobody comes through the roof, whatever is on their head', () => {
    const bad: string[] = [];
    const looks: Partial<HumanColors>[] = [
      ...(['m', 'f'] as const).flatMap((sex) => HAIRDOS.map((hairdo) => ({ sex, hairdo }))),
      ...HATS.map((hat) => ({ hat })),
      ...([0xd9a47c, 0x8a5a3c, 0xc59374] as const).map((skin) => ({ skin, big: true })),
    ];
    for (const look of looks) {
      const v = createHumanView({ ...LOOK, ...look }, new THREE.Scene());
      v.gun.visible = v.phone.visible = v.knife.visible = false;
      for (const pose of SITS) {
        v.root.position.set(0, 0, 0);
        v.applyPose(pose);
        v.fitRoof(1, true);
        const y = top(v.root);
        if (y > UNDER) bad.push(`${JSON.stringify(look)}: ${(y - UNDER).toFixed(3)} m through`);
        // Still looking out of the window, not over the bottom of it (a big head may; a Santa hat is a tall one).
        const least = 'big' in look ? -1 : look.hat === 'santa' ? -0.18 : -0.13;
        expect(v.root.position.y).toBeGreaterThan(least);
      }
    }
    expect(bad).toEqual([]);
  });

  it('they come back up once they are out', () => {
    const v = createHumanView({ ...LOOK, hairdo: 'curly' }, new THREE.Scene());
    const at = (t: number, inCar: boolean) => {
      v.root.position.set(0, 0, 0);
      v.applyPose(POSES.sit);
      v.fitRoof(t, inCar);
      return v.root.position.y;
    };
    const low = at(1, true);
    expect(low).toBeLessThan(-0.03);
    const next = at(1.05, false);
    expect(next).toBeGreaterThan(low);
    expect(next).toBeLessThan(0);
    for (let t = 1.1; t < 1.6; t += 0.05) at(t, false);
    expect(at(1.65, false)).toBeCloseTo(0);
  });
});
