/**
 * Signed-distance helpers (negative inside). Scalar arguments only, so a whole body grid can be
 * sampled without allocating. Units follow the caller; the sculpt works in rig units (the box rig,
 * 1.96 m tall before BODY_SCALE).
 */

const sqrt = Math.sqrt;
const abs = Math.abs;
const max = Math.max;
const min = Math.min;

export function sph(x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const dz = z - cz;
  return sqrt(dx * dx + dy * dy + dz * dz) - r;
}

/** Ellipsoid (approximate distance, exact at the surface sign). */
export function ell(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const dz = (z - cz) / rz;
  return (sqrt(dx * dx + dy * dy + dz * dz) - 1) * min(rx, ry, rz);
}

/** Round cone: a capsule whose radius runs linearly from `ra` at a to `rb` at b. */
export function cone(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  ra: number,
  rb: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const t = max(0, min(1, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz)));
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  const dz = apz - abz * t;
  return sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
}

/** Box with half sizes (hx, hy, hz) and rounded edges of radius `rad`. */
export function rbox(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  rad: number,
): number {
  const qx = abs(px - cx) - hx + rad;
  const qy = abs(py - cy) - hy + rad;
  const qz = abs(pz - cz) - hz + rad;
  const ox = max(qx, 0);
  const oy = max(qy, 0);
  const oz = max(qz, 0);
  return sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, max(qy, qz)), 0) - rad;
}

/** Polynomial smooth minimum: a union with a fillet of width `k`. */
export function smin(a: number, b: number, k: number): number {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}

/** FNV-1a over a few numbers, as an unsigned 32-bit hash. */
export function hash32(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (Math.round(v * 1000) | 0), 16777619);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

/** Small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap hash noise in [0, 1) for an integer lattice index. */
export function rnd(i: number): number {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/** Ragged-edge noise (about -1..1, mostly small) used to rough up wounds. */
export function vnoise(x: number, y: number, z: number): number {
  return (
    Math.sin(x * 310 + Math.sin(y * 270)) *
    Math.sin(y * 290 + Math.sin(z * 330)) *
    Math.sin(z * 250 + x * 120)
  );
}
