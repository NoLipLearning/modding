import * as THREE from 'three';
import { groundY } from './terrain';

/**
 * Keeps the skin of a fallen animal (the K9, the raccoons) out of the ground. `flop.ts` stops two dozen
 * points at the ground, but the skin round them is thicker than that in places: the muzzle, the ribs, the
 * ears. So before it is drawn, whatever part of the skin is still under the ground is lifted onto it.
 */

/** The outermost corners of the skin on each bone, at rest: enough to tell how low that bone's piece hangs. */
export function skinEnds(
  skin: THREE.BufferGeometry,
  index: string,
  weight: string,
  bones: number,
): THREE.Vector3[][] {
  const [pos, si, sw] = [skin.getAttribute('position'), skin.getAttribute(index), skin.getAttribute(weight)];
  const ways: THREE.Vector3[] = [];
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) if (x || y || z) ways.push(new THREE.Vector3(x, y, z).normalize());
  const far = Array.from({ length: bones }, () => ways.map(() => -Infinity));
  const at = Array.from({ length: bones }, () => ways.map(() => -1));
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let main = 0;
    for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, main)) main = k;
    const b = Math.round(si.getComponent(i, main));
    v.fromBufferAttribute(pos, i);
    ways.forEach((w, n) => {
      const d = v.dot(w);
      if (d > far[b]![n]!) [far[b]![n], at[b]![n]] = [d, i];
    });
  }
  return at.map((l) =>
    [...new Set(l)].filter((i) => i >= 0).map((i) => new THREE.Vector3().fromBufferAttribute(pos, i)),
  );
}

export type Floor = (x: number, z: number) => number;
/** The ground round a spot, in an animal's own lengths and counted from that spot. */
export const floorFrom =
  (from: { x: number; z: number }, size: number): Floor =>
  (x, z) =>
    (groundY(from.x + x * size, from.z + z * size) - groundY(from.x, from.z)) / size;

const TURNS = 5;
const v = new THREE.Vector3();
/** How far the lowest of these is under the ground (0: none is). */
export function under(ends: readonly THREE.Vector3[], by: THREE.Matrix4, floor: Floor): number {
  let deep = 0;
  for (const e of ends) {
    v.copy(e).applyMatrix4(by);
    deep = Math.max(deep, floor(v.x, v.z) - v.y);
  }
  return deep;
}

/**
 * The points of a falling body (`flop.ts`, which knows only flat ground) laid on the real ground, with every
 * piece of skin lifted out of it. `read` gives how each bone has moved from rest; `moves` which points carry it.
 */
export function layOut(
  points: Float64Array,
  to: Float64Array,
  floor: Floor,
  ends: readonly (readonly THREE.Vector3[])[],
  moves: readonly (readonly number[])[],
  read: (p: Float64Array) => readonly THREE.Matrix4[],
): void {
  to.set(points);
  for (let i = 0; i < to.length; i += 3) to[i + 1]! += floor(to[i]!, to[i + 2]!);
  const up = new Float64Array(to.length / 3);
  for (let turn = 0; turn < TURNS; turn++) {
    const by = read(to);
    up.fill(0);
    let most = 0;
    ends.forEach((e, b) => {
      const d = e.length ? under(e, by[b]!, floor) : 0;
      most = Math.max(most, d);
      for (const i of moves[b]!) up[i] = Math.max(up[i]!, d);
    });
    if (most < 0.002) return;
    up.forEach((d, i) => (to[i * 3 + 1]! += d));
  }
}

const FRONT = [0, 1, 2, 3, 4];
const BACK = [5, 6, 7, 8, 9];
const SKULL = [10, 11, 12];
/** Which points of `flop.ts` carry each piece of an animal. */
export const CARRIED = {
  hips: BACK,
  spine: [...FRONT, ...BACK],
  chest: FRONT,
  neck: [...FRONT, ...SKULL],
  head: SKULL,
  upper: (l: number) => [...(l < 2 ? FRONT : BACK), 13 + l],
  lower: (l: number) => [13 + l, 17 + l],
  tail: (third: number) => [third ? 20 + third : 9, 21 + third],
};

const normal = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** How an animal on its feet leans with the hill under it: over the length of its body, not one spot. */
export function onSlope(q: THREE.Quaternion, x: number, z: number, reach: number): THREE.Quaternion {
  normal.set(
    groundY(x - reach, z) - groundY(x + reach, z),
    2 * reach,
    groundY(x, z - reach) - groundY(x, z + reach),
  );
  return q.setFromUnitVectors(UP, normal.normalize());
}
