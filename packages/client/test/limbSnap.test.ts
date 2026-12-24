import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { POSES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

/** What tools/motion (the motion watchdog) found in whole calls, made small: limbs that turn faster than a body can. */
const look = { skin: 0xc68642, top: 0x336699, bottom: 0x222233, hair: 0x111111 };
const dt = 1 / 60;

/** Radians a second no thigh turns on its own: a flat out sprint here is 33, and the whipping leg was 90. */
const THIGH = 38;

describe('getting up to a run', () => {
  // Every runner's thigh whipped out sideways, or up past the hip, for a picture or two of each stride.
  it('never throws a leg out sideways, from any crouch, however quickly he sets off', () => {
    const worst = { v: 0, how: '' };
    for (const hips of [0.83, 0.9, 0.97])
      for (const lean of [0, 0.3])
        for (const hard of [4, 9, 20])
          for (const top of [2.6, 3.4, 5.5])
            for (const turned of [0, 0.9]) {
              const h = createHumanView(look, new THREE.Scene());
              const pose = POSES.idle.slice();
              pose[0] = hips;
              pose[2] = lean;
              let [z, speed] = [0, 0];
              const was = [new THREE.Vector3(), new THREE.Vector3()];
              const now = new THREE.Vector3();
              for (let i = 0; i < 90; i++) {
                const t = i * dt;
                if (t > 0.4) speed = Math.min(top, speed + hard * dt);
                z += speed * dt;
                const yaw = turned * Math.min(1, Math.max(0, (t - 0.4) * 4));
                h.root.position.set(z * Math.sin(yaw), 0, z * Math.cos(yaw));
                h.root.rotation.set(0, yaw, 0);
                h.applyLivePose(pose, { t, x: h.root.position.x, z: h.root.position.z, yaw, lookAt: null });
                h.root.updateMatrixWorld(true);
                (['L', 'R'] as const).forEach((s, k) => {
                  const hip = h.pivots[`hip${s}`]!.getWorldPosition(new THREE.Vector3());
                  h.pivots[`knee${s}`]!.getWorldPosition(now).sub(hip).normalize();
                  const v = now.angleTo(was[k]!) / dt;
                  if (i > 2 && v > worst.v)
                    Object.assign(worst, {
                      v,
                      how: `${s} at ${t.toFixed(2)}: ${JSON.stringify({ hips, lean, hard, top, turned })}`,
                    });
                  was[k]!.copy(now);
                });
              }
            }
    expect(worst.v, worst.how).toBeLessThan(THIGH);
  }, 30_000);
});
