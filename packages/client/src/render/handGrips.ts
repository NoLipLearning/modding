import * as THREE from 'three';
import { HAND_SHAPES, handMaterial, paintHand, type HandLook, type HandShape } from './handSculpt';
import { stillHand } from './handRig';
import { FORE_END } from './longGunModel';
import { cuffMesh, elbowMesh, limbMesh, placeCuff, solveArm, spanLimb } from './handSleeve';
import { GRIP, gripSpace, v } from './weaponModels';

/**
 * The officer's first-person hands on the tools: where each sculpted hand sits on the pistol, taser
 * and spray can, the left hand joining and leaving, and the sleeves running back out of view.
 */

export type Hands = {
  group: THREE.Group;
  /**
   * Fits the hands to a tool (1 pistol, 2 taser, 3 pepper spray, 4 long gun). `join` 0..1 is how far the left
   * hand has come up to support the pistol or the front of a long gun. During a reload the left hand instead carries the fresh
   * magazine: `carry` is the magazine's floor plate in gun space, `carryW` 0..1 how much it holds it.
   */
  pose(tool: number, join: number, carry?: THREE.Vector3, carryW?: number): void;
  /** Runs the arms back to the shoulders. `tool` is where the tool is in camera space; `pitch` as in handRig. */
  arms(tool: THREE.Matrix4, pitch: number): void;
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
/** Left hand under the front of a long gun: palm up, fingers round the far side, wrist back and to the left. */
const LEFT_FORE: Place = (() => {
  const y = v(0.8, 0.12, -0.6).normalize();
  const x = new THREE.Vector3().crossVectors(y, v(0.1, 1, 0)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return {
    quat: frame(x, y, z),
    pos: v(...FORE_END.at)
      .addScaledVector(y, -0.068)
      .addScaledVector(z, -FORE_END.r - 0.02),
  };
})();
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
export const HAND_PLACES = {
  rightGrip: RIGHT_GRIP,
  rightCan: RIGHT_CAN,
  leftJoined: LEFT_JOINED,
  leftFore: LEFT_FORE,
};

/** The officer's hands, sculpted, in the grips the three tools need. */
export function buildHands(): Hands {
  const group = new THREE.Group();
  const mat = handMaterial();
  let triangles = 0;
  const meshes: THREE.Mesh[] = [];
  const hand = (shape: HandShape, left: boolean): THREE.Group => {
    const g = new THREE.Group();
    for (const geo of stillHand(shape, left)) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      triangles += geo.index!.count / 3;
      meshes.push(mesh);
      g.add(mesh);
    }
    return g;
  };
  // The arms run to the officer's own elbows and shoulders (handRig.ts), whatever the wrist does.
  const arm = (flip: 1 | -1) => {
    const cuff = cuffMesh(0.041, 0.042, true);
    const fore = limbMesh(0.038, 0.056, [0.16, 0.12]);
    const upper = limbMesh(0.056, 0.068, [0.12, 0]);
    const elbow = elbowMesh(0.056);
    const parts = [cuff, fore, elbow, upper];
    group.add(...parts);
    return (hand: THREE.Group, tool: THREE.Matrix4, pitch: number): void => {
      for (const p of parts) p.visible = hand.visible;
      if (!hand.visible) return;
      back.set(0, -1, 0).applyQuaternion(hand.quaternion);
      W.copy(hand.position).addScaledVector(back, 0.03).applyMatrix4(tool);
      solveArm(flip, W, null, pitch, S, E);
      // Back into the tool's own space, where the hands are.
      inv.copy(tool).invert();
      for (const p of [W, S, E]) p.applyMatrix4(inv);
      spanLimb(upper, E, S);
      elbow.position.copy(E);
      back.set(0, -1, 0).applyQuaternion(hand.quaternion);
      placeCuff(cuff, W, E, back, S.set(1, 0, 0).applyQuaternion(hand.quaternion), 0.016);
      spanLimb(fore, W.set(0, 0.034, 0).applyQuaternion(cuff.quaternion).add(cuff.position), E);
    };
  };
  const inv = new THREE.Matrix4();
  const back = new THREE.Vector3();
  const W = new THREE.Vector3();
  const E = new THREE.Vector3();
  const S = new THREE.Vector3();
  const right = new THREE.Group();
  const grip = hand(HAND_SHAPES.gripRight, false);
  const can = hand(HAND_SHAPES.can, false);
  const rArm = arm(1);
  right.add(grip, can);
  const left = new THREE.Group();
  const lArm = arm(-1);
  const support = hand(HAND_SHAPES.supportLeft, true);
  const fore = hand(HAND_SHAPES.foreLeft, true);
  left.add(support, fore);
  group.add(right, left);
  const carryAt = new THREE.Vector3();
  return {
    group,
    pose(tool, join, carry, carryW = 0) {
      const place = tool === 3 ? RIGHT_CAN : RIGHT_GRIP;
      right.position.copy(place.pos);
      right.quaternion.copy(place.quat);
      grip.visible = tool !== 3;
      can.visible = tool === 3;
      // The pistol and the long guns are held two-handed.
      const long = tool === 4;
      support.visible = !long;
      fore.visible = long;
      const j = tool === 1 || long ? Math.max(0, Math.min(1, join)) : 0;
      const w = tool !== 3 && carry ? Math.max(0, Math.min(1, carryW)) : 0;
      left.visible = j > 0.02 || w > 0.02;
      const e = j * j * (3 - 2 * j);
      const on = long ? LEFT_FORE : LEFT_JOINED;
      left.position.lerpVectors(LEFT_AWAY.pos, on.pos, e);
      left.quaternion.slerpQuaternions(LEFT_AWAY.quat, on.quat, e);
      if (carry && w > 0) {
        left.position.lerp(carryAt.copy(carry).add(LEFT_CARRY.offset), w);
        left.quaternion.slerp(LEFT_CARRY.quat, w);
      }
    },
    arms(tool, pitch) {
      rArm(right, tool, pitch);
      lArm(left, tool, pitch);
    },
    setLook(look) {
      for (const m of meshes) paintHand(m.geometry, look);
    },
    get triangles() {
      return triangles;
    },
  };
}
