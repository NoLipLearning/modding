import * as THREE from 'three';

/**
 * What a body really looks like from outside, for soft things that lie on it (the drone's net): a line through each
 * part, and how thick the part is all round that line, measured on the drawn shapes themselves. So a bun, big hair,
 * a hat, a belly and a coat all count, whoever it is.
 */
export type Shape = Float32Array;
const LON = 16;
const LAT = 6;
/** The middle of the line in slices all round, then a cap over each end. */
const SLICES = 5;
const CAP = SLICES * LON;
const CELLS = CAP + 2 * LAT * LON;

/** Which way round and how far along: `t` on the line, (x, y, z) from there in the part's own space, y along the line. */
export function cellOf(t: number, x: number, y: number, z: number): number {
  const lon = Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * LON) % LON;
  if (t > 0 && t < 1) return Math.min(SLICES - 1, Math.floor(t * SLICES)) * LON + lon;
  const lat = Math.asin(Math.min(1, Math.abs(y) / (Math.hypot(x, y, z) || 1))) / (Math.PI / 2);
  return CAP + ((t > 0 ? LAT : 0) + Math.min(LAT - 1, Math.floor(lat * LAT))) * LON + lon;
}

/** One part: the line from (0, `from`, 0) to (0, `to`, 0) in its joint's space, and how thick it is round that. */
export type Part = { joint: string; from: THREE.Vector3; to: THREE.Vector3; map: Shape; most: number };
const LINES: readonly (readonly [joint: string, from: number, to: number])[] = [
  ['neck', 0.16, 0.34],
  ['spine', 0.05, 0.36],
  ['hips', -0.05, 0.08],
  ['shoulderL', -0.24, -0.02],
  ['shoulderR', -0.24, -0.02],
  ['elbowL', -0.2, -0.02],
  ['elbowR', -0.2, -0.02],
  ['hipL', -0.24, -0.04],
  ['hipR', -0.24, -0.04],
  ['kneeL', -0.24, -0.02],
  ['kneeR', -0.24, -0.02],
];

/** Measures somebody as they are drawn now. Lengths come out in metres. */
export function measureBody(root: THREE.Object3D, pivots: Record<string, THREE.Object3D>): Part[] {
  root.updateWorldMatrix(true, true);
  const joints = new Map(Object.entries(pivots).map(([k, o]) => [o, k]));
  const spots = new Map<string, number[]>();
  const p = new THREE.Vector3();
  const walk = (o: THREE.Object3D, joint: string, back: THREE.Matrix4) => {
    if (!o.visible) return;
    const own = joints.get(o);
    if (own) [joint, back] = [own, o.matrixWorld.clone().invert()];
    const at = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.attributes.position : undefined;
    if (at) {
      const to = back.clone().multiply(o.matrixWorld);
      let list = spots.get(joint);
      if (!list) spots.set(joint, (list = []));
      const skip = Math.max(1, Math.floor(at.count / 4000));
      for (let i = 0; i < at.count; i += skip)
        list.push(...p.fromBufferAttribute(at, i).applyMatrix4(to).toArray());
    }
    for (const c of o.children) walk(c, joint, back);
  };
  walk(root, 'root', root.matrixWorld.clone().invert());
  const size = root.getWorldScale(p).y;
  return LINES.map(([joint, from, to]) => {
    const raw = new Float32Array(CELLS);
    const list = spots.get(joint) ?? [];
    for (let i = 0; i < list.length; i += 3) {
      const [x, y, z] = [list[i]!, list[i + 1]!, list[i + 2]!];
      const t = Math.min(1, Math.max(0, (y - from) / (to - from)));
      const up = y - from - (to - from) * t;
      const c = cellOf(t, x, up, z);
      raw[c] = Math.max(raw[c]!, Math.hypot(x, up, z) * size);
    }
    // No gaps and no steps: every cell is at least nearly as thick as the ones beside it.
    const map = raw.slice();
    for (let c = 0; c < CELLS; c++) {
      const [row, lon] = [Math.floor(c / LON), c % LON];
      for (const d of [-1, 1]) {
        map[c] = Math.max(map[c]!, 0.9 * raw[row * LON + ((lon + d + LON) % LON)]!);
        const next = row + d;
        const same = row < SLICES ? next >= 0 && next < SLICES : next >= SLICES && Math.floor((next - SLICES) / LAT) === Math.floor((row - SLICES) / LAT); // prettier-ignore
        if (same && next < CELLS / LON) map[c] = Math.max(map[c]!, 0.9 * raw[next * LON + lon]!);
      }
    }
    return {
      joint,
      from: new THREE.Vector3(0, from, 0),
      to: new THREE.Vector3(0, to, 0),
      map,
      most: Math.max(...map),
    };
  });
}
