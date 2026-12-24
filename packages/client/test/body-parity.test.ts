import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import {
  BODY_SCALE,
  DEFAULT_RAGDOLL_STYLE,
  P,
  POSES,
  applyImpulse,
  createRagdoll,
  createRng,
  forwardKinematics,
  ragdollSkeleton,
  stepRagdoll,
  type JointName,
  type Skeleton,
} from '@ci/sim';
import { createHumanView, type HumanView } from '../src/render/humanView';

const COLORS = { skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f };

function check(view: HumanView, skel: Skeleton, rotations: boolean, limp = false) {
  view.root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  for (const [name, obj] of Object.entries(view.pivots) as [JointName, THREE.Object3D][]) {
    obj.matrixWorld.decompose(p, q, s);
    const j = skel[name];
    expect(
      Math.abs(p.x - j.p.x) + Math.abs(p.y - j.p.y) + Math.abs(p.z - j.p.z),
      `${name} position`,
    ).toBeLessThan(1e-6);
    // A limp hand bends at the wrist where it meets the ground (offFloor.ts), so only its place is the sim's.
    if (!rotations || (limp && name.startsWith('hand'))) continue;
    const e = obj.matrixWorld.elements; // column-major: X axis = e[0..2], Y = e[4..6], Z = e[8..10]
    const R = j.R; // row-major, columns are axes
    // The box rig root carries BODY_SCALE, so axes are normalised before comparing rotations.
    const cols = [e[0]!, e[4]!, e[8]!, e[1]!, e[5]!, e[9]!, e[2]!, e[6]!, e[10]!].map((v) => v / BODY_SCALE);
    cols.forEach((v, i) => expect(Math.abs(v - R[i]!), `${name} R[${i}]`).toBeLessThan(1e-6));
  }
}

describe('client body matches the sim skeleton', () => {
  test.each(['idle', 'handsUp', 'prone', 'aim'] as const)(
    'applyPose(%s) puts every joint where forwardKinematics does',
    (name) => {
      const scene = new THREE.Scene();
      const view = createHumanView(COLORS, scene);
      const pos = { x: 1.5, y: 0, z: -2 };
      view.root.position.set(pos.x, pos.y, pos.z);
      view.root.rotation.y = 0.7;
      view.applyPose(POSES[name]);
      check(view, forwardKinematics(POSES[name], pos, 0.7), false);
    },
  );

  test('applySkeleton(animated) matches positions and rotations', () => {
    const view = createHumanView(COLORS, new THREE.Scene());
    const skel = forwardKinematics(POSES.reach, { x: -3, y: 0, z: 7 }, -1.2);
    view.applySkeleton(skel);
    check(view, skel, true);
  });

  test('applySkeleton(ragdoll) matches positions and rotations after the body has fallen', () => {
    const view = createHumanView(COLORS, new THREE.Scene());
    const fk = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0.3);
    const rd = createRagdoll(fk, fk, DEFAULT_RAGDOLL_STYLE);
    applyImpulse(rd, P.neck, { x: 1, y: 0, z: 0.4 }, 6);
    const rng = createRng(2);
    for (let i = 0; i < 30; i++)
      stepRagdoll(rd, 1 / 30, i / 30, [], { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, rng);
    const skel = ragdollSkeleton(rd);
    view.applySkeleton(skel);
    check(view, skel, true, true);
    // and back to an animated pose on the next run
    const again = forwardKinematics(POSES.sit, { x: 2, y: 0, z: 1 }, 0);
    view.applySkeleton(again);
    check(view, again, true);
  });
});
