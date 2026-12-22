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

test('every grip stays inside the palm through draw, kick and rewind', () => {
  const h = createHumanView(look, new THREE.Group());
  for (const pose of [POSES.offLow, POSES.offAim, POSES.aim]) {
    h.applyPose(pose);
    for (const weapon of [1, 2, 3, 4, 1]) {
      for (const t of [1, 1.12, 1.4, 0.1]) {
        h.tools.set(weapon, t === 1.4 ? 1 : 0, t);
        const model = h.gun.children[0]!.children[weapon - 1]!;
        const grip = model.localToWorld(
          weapon === 3 ? new THREE.Vector3(0, -0.08, 0.02) : new THREE.Vector3(0, -0.1, 0.03),
        );
        const palm = h.gun.parent!.getWorldPosition(new THREE.Vector3());
        expect(grip.distanceTo(palm)).toBeLessThan(0.025);
      }
    }
  }
});

test('long gun swaps show only the recorded variant, including after seeking', () => {
  const h = createHumanView(look, new THREE.Group());
  for (const id of ['rifle', 'beanbag', 'shotgun', 'rifle'] as const) {
    h.tools.set(4, 0, 3, true, id);
    const long = h.gun.children[0]!.children[3]!;
    expect(long.children.filter((c) => c.visible).map((c) => c.name)).toEqual([id]);
    expect(h.tools.look().rise).toBe(1);
  }
});

test('knives and phones share the palm attachment through a pose change', () => {
  const h = createHumanView(look, new THREE.Group());
  for (const pose of [POSES.aim, POSES.down, POSES.offLow]) {
    h.applyPose(pose);
    for (const item of [h.knife, h.phone]) {
      expect(item.parent).toBe(h.gun.parent);
      expect(item.parent?.parent).toBe(h.pivots.handR);
      expect(
        item.getWorldPosition(new THREE.Vector3()).distanceTo(h.gun.getWorldPosition(new THREE.Vector3())),
      ).toBeLessThan(0.001);
    }
  }
});
