import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { POSES, tasedPose } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

/** The taser on the body people see: it shakes hard, never lifts off, and is as bad for everybody. */
const look = { skin: 0xc68642, top: 0x336699, bottom: 0x222233, hair: 0x111111 };
const FPS = 60;

function zap(back: boolean, tased: boolean) {
  const h = createHumanView(look, new THREE.Scene());
  const at = new THREE.Vector3();
  const was = new THREE.Vector3();
  const box = new THREE.Box3();
  let [travel, lift, sunk] = [0, 0, 0];
  for (let i = 0; i < FPS * 6; i++) {
    const s = i / FPS - 0.5;
    const on = s >= 0;
    h.applyLivePose(on ? tasedPose(POSES.idle, s, back) : POSES.idle, {
      t: i / FPS,
      x: 0,
      z: 0,
      yaw: 0,
      lookAt: null,
      ...(on && tased ? { tased: s } : {}),
    });
    h.update(i / FPS);
    h.root.updateMatrixWorld(true);
    h.pivots.handL!.getWorldPosition(at);
    if (s > 1.5 && s < 5) travel += at.distanceTo(was);
    was.copy(at);
    if (i % 6) continue;
    box.setFromObject(h.pivots.kneeL!).union(new THREE.Box3().setFromObject(h.pivots.kneeR!));
    if (s > 1.2 && s < 5) sunk = Math.min(sunk, box.setFromObject(h.pivots.neck!, true).min.y);
    if (on && s < 0.5) lift = Math.max(lift, box.min.y);
  }
  return { speed: travel / 3.5, lift, sunk };
}

describe('tased, as drawn', () => {
  test.each([true, false])('shakes hard on the ground and does not hop (backwards: %s)', (back) => {
    const { speed, lift, sunk } = zap(back, true);
    expect(speed).toBeGreaterThan(0.3);
    expect(speed).toBeGreaterThan(20 * zap(back, false).speed);
    expect(lift).toBeLessThan(0.06);
    // Nor does the head go through the floor.
    expect(sunk).toBeGreaterThan(-0.03);
  });
});
