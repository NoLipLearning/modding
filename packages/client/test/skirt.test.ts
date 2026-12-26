import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { posed, POSES } from '@ci/sim';
import { prebuild } from '../src/render/sculpt/body';
import { createHumanView, type HumanColors } from '../src/render/humanView';

/**
 * Eric, Dec 26: "make sure their clothes and garments look good and dont clip through themselves". The
 * bathrobe and the tail of the fire coat were stiff: legs burst out of them in every seat and every squat.
 */
const LOOK: HumanColors = { skin: 0x8a5a3c, top: 0x3e6a78, bottom: 0x3a3a44, hair: 0x14110f };

// Node has no canvas: one that takes every stroke and draws nothing.
beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const WAYS: Record<string, readonly number[]> = {
  standing: POSES.idle,
  sitting: posed({ body: 'sit', h: 0.45 }, 0.5),
  'in a low seat': POSES.sit,
  squatting: posed({ body: 'squat' }, 0.5),
  running: POSES.run,
  down: POSES.down,
};

describe.each(['robe', 'turnout'] as const)('the skirt of a %s', (outfit) => {
  it.each(['average', 'heavy', 'stocky'] as const)('lies over the legs, never in them (%s)', (build) => {
    const v = createHumanView({ ...LOOK, outfit, build }, new THREE.Scene());
    const [w, l] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const [name, pose] of Object.entries(WAYS)) {
      v.applyPose([...pose]);
      v.update(0);
      v.root.updateMatrixWorld(true);
      const skirts: THREE.Mesh[] = [];
      v.root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.lay) skirts.push(o);
      });
      expect(skirts.length, 'cloth that hangs').toBeGreaterThan(0);
      // Cloth that is inside a leg is where the leg sticks out of it. The leg is about 13 cm thick from the bone.
      const inside: string[] = [];
      for (const m of skirts) {
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          w.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          for (const j of ['hipL', 'hipR', 'kneeL', 'kneeR'] as const) {
            v.pivots[j]!.worldToLocal(l.copy(w));
            if (l.y > -0.06 || l.y < (j.startsWith('hip') ? -0.2 : -0.18)) continue;
            if (Math.hypot(l.x, l.z) < 0.125) inside.push(`${j} ${l.toArray().map((q) => q.toFixed(2))}`);
          }
        }
      }
      // A few spots are squeezed between two thighs that touch: nobody sees those.
      expect(inside.length, `${name}: ${inside.join(' | ')}`).toBeLessThan(35);
    }
  });
});
