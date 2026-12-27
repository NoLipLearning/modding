import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { Batch, BUILT_UP } from './batch';
import { toon, toonUnique } from './style';

type Area = { minX: number; maxX: number; minZ: number; maxZ: number };
/**
 * How high the ceiling of a room hangs: on its lowest wall. A placed house has lower walls than the town's own
 * height, and a ceiling left up there let a strip of sky in all the way round the room.
 */
export function ceilingOver(inside: NonNullable<Level['interior']>, r: Area): number {
  let h = inside.height;
  for (const w of inside.walls) {
    const alongX = Math.abs(w.from.z - w.to.z) < 0.01;
    const [at, lo, hi] = alongX
      ? [w.from.z, Math.min(w.from.x, w.to.x), Math.max(w.from.x, w.to.x)]
      : [w.from.x, Math.min(w.from.z, w.to.z), Math.max(w.from.z, w.to.z)];
    const [a, b, from, to] = alongX ? [r.minZ, r.maxZ, r.minX, r.maxX] : [r.minX, r.maxX, r.minZ, r.maxZ];
    const wall = w.height ?? inside.height;
    if (wall < 2 || Math.min(Math.abs(at - a), Math.abs(at - b)) > 0.3) continue;
    if (Math.min(hi, to) - Math.max(lo, from) > 0.3) h = Math.min(h, wall);
  }
  return h;
}

/**
 * The outside of each building made of interior rooms (shops, apartment blocks): a dark footing,
 * a cornice and coping along every outside edge, posts at the corners and a roof deck with rooftop
 * units, so a flat-walled box reads as a building from the street. An edge a room shares with the
 * next room is inside the building and gets nothing.
 */
