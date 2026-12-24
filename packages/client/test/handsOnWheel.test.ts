import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { POSES } from '@ci/sim';
import { lookFrom } from '../src/render/faceRig';
import { createHumanView } from '../src/render/humanView';
import { WHEEL } from '../src/render/civilianTrim';

/**
 * Eric, Dec 24: "Make sure objects and anything hands interact with is resized to fit these new hands".
 * The rim ran through the palms, and both hands met behind the wheel. Nine and three, fingers round the rim.
 */
const [R, TUBE, TILT] = [0.17, 0.018, 0.42];
/** The seat of an ordinary car is 15 cm ahead of its middle. The cruiser's wheel is as far from its own seat. */
const MIDDLE = new THREE.Vector3(0, WHEEL.y, WHEEL.z - 0.15);
const toWheel = new THREE.Matrix4().makeRotationX(TILT).setPosition(MIDDLE).invert();

describe.each(['m', 'f'] as const)('hands on the wheel (%s)', (sex) => {
  it('close round the rim on either side, and the rim does not go through them', () => {
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 1.4, 3);
    cam.updateMatrixWorld();
    lookFrom(cam);
    const v = createHumanView({ skin: 1, top: 2, bottom: 3, hair: 4, sex }, new THREE.Scene());
    for (let i = 0; i < 20; i++) {
      v.root.position.set(0, 0, 0);
      const live = { t: i / 30, x: 0, z: 0, yaw: 0, face: 'calm', voice: 0, lookAt: null };
      v.applyLivePose([...POSES.sit], live as never);
      v.fitRoof(i / 30, true);
      v.update(i / 30);
    }
    v.root.updateMatrixWorld(true);
    for (const [s, side] of [
      ['L', 1],
      ['R', -1],
    ] as const) {
      const m = v.pivots[`hand${s}`]!.children.find((o) => o.name === `fingers${s}`) as THREE.Mesh;
      const pos = m.geometry.getAttribute('position');
      const p = new THREE.Vector3();
      const round = new Set<number>();
      let deepest = 0;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(toWheel);
        const out = Math.hypot(p.x, p.y) - R;
        const d = Math.hypot(out, p.z);
        deepest = Math.max(deepest, TUBE - d);
        // Which way round the rim it is, in eighths. At nine and three, near enough.
        if (d < TUBE + 0.03 && Math.abs(Math.atan2(p.y, p.x * side)) < 0.6)
          round.add(Math.floor(((Math.atan2(p.z, out) + Math.PI) / (2 * Math.PI)) * 7.999));
      }
      expect(round.size, `${s}: sides of the rim with hand on them`).toBeGreaterThan(5);
      expect(deepest, `${s}: the middle of the rim in the flesh`).toBeLessThan(TUBE);
    }
  });
});
