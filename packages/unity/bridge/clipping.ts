/** How deep a body that lies about is in the room or in itself, with the thickness the rules give it, and how to get it out. */
import * as THREE from 'three';
import { FINGERS, FLESH, P, PARTICLE_RADIUS } from '../../sim/src/ragdoll/body';

type At = { x: number; y: number; z: number };
export type Solid = { p: At; half: At; q?: THREE.Quaternion };
/** Metres: in furniture and walls, in the floor, and an arm in his own head or chest. */
export type Clip = { room: number; floor: number; self: number };

const SIZE = 1.78 / 1.96;
/** Nearest distance between two stretches, by looking along both. */
function near(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): number {
  let best = Infinity;
  const p = new THREE.Vector3();
  const line = new THREE.Line3(c, d);
  const q = new THREE.Vector3();
  for (let i = 0; i <= 12; i++) {
    p.lerpVectors(a, b, i / 12);
    best = Math.min(best, p.distanceTo(line.closestPointToPoint(p, true, q)));
  }
  return best;
}

export function clipping(pos: ArrayLike<number>, solids: readonly Solid[]): Clip {
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const spots = [
    ...PARTICLE_RADIUS.map((r, i) => ({ p: at(i), r })),
    ...FLESH.map((f) => ({ p: at(f.a).multiplyScalar(f.wa).addScaledVector(at(f.b), f.wb), r: f.r })),
  ];
  const clip: Clip = { room: 0, floor: 0, self: 0 };
  const l = new THREE.Vector3();
  for (const { p, r } of spots) {
    clip.floor = Math.max(clip.floor, r - p.y);
    for (const s of solids) {
      l.subVectors(p, s.p as THREE.Vector3);
      if (s.q) l.applyQuaternion(s.q.clone().invert());
      const [x, y, z] = [Math.abs(l.x) - s.half.x, Math.abs(l.y) - s.half.y, Math.abs(l.z) - s.half.z];
      const out = Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z)) + Math.min(0, Math.max(x, y, z));
      clip.room = Math.max(clip.room, r - out);
    }
  }
  for (const [elbow, hand] of [
    [P.elbowL, P.handL],
    [P.elbowR, P.handR],
  ] as const) {
    const [e, h] = [at(elbow), at(hand)];
    const tip = e.clone().lerp(h, FINGERS);
    // Gaps the rules keep: 0.32 to the head, 0.22 to the trunk where he is thinnest.
    clip.self = Math.max(
      clip.self,
      0.32 * SIZE - near(h, tip, at(P.head), at(P.head)),
      0.22 * SIZE - near(h, tip, at(P.neck).lerp(at(P.pelvis), 0.15), at(P.pelvis)),
    );
  }
  return clip;
}

const _p = new THREE.Vector3();
const _back = new THREE.Quaternion();
/**
 * The rules let him sink a few centimetres into a table leg or a corner while he crawls. The same body, taken out of what it
 * is in by the shortest way, and never further than `MOST`: a round has to find him where he is drawn.
 */
const MOST = 0.08;
const SPOTS = [
  ...PARTICLE_RADIUS.map((r, i) => ({ a: i, b: i, wa: 1, wb: 0, r })),
  ...FLESH.map(({ a, b, wa, wb, r }) => ({ a, b, wa, wb, r })),
];
export function freed(pos: ArrayLike<number>, solids: readonly Solid[]): Float32Array {
  const out = Float32Array.from(pos);
  // Only what is near enough to matter.
  const near_ = solids.filter((s) => {
    const reach = Math.hypot(s.half.x, s.half.y, s.half.z) + 1.6;
    return Math.hypot(pos[6]! - s.p.x, pos[7]! - s.p.y, pos[8]! - s.p.z) < reach;
  });
  for (let pass = 0; pass < 3; pass++)
    for (const { a, b, wa, wb, r } of SPOTS)
      for (const s of near_) {
        const at = (k: number) => out[a * 3 + k]! * wa + out[b * 3 + k]! * wb;
        _p.set(at(0) - s.p.x, at(1) - s.p.y, at(2) - s.p.z);
        if (s.q) _p.applyQuaternion(_back.copy(s.q).invert());
        const { x, y, z } = _p;
        const [dx, dy, dz] = [Math.abs(x) - s.half.x, Math.abs(y) - s.half.y, Math.abs(z) - s.half.z];
        if (dx >= r || dy >= r || dz >= r) continue;
        const [ox, oy, oz] = [Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)];
        const far = Math.hypot(ox, oy, oz);
        if (far >= r) continue;
        if (far > 1e-6)
          _p.set(ox * Math.sign(x), oy * Math.sign(y), oz * Math.sign(z)).multiplyScalar((r - far) / far);
        else if (dy >= dx && dy >= dz) _p.set(0, Math.sign(y) * (r - dy), 0);
        else if (dx >= dz) _p.set(Math.sign(x) * (r - dx), 0, 0);
        else _p.set(0, 0, Math.sign(z) * (r - dz));
        if (s.q) _p.applyQuaternion(s.q);
        // Never into the floor.
        _p.y = Math.max(0, _p.y);
        for (const i of a === b ? [a] : [a, b]) {
          out[i * 3]! += _p.x;
          out[i * 3 + 1]! += _p.y;
          out[i * 3 + 2]! += _p.z;
        }
      }
  for (let i = 0; i < out.length; i += 3) {
    const [x, y, z] = [out[i]! - pos[i]!, out[i + 1]! - pos[i + 1]!, out[i + 2]! - pos[i + 2]!];
    const k = Math.min(1, MOST / Math.max(1e-6, Math.hypot(x, y, z)));
    [out[i], out[i + 1], out[i + 2]] = [pos[i]! + x * k, pos[i + 1]! + y * k, pos[i + 2]! + z * k];
  }
  return out;
}
