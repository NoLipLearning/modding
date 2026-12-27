import * as THREE from 'three';
import { RIG } from '@ci/sim';
import { GRIPS, otherWrist } from './grips';

/**
 * The left hand on a thing that takes two: a long gun, a bucket (Eric, Dec 27: "items people hold and how they
 * hold them"). A pose brings both arms up, but only the right hand really has the thing; the left one floated
 * beside it or went through it. Here the left arm bends until its hand is where grips.ts says (`other`).
 */
type Arm = { sh: THREE.Object3D; el: THREE.Object3D; hand: THREE.Object3D };

/** How near the pose must bring the left hand for it to take hold (rig metres), and from where it has it whole. */
const FAR = 0.5;
const NEAR = 0.34;
/** Which way the elbow points: down, out and a little back, in the chest's space. */
const POLE = new THREE.Vector3(0.75, -1, -0.35);

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _size = new THREE.Vector3();
const _to = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _was = new THREE.Vector3();
const _way = new THREE.Vector3();
const _out = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _sh = new THREE.Quaternion();
const _el = new THREE.Quaternion();
const _hand = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);

/** Where the arm has to bend to, from the shoulder `at`, or as far as it goes when that is too far. */
function bend(at: THREE.Vector3, wrist: THREE.Vector3): void {
  const { upperArm: a, foreArm: b } = RIG;
  _way.copy(wrist).sub(at);
  const far = _way.length();
  const d = Math.min(Math.max(far, 0.12), (a + b) * 0.995);
  _way.normalize();
  // The elbow lies on a circle round the line to the wrist, as near to the pole as it gets.
  _out.copy(POLE).addScaledVector(_way, -POLE.dot(_way)).normalize();
  const along = (a * a + d * d - b * b) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  _y.copy(_way).multiplyScalar(-along).addScaledVector(_out, -off).normalize();
  _z.copy(_way).addScaledVector(_y, -_way.dot(_y)).normalize();
  _sh.setFromRotationMatrix(_m.makeBasis(_x.crossVectors(_y, _z), _y, _z));
  _el.setFromAxisAngle(X, -(Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b))));
}

/**
 * Puts the left hand of `L` on what the right hand holds. `spot` is that thing's place in the fist (carryKit.ts),
 * `hand` how big the hands are. Says how much of a hold it has, 0 to 1.
 */
export function secondHand(L: Arm, kind: string, spot: THREE.Object3D, hand: number): number {
  const other = GRIPS[kind]?.other;
  const spine = L.sh.parent;
  if (!other || !spine) return 0;
  spot.updateWorldMatrix(true, false);
  L.hand.updateWorldMatrix(true, false);
  _inv.copy(spine.matrixWorld).invert();
  _was.setFromMatrixPosition(L.hand.matrixWorld).applyMatrix4(_inv);
  // The thing itself stands in the fist: grips.ts turned and grew it there.
  const model = spot.children[0]!;
  model.updateWorldMatrix(false, false);
  _m.multiplyMatrices(_inv, model.matrixWorld);
  _m.decompose(_to, _turn, _size);
  _to.set(...other.at).applyMatrix4(_m);
  otherWrist(GRIPS[kind]!, hand, _to, _turn);
  const near = 1 - THREE.MathUtils.smoothstep(_was.distanceTo(_to), NEAR, FAR);
  if (!near) return 0;
  bend(L.sh.position, _to);
  // Hands behind the back are near it too, and the arm would have to go right round.
  const w = near * (1 - THREE.MathUtils.smoothstep(L.sh.quaternion.angleTo(_sh), 1.2, 1.7));
  if (!w) return 0;
  _hand.copy(_sh).multiply(_el).invert().multiply(_turn);
  L.sh.quaternion.slerp(_sh, w);
  L.el.quaternion.slerp(_el, w);
  L.hand.quaternion.slerp(_hand, w);
  return w;
}