export function dressOutside(inside: NonNullable<Level['interior']>, root: THREE.Object3D): void {
  type R = { minX: number; maxX: number; minZ: number; maxZ: number };
  // A shop or house opened up by `openUp` is dressed outside by its own kit.
  const areas: R[] = inside.floors.filter((f) => !f.shell).map((f) => ({ ...f.area }));
  const every: R[] = inside.floors.map((f) => f.area);
  const walls = inside.walls.map((w) => ({ a: w.from, b: w.to, h: w.height ?? inside.height }));
  /** The tallest wall along this area's outline (placed buildings keep their own wall height). */
  const heightOf = (r: R) => {
    let h = 0;
    for (const w of walls) {
      const onX =
        Math.abs(w.a.z - w.b.z) < 0.01 && (Math.abs(w.a.z - r.minZ) < 0.3 || Math.abs(w.a.z - r.maxZ) < 0.3);
      const onZ =
        Math.abs(w.a.x - w.b.x) < 0.01 && (Math.abs(w.a.x - r.minX) < 0.3 || Math.abs(w.a.x - r.maxX) < 0.3);
      const inX = Math.min(w.a.x, w.b.x) < r.maxX && Math.max(w.a.x, w.b.x) > r.minX;
      const inZ = Math.min(w.a.z, w.b.z) < r.maxZ && Math.max(w.a.z, w.b.z) > r.minZ;
      if ((onX && inX) || (onZ && inZ)) h = Math.max(h, w.h);
    }
    return h || inside.height;
  };
  /** The parts of [lo, hi] not covered by any of `cover`. */
  const minus = (lo: number, hi: number, cover: [number, number][]) => {
    let out: [number, number][] = [[lo, hi]];
    for (const [a, b] of cover)
      out = out.flatMap(([x, y]) => {
        if (b <= x || a >= y) return [[x, y] as [number, number]];
        const r: [number, number][] = [];
        if (a > x) r.push([x, a]);
        if (b < y) r.push([b, y]);
        return r;
      });
    return out.filter(([x, y]) => y - x > 0.4);
  };
  const b = new Batch();
  const band = toon(0x4a4038);
  const cap = toon(0xcfc6b4);
  const foot = toon(0x4a4743);
  const roof = toon(0x2e3036);
  const brick = toon(0x5c4038);
  const unit = toon(0x8a8e94);
  const vent = toon(0x55595e);
  // Openings in the real walls, as intervals along a line: [fixed coord, along X?, lo, hi].
  const holes: [number, boolean, number, number][] = [];
  for (const w of inside.walls) {
    const alongX = Math.abs(w.from.z - w.to.z) < 0.01;
    const len = Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z);
    if (len < 0.01) continue;
    const ux = (w.to.x - w.from.x) / len;
    const uz = (w.to.z - w.from.z) / len;
    for (const o of w.openings ?? []) {
      const p0 = alongX ? w.from.x + ux * o.at : w.from.z + uz * o.at;
      const p1 = alongX ? w.from.x + ux * (o.at + o.width) : w.from.z + uz * (o.at + o.width);
      holes.push([alongX ? w.from.z : w.from.x, alongX, Math.min(p0, p1), Math.max(p0, p1)]);
    }
  }
  const frame = toon(0xd8d0c0);
  const litA = toonUnique({ color: 0x2a1c10, emissive: 0xffb866, emissiveIntensity: 1.1, raw: true });
  const litB = toonUnique({ color: 0x1c1a24, emissive: 0x9fb8ff, emissiveIntensity: 0.7, raw: true });
  const dark = toonUnique({ color: 0x141a26, raw: true });
  let seed = 0;
  /** Painted-on windows along a blank outside wall run (skipping its real doors and windows). */
  const windows = (alongX: boolean, c: number, sgn: number, lo: number, hi: number, H: number) => {
    const busy = holes.filter((h) => h[1] === alongX && Math.abs(h[0] - c) < 0.3).map((h) => [h[2], h[3]]);
    const n = Math.floor((hi - lo - 0.6) / 2.6);
    if (n < 1) return;
    const step = (hi - lo) / n;
    for (let i = 0; i < n; i++) {
      const m = lo + step * (i + 0.5);
      if (busy.some(([a, b]) => m + 0.8 > a! - 0.3 && m - 0.8 < b! + 0.3)) continue;
      const r = Math.abs(Math.sin((c * 31.7 + m * 17.3 + seed++) * 12.9898)) % 1;
      const pane = r < 0.38 ? litA : r < 0.48 ? litB : dark;
      const y = Math.min(1.55, H - 0.85);
      const put = (mat: THREE.Material, w: number, h: number, off: number, yy = y) =>
        alongX
          ? b.mbox(mat, w, h, 0.04, m, yy, c + sgn * off)
          : b.mbox(mat, 0.04, h, w, c + sgn * off, yy, m);
      put(frame, 1.3, 1.25, 0.07);
      put(pane, 1.1, 1.05, 0.1);
      put(frame, 1.1, 0.05, 0.11);
      put(frame, 1.45, 0.08, 0.12, y - 0.66);
    }
  };
  const G = 0.6;
  for (const r of areas) {
    const H = heightOf(r);
    // Opened-up neighbours count too: their inside must not get this one's brick and painted windows.
    const others = every.filter((o) => o.minX !== r.minX || o.minZ !== r.minZ || o.maxX !== r.maxX);
    // Each side: [fixed coordinate, along X?, outward sign, start, end, neighbours' cover].
    const sides: [number, boolean, number, number, number, [number, number][]][] = [
      [
        r.maxZ,
        true,
        1,
        r.minX,
        r.maxX,
        others.filter((o) => Math.abs(o.minZ - r.maxZ) < G).map((o) => [o.minX, o.maxX]),
      ],
      [
        r.minZ,
        true,
        -1,
        r.minX,
        r.maxX,
        others.filter((o) => Math.abs(o.maxZ - r.minZ) < G).map((o) => [o.minX, o.maxX]),
      ],
      [
        r.maxX,
        false,
        1,
        r.minZ,
        r.maxZ,
        others.filter((o) => Math.abs(o.minX - r.maxX) < G).map((o) => [o.minZ, o.maxZ]),
      ],
      [
        r.minX,
        false,
        -1,
        r.minZ,
        r.maxZ,
        others.filter((o) => Math.abs(o.maxX - r.minX) < G).map((o) => [o.minZ, o.maxZ]),
      ],
    ];
    for (const [c, alongX, sgn, lo, hi, cover] of sides)
      for (const [a, z] of minus(lo, hi, cover)) {
        const len = z - a + 0.44;
        const mid = (a + z) / 2;
        const put = (m: THREE.Material, w: number, h: number, t: number, y: number, off: number) =>
          alongX ? b.mbox(m, w, h, t, mid, y, c + sgn * off) : b.mbox(m, t, h, w, c + sgn * off, y, mid);
        put(band, len, 0.42, 0.3, H + 0.12, 0.11);
        put(cap, len + 0.12, 0.08, 0.42, H + 0.37, 0.11);
        put(foot, z - a + 0.24, 0.32, 0.12, 0.16, 0.12);
        windows(alongX, c, sgn, a, z, H);
        // A brick skirt along the bottom, broken at the doors and windows.
        const gaps = holes
          .filter((h) => h[1] === alongX && Math.abs(h[0] - c) < 0.3)
          .map((h) => [h[2], h[3]] as [number, number]);
        for (const [s0, s1] of minus(a, z, gaps)) {
          const m = (s0 + s1) / 2;
          if (alongX) b.mbox(brick, s1 - s0, 0.95, 0.06, m, 0.475, c + sgn * 0.05);
          else b.mbox(brick, 0.06, 0.95, s1 - s0, c + sgn * 0.05, 0.475, m);
        }
      }
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    // Only seen from above: a ceiling below it stays the room's own.
    b.add(roof, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), cx, H + 0.06, cz, {});
    if (w * d > 50) {
      const k = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233));
      const ux = cx + (k - 0.5) * (w - 3);
      b.mbox(unit, 1.6, 0.9, 1.1, ux, H + 0.55, cz - d * 0.2);
      b.mbox(vent, 1.5, 0.08, 1.0, ux, H + 1.02, cz - d * 0.2);
      b.mbox(unit, 0.5, 0.7, 0.5, cx - (k - 0.5) * (w - 4), H + 0.45, cz + d * 0.25);
    }
  }
  b.flush(root, true, BUILT_UP);
}
