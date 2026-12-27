import type { Vec3 } from '@ci/shared';
import { apply, BODY_SCALE, RIG, type Joint, type Mat3, type Skeleton } from '../skeleton';
import { P, type Ragdoll } from './body';

type V = Vec3;
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V): V => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const len = (a: V) => Math.hypot(a.x, a.y, a.z);
function norm(a: V, fallback: V): V {
  const l = len(a);
  return l > 1e-9 ? mul(a, 1 / l) : fallback;
}
/** `v` with its component along unit `axis` removed, normalised (fallback when degenerate). */
function orth(v: V, axis: V, fallback: V): V {
  return norm(sub(v, mul(axis, dot(v, axis))), fallback);
}
/** Rotation whose columns are X, Y, Z (row-major Mat3, like forwardKinematics). */
function frame(x: V, y: V): Mat3 {
  const z = cross(x, y);
  return [x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z];
}
const colX = (R: Mat3): V => ({ x: R[0], y: R[3], z: R[6] });
const colY = (R: Mat3): V => ({ x: R[1], y: R[4], z: R[7] });
const colZ = (R: Mat3): V => ({ x: R[2], y: R[5], z: R[8] });
const anyPerp = (y: V): V =>
  Math.abs(y.x) < 0.9
    ? orth({ x: 1, y: 0, z: 0 }, y, { x: 0, y: 0, z: 1 })
    : orth({ x: 0, y: 0, z: 1 }, y, { x: 1, y: 0, z: 0 });

/** Joint frame from a Y direction and the parent's X (parallel transport keeps twist stable). */
function child(p: V, yDir: V, parentX: V): Joint {
  const y = norm(yDir, { x: 0, y: 1, z: 0 });
  const x = orth(parentX, y, anyPerp(y));
  return { p, R: frame(x, y) };
}

/** Bent less than this (sine of the elbow) an arm may be turned any way round; from the second on, the bend says how. */
const BENDS = [0.08, 0.28] as const;
/**
 * The upper arm turned so that its elbow bends the way elbows do. A limp arm knows where its elbow and its hand
 * are and not how it is turned, and taken from the chest alone it was as often as not bent inside out: 148 degrees
 * the wrong way, which then went right round (the long way) in the first picture of getting up.
 */
function upperArm(shoulder: V, elbow: V, hand: V, chestX: V): Joint {
  const j = child(shoulder, sub(shoulder, elbow), chestX);
  const y = colY(j.R);
  const fore = norm(sub(elbow, hand), y);
  const hinge = cross(fore, y);
  const bent = len(hinge);
  const u = Math.min(1, Math.max(0, (bent - BENDS[0]) / (BENDS[1] - BENDS[0])));
  if (!u) return j;
  const k = u * u * (3 - 2 * u);
  const x = add(mul(colX(j.R), 1 - k), mul(hinge, k / bent));
  return { p: j.p, R: frame(orth(x, y, colX(j.R)), y) };
}

/**
 * Nobody lies with his nose through the floor: the further the face points at the ground, the further the head
 * is turned to the side, until he lies on his cheek. By the time it points halfway down it has turned most of the
 * way: the chin and the nose reach further out than the back of the head does.
 */
const CHEEK = 1.5;
function cheekDown(j: Joint): Joint {
  const down = Math.max(0, -colZ(j.R).y);
  const u = Math.min(1, down / 0.8);
  const a = CHEEK * u * u * (3 - 2 * u);
  const [x, z] = [colX(j.R), colZ(j.R)];
  const side = add(mul(x, Math.cos(a)), mul(z, -Math.sin(a)));
  return { p: j.p, R: frame(side, colY(j.R)) };
}

/**
 * Skeleton (joint positions and rotations) for ragdoll particles. Reproduces forwardKinematics
 * exactly for untwisted poses, so the switch to ragdoll has no pop, hit volumes keep working and
 * wound offsets stay on the right body part. Works from recorded particle arrays too (replay).
 */
export function ragdollSkeleton(src: Ragdoll | Float64Array | readonly number[]): Skeleton {
  const a = 'pos' in src ? src.pos : src;
  const q = (i: number): V => ({ x: a[i * 3] ?? 0, y: a[i * 3 + 1] ?? 0, z: a[i * 3 + 2] ?? 0 });
  const pelvis = q(P.pelvis);
  const neck = q(P.neck);
  const hipLp = q(P.hipL);
  const hipRp = q(P.hipR);
  const shLp = q(P.shoulderL);
  const shRp = q(P.shoulderR);

  const hx = norm(sub(hipLp, hipRp), { x: 1, y: 0, z: 0 });
  const midHips = mul(add(hipLp, hipRp), 0.5);
  const lift = sub(pelvis, midHips);
  const hy =
    len(sub(lift, mul(hx, dot(lift, hx)))) >= 0.02
      ? orth(lift, hx, { x: 0, y: 1, z: 0 })
      : orth(sub(neck, pelvis), hx, anyPerp(hx));
  const hips: Joint = { p: pelvis, R: frame(hx, hy) };

  const spineP = add(pelvis, mul(hy, RIG.spineY * BODY_SCALE));
  const sx = norm(sub(shLp, shRp), hx);
  const sy = orth(sub(neck, spineP), sx, hy);
  const spine: Joint = { p: spineP, R: frame(sx, sy) };

  const neckJ = cheekDown(child(neck, sub(q(P.head), neck), sx));
  const shoulderL = upperArm(shLp, q(P.elbowL), q(P.handL), sx);
  const elbowL = child(q(P.elbowL), sub(q(P.elbowL), q(P.handL)), colX(shoulderL.R));
  const shoulderR = upperArm(shRp, q(P.elbowR), q(P.handR), sx);
  const elbowR = child(q(P.elbowR), sub(q(P.elbowR), q(P.handR)), colX(shoulderR.R));
  const hipL = child(hipLp, sub(hipLp, q(P.kneeL)), hx);
  const kneeL = child(q(P.kneeL), sub(q(P.kneeL), q(P.footL)), colX(hipL.R));
  const hipR = child(hipRp, sub(hipRp, q(P.kneeR)), hx);
  const kneeR = child(q(P.kneeR), sub(q(P.kneeR), q(P.footR)), colX(hipR.R));
  const foot = (knee: Joint, i: number): Joint => ({
    p: add(q(i), apply(knee.R, { x: 0, y: 0, z: RIG.footZ * BODY_SCALE })),
    R: knee.R,
  });

  return {
    root: { p: { x: pelvis.x, y: 0, z: pelvis.z }, R: hips.R },
    hips,
    spine,
    neck: neckJ,
    shoulderL,
    elbowL,
    handL: { p: q(P.handL), R: elbowL.R },
    shoulderR,
    elbowR,
    handR: { p: q(P.handR), R: elbowR.R },
    hipL,
    kneeL,
    footL: foot(kneeL, P.footL),
    hipR,
    kneeR,
    footR: foot(kneeR, P.footR),
  };
}
