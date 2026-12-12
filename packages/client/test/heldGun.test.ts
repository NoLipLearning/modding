import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { POSES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

// Dec 12 co-op playtest: "my friend's gun doesn't show" and "a suspect who steals the gun isn't holding it".
const look = { skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f };

describe("a gun in somebody else's hand", () => {
  test('an aimed gun points out of the front of the fist, along the arm, not down into it', () => {
    const h = createHumanView(look, new THREE.Group());
    h.applyPose(POSES.aim);
    h.gun.visible = true;
    h.root.updateMatrixWorld(true);
    const hand = h.pivots.handR!.getWorldPosition(new THREE.Vector3());
    const elbow = h.pivots.elbowR!.getWorldPosition(new THREE.Vector3());
    const arm = hand.clone().sub(elbow).normalize();
    const barrel = new THREE.Vector3(0, 0, -1).applyQuaternion(
      h.gun.getWorldQuaternion(new THREE.Quaternion()),
    );
    expect(barrel.dot(arm)).toBeGreaterThan(0.9);
    // The muzzle is clear of the fist: well past the hand along the arm.
    const muzzle = h.gun.localToWorld(new THREE.Vector3(0, -0.025, -0.13));
    expect(muzzle.clone().sub(hand).dot(arm)).toBeGreaterThan(0.15);
  });

  test("a partner's shotgun or rifle shows a model (it used to show nothing)", () => {
    const h = createHumanView(look, new THREE.Group());
    h.tools.set(4, 0, 1);
    expect(h.tools.look().tool).toBe(4);
    const shown = h.gun.children[0]!.children.filter((c) => c.visible);
    expect(shown.length).toBe(1);
  });
});
