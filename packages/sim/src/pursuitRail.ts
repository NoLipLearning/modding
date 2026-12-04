import type { Level } from '@ci/shared';

/** The road a pursuit runs along: a rounded path with a speed curve and a timetable (see `pursuit.ts`). */

export type XZ = { x: number; z: number };
export type SpikePoint = NonNullable<Level['spikePoints']>[number];

/** The runner's speed on a straight and through a corner (m/s; 22 is about 80 km/h). */
export const RUN_SPEED = 22;
const CORNER_SPEED = 10;
const CORNER_R = 8;
const BRAKE = 9;
const ACCEL = 5;
export const DS = 0.5;
export type Rail = {
  /** Points every `DS` metres along the rounded path. */
  x: Float64Array;
  z: Float64Array;
  /** Speed at each point, and the time the runner reaches it. */
  v: Float64Array;
  t: Float64Array;
  total: number;
  /** Distance along the path of the spike point, and when the runner gets there. */
  sAt: number;
  tAt: number;
  /** Where each straight starts, with what the radio calls it. */
  legs: { s: number; street: string; way: string }[];
};

const rails = new WeakMap<object, Map<string, Rail>>();

function streetAt(level: Level, p: XZ, alongX: boolean): string {
  let best = 'the road';
  let bestFit = -1;
  for (const s of level.surfaces ?? []) {
    if (s.kind !== 'road' || !s.name) continue;
    const a = s.area;
    if (p.x < a.minX || p.x > a.maxX || p.z < a.minZ || p.z > a.maxZ) continue;
    // Where two roads cross, it is the one that runs the way the car is going.
    const fit = a.maxX - a.minX > a.maxZ - a.minZ === alongX ? 2 : 1;
    if (fit > bestFit) {
      best = s.name;
      bestFit = fit;
    }
  }
  return best;
}

/** The rounded path, its speed curve and its timetable for one spike point (worked out once). */
export function railOf(level: Level, point: SpikePoint): Rail {
  let byPoint = rails.get(level);
  if (!byPoint) rails.set(level, (byPoint = new Map()));
  const had = byPoint.get(point.id);
  if (had) return had;
  const pts = point.path;
  // 1. Straights joined by arcs: walk the corners, cutting each one `CORNER_R` short.
  const xs: number[] = [];
  const zs: number[] = [];
  const cap: number[] = [];
  const legs: Rail['legs'] = [];
  let carry = 0;
  const lay = (from: XZ, to: XZ, limit: number) => {
    const len = Math.hypot(to.x - from.x, to.z - from.z);
    let d = carry;
    for (; d < len; d += DS) {
      xs.push(from.x + ((to.x - from.x) * d) / len);
      zs.push(from.z + ((to.z - from.z) * d) / len);
      cap.push(limit);
    }
    carry = d - len;
  };
  let at: XZ = pts[0]!;
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i]!;
    const a = pts[i - 1]!;
    const c = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / len;
    const uz = (b.z - a.z) / len;
    const alongX = Math.abs(ux) > Math.abs(uz);
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    legs.push({
      s: xs.length * DS,
      street: streetAt(level, mid, alongX),
      way: alongX ? (ux > 0 ? 'eastbound' : 'westbound') : uz > 0 ? 'northbound' : 'southbound',
    });
    if (!c) {
      lay(at, b, RUN_SPEED);
      break;
    }
    const len2 = Math.hypot(c.x - b.x, c.z - b.z);
    const r = Math.min(CORNER_R, len / 2, len2 / 2);
    const inPt = { x: b.x - ux * r, z: b.z - uz * r };
    const outPt = { x: b.x + ((c.x - b.x) / len2) * r, z: b.z + ((c.z - b.z) / len2) * r };
    lay(at, inPt, RUN_SPEED);
    // The corner itself: a curve from the way in to the way out, bending at the corner point.
    const steps = Math.max(2, Math.ceil((r * 1.6) / DS));
    let prev = inPt;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const q = {
        x: (1 - u) * (1 - u) * inPt.x + 2 * u * (1 - u) * b.x + u * u * outPt.x,
        z: (1 - u) * (1 - u) * inPt.z + 2 * u * (1 - u) * b.z + u * u * outPt.z,
      };
      lay(prev, q, CORNER_SPEED);
      prev = q;
    }
    at = outPt;
  }
  const n = xs.length;
  // 2. The speed curve: brake in time for each corner and for the end, pull away after.
  const v = Float64Array.from(cap);
  v[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * BRAKE * DS));
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * ACCEL * DS));
  // 3. The timetable.
  const t = new Float64Array(n);
  for (let i = 1; i < n; i++) t[i] = t[i - 1]! + DS / Math.max(0.6, (v[i - 1]! + v[i]!) / 2);
  // 4. Where on it the spike point is.
  let iAt = 0;
  let dAt = Infinity;
  for (let i = 0; i < n; i++) {
    const d = (xs[i]! - point.at.x) ** 2 + (zs[i]! - point.at.z) ** 2;
    if (d < dAt) {
      dAt = d;
      iAt = i;
    }
  }
  const rail: Rail = {
    x: Float64Array.from(xs),
    z: Float64Array.from(zs),
    v,
    t,
    total: (n - 1) * DS,
    sAt: iAt * DS,
    tAt: t[iAt]!,
    legs,
  };
  byPoint.set(point.id, rail);
  return rail;
}

/** Distance along the path at `tau` seconds after the runner comes onto it. */
export function sAtTime(rail: Rail, tau: number): number {
  if (tau <= 0) return 0;
  const n = rail.t.length;
  if (tau >= rail.t[n - 1]!) return rail.total;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (rail.t[m]! <= tau) lo = m;
    else hi = m;
  }
  const span = rail.t[hi]! - rail.t[lo]! || 1;
  return (lo + (tau - rail.t[lo]!) / span) * DS;
}

/** Where and which way a car is at distance `s` along the path, and how fast the timetable has it going. */
export function poseAt(rail: Rail, s: number): { x: number; z: number; yaw: number; v: number } {
  const n = rail.x.length;
  const f = Math.max(0, Math.min(n - 1.001, s / DS));
  const i = Math.floor(f);
  const k = f - i;
  const j = Math.min(n - 1, i + 1);
  const a = Math.max(0, i - 1);
  const b = Math.min(n - 1, i + 2);
  return {
    x: rail.x[i]! + (rail.x[j]! - rail.x[i]!) * k,
    z: rail.z[i]! + (rail.z[j]! - rail.z[i]!) * k,
    yaw: Math.atan2(rail.x[b]! - rail.x[a]!, rail.z[b]! - rail.z[a]!),
    v: rail.v[i]! + (rail.v[j]! - rail.v[i]!) * k,
  };
}

/** The level's spike points (none on a level without them). */
export const spikePoints = (level: Level): readonly SpikePoint[] => level.spikePoints ?? [];
