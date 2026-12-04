import * as THREE from 'three';
import {
  HAND_SHAPES,
  handGeometry,
  handMaterial,
  paintHand,
  type HandLook,
  type HandShape,
} from './handSculpt';
import { Bag, GRIP, gripSpace, mats, v } from './weaponModels';

/**
 * The officer's first-person hands on the tools: where each sculpted hand sits on the pistol, taser
 * and spray can, the left hand joining and leaving, and the sleeves running back out of view.
 */

export type Hands = {
  group: THREE.Group;
  /**
   * Fits the hands to a tool (1 pistol, 2 taser, 3 pepper spray). `join` 0..1 is how far the left
   * hand has come up to support the pistol. During a reload the left hand instead carries the fresh
   * magazine: `carry` is the magazine's floor plate in gun space, `carryW` 0..1 how much it holds it.
   */
  pose(tool: number, join: number, carry?: THREE.Vector3, carryW?: number): void;
  /** Skin and glove colours. */
  setLook(look: HandLook): void;
  triangles: number;
};

/** A rotation that takes hand space (x thumb side, y fingers, z palm) to these three directions. */
const frame = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
const TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(GRIP.tilt, 0, 0));
const euler = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

type Place = { pos: THREE.Vector3; quat: THREE.Quaternion };
/** Right hand on a grip: thumb side up, fingers forward, palm against the right of the grip. */
const RIGHT_GRIP: Place = {
  pos: gripSpace(0.0285, 0.003, 0.06),
  quat: TILT.clone()
    .multiply(frame(v(0, 1, 0), v(0, 0, -1), v(-1, 0, 0)))
    .multiply(euler(0, 0, 0)),
};
/** Right hand round the spray can. */
const RIGHT_CAN: Place = {
  pos: gripSpace(0.041, -0.012, 0.075),
  quat: TILT.clone().multiply(frame(v(0, 1, 0), v(0, 0, -1), v(-1, 0, 0))),
};
/** Left hand wrapped over the right hand's fingers, a little lower and canted forward. */
const LEFT_JOINED: Place = {
  pos: gripSpace(-0.05, -0.012, 0.05),
  quat: TILT.clone()
    .multiply(frame(v(0, -1, 0), v(0, 0, -1), v(1, 0, 0)))
    .multiply(euler(-0.28, 0, 0)),
};
/** Where the left hand waits, below and left of the view, before it comes up. */
const LEFT_AWAY: Place = {
  pos: v(-0.2, -0.26, 0.16),
  quat: LEFT_JOINED.quat.clone().multiply(euler(0.5, 0.5, 0.3)),
};

/** Left hand cupped under a fresh magazine: palm up, fingers toward the gun, wrist off to the left. */
const LEFT_CARRY = {
  offset: v(-0.062, -0.03, 0.006),
  quat: TILT.clone()
    .multiply(frame(v(0, 0, 1), v(1, 0, 0), v(0, 1, 0)))
    .multiply(euler(0, 0, 0.25)),
};

/** Where each hand sits on each tool, in the tool's own space (for tests). */
export const HAND_PLACES = { rightGrip: RIGHT_GRIP, rightCan: RIGHT_CAN, leftJoined: LEFT_JOINED };

/** The officer's hands, sculpted, in the grips the three tools need. */
export function buildHands(): Hands {
  const M = mats();
  const group = new THREE.Group();
  const mat = handMaterial();
  let triangles = 0;
  const hand = (shape: HandShape, left: boolean): THREE.Mesh => {
    const mesh = new THREE.Mesh(handGeometry(shape, left), mat);
    mesh.frustumCulled = false;
    triangles += mesh.geometry.index!.count / 3;
    return mesh;
  };
  /** A cuff and a sleeve running back from the wrist toward the elbow. */
  const arm = (): THREE.Group => {
    const g = new THREE.Group();
    new Bag()
      .limb(M.cuff, v(0, -0.024, 0), v(0, -0.058, 0), 0.033)
      .limb(M.sleeve, v(0, -0.058, 0), v(0, -0.4, 0), 0.038)
      .build(g);
    return g;
  };
  // The forearms run back, down and out of the bottom corners of the view, whatever the wrist does.
  const DOWN = v(0, -1, 0);
  const inv = new THREE.Quaternion();
  const aimArm = (a: THREE.Group, handQuat: THREE.Quaternion, toElbow: THREE.Vector3): void => {
    a.quaternion.setFromUnitVectors(DOWN, toElbow).premultiply(inv.copy(handQuat).invert());
  };
  const R_ELBOW = v(0.2, -0.24, 0.34).normalize();
  const L_ELBOW = v(-0.24, -0.22, 0.34).normalize();
  const right = new THREE.Group();
  const grip = hand(HAND_SHAPES.gripRight, false);
  const can = hand(HAND_SHAPES.can, false);
  const rArm = arm();
  right.add(grip, can, rArm);
  const left = new THREE.Group();
  const lArm = arm();
  left.add(hand(HAND_SHAPES.supportLeft, true), lArm);
  group.add(right, left);
  const meshes = [grip, can, left.children[0] as THREE.Mesh];
  const carryAt = new THREE.Vector3();
  return {
    group,
    pose(tool, join, carry, carryW = 0) {
      const place = tool === 3 ? RIGHT_CAN : RIGHT_GRIP;
      right.position.copy(place.pos);
      right.quaternion.copy(place.quat);
      grip.visible = tool !== 3;
      can.visible = tool === 3;
      // Only the pistol is held two-handed.
      const j = tool === 1 ? Math.max(0, Math.min(1, join)) : 0;
      const w = tool === 1 && carry ? Math.max(0, Math.min(1, carryW)) : 0;
      left.visible = j > 0.02 || w > 0.02;
      const e = j * j * (3 - 2 * j);
      left.position.lerpVectors(LEFT_AWAY.pos, LEFT_JOINED.pos, e);
      left.quaternion.slerpQuaternions(LEFT_AWAY.quat, LEFT_JOINED.quat, e);
      if (carry && w > 0) {
        left.position.lerp(carryAt.copy(carry).add(LEFT_CARRY.offset), w);
        left.quaternion.slerp(LEFT_CARRY.quat, w);
      }
      aimArm(rArm, right.quaternion, R_ELBOW);
      aimArm(lArm, left.quaternion, L_ELBOW);
    },
    setLook(look) {
      for (const m of meshes) paintHand(m.geometry, look);
    },
    get triangles() {
      return triangles;
    },
  };
}
