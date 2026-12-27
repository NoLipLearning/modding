import type { Level } from '@ci/shared';
import * as THREE from 'three';
import type { Batch, Frame } from './batch';
import { toon, toonUnique } from './style';

type Building = NonNullable<Level['buildings']>[number];
type Side = 'n' | 's' | 'e' | 'w';
/** A patch of wall already in use, in its side's own space: from/to along the wall, bottom/top. */
export type Busy = [number, number, number, number];

const OUT: Record<Side, number> = { e: 0, n: -Math.PI / 2, w: Math.PI, s: Math.PI / 2 };
const SIDES: Side[] = ['n', 's', 'e', 'w'];

const shade = (hex: THREE.Color, k: number) => {
  const c = hex.clone();
  // Toward black under 1, toward white over 1.
  return k <= 1 ? c.multiplyScalar(k) : c.lerp(new THREE.Color(0xffffff), k - 1);
};

/** The middle of one wall of `bd`, turned so local +x points out of it and z runs along it. */
export function wallFrame(bd: Building, side: Side): Frame {
  const a = bd.area;
  return {
    x: side === 'e' ? a.maxX : side === 'w' ? a.minX : (a.minX + a.maxX) / 2,
    y: 0,
    z: side === 'n' ? a.maxZ : side === 's' ? a.minZ : (a.minZ + a.maxZ) / 2,
    ry: OUT[side],
  };
}

/** Local z on that wall for a world position along it (x for n/s walls, z for e/w). */
export const alongWall = (f: Frame, p: number, side: Side) =>
  side === 'n' || side === 's' ? Math.sin(f.ry) * (p - f.x) : Math.cos(f.ry) * (p - f.z);

/** A box on a front wall that is only its outer face from afar: a window bar, a tooth of the cornice. */
function thin(
  b: Batch,
  mat: THREE.Material,
  d: number,
  h: number,
  w: number,
  x: number,
  y: number,
  z: number,
  f: Frame,
): void {
  const far = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(d / 2, 0, 0);
  b.add(mat, new THREE.BoxGeometry(d, h, w), x, y, z, { frame: f, far });
}

/** A window's surround, crossbars and sill, over glass that is already there (or `pane`, when given). */
export function windowFrame(
  b: Batch,
  f: Frame,
  z: number,
  y: number,
  w: number,
  h: number,
  frame: THREE.Material,
  pane?: THREE.Material,
  bars = true,
): void {
  if (pane) b.box(pane, 0.08, h, w, 0.04, y, z, f);
  const t = 0.1;
  // From afar the four sides are one plate behind the pane (where the pane is known).
  if (pane) {
    const plate = new THREE.BoxGeometry(0.06, h + t * 2, w + t * 2).translate(-0.05, 0, 0);
    b.add(frame, new THREE.BoxGeometry(0.14, t, w), 0.05, y + h / 2 + t / 2, z, {
      frame: f,
      far: plate.translate(0, -h / 2 - t / 2, 0),
    });
  }
  for (const s of [-1, 1]) {
    b.box(frame, 0.14, h + t * 2, t, 0.05, y, z + s * (w / 2 + t / 2), f, 0, !!pane);
    if (s < 0 || !pane) b.box(frame, 0.14, t, w, 0.05, y + s * (h / 2 + t / 2), z, f, 0, !!pane);
  }
  if (bars) {
    thin(b, frame, 0.05, h, 0.05, 0.085, y, z, f);
    thin(b, frame, 0.05, 0.05, w, 0.085, y + h * 0.12, z, f);
  }
  b.box(frame, 0.24, 0.09, w + t * 2 + 0.16, 0.1, y - h / 2 - t - 0.045, z, f);
}

/**
 * What the houses had and the shops did not: corner stones, a cornice with teeth, a few bricks showing
 * through the paint, and something on the side and back walls (windows, a back door, a drainpipe, a vent).
 * Everything is one plain colour, so it joins the town's shared piles and costs no extra draw.
 */
export function dressShop(b: Batch, level: Level, bd: Building, frontBusy: Busy[] | null): void {
  const a = bd.area;
  const wall = new THREE.Color(bd.wall);
  const trimHex = new THREE.Color(bd.trim ?? 0x3a2e2a);
  const trim = toon(trimHex.getHex());
  const cap = toon(shade(trimHex, 1.35).getHex());
  const stone = toon(shade(wall, 1.45).getHex());
  const bricks = [toon(shade(wall, 0.72).getHex()), toon(shade(wall, 1.22).getHex())];
  const cream = toon(0xf2efe6);
  const steel = toon(0x8f949c);
  const footing = toon(0x3a3634);
  const glass = toonUnique({ color: 0x1c2630, raw: true });
  const doorMat = toon(shade(trimHex, 0.8).getHex());
  // Its own dice, from where it stands: the shared ones decide which windows are lit.
  let n = Math.abs(Math.round(a.minX * 131 + a.minZ * 977)) + 7;
  const rand = () => {
    n = (n * 1103515245 + 12345) % 2147483648;
    return n / 2147483648;
  };
  const quoins = (Math.round(a.minX + a.minZ) & 1) === 0;
  const h = bd.h;
  const floors = bd.floors ?? 1;
  const top = h - 0.3;

  for (const side of SIDES) {
    const isFront = side === bd.facing;
    if (isFront && !frontBusy) continue;
    const isBack = !isFront && (side === 'n' || side === 's') === (bd.facing === 'n' || bd.facing === 's');
    const f = wallFrame(bd, side);
    const onX = side === 'n' || side === 's';
    const half = (onX ? a.maxX - a.minX : a.maxZ - a.minZ) / 2;
    const at = onX ? f.z : f.x;
    // A neighbour built against this wall hides it, up to its own roof.
    const hidden = (level.buildings ?? []).some((o) => {
      if (o === bd || o.h < h - 2.5) return false;
      const near = { n: o.area.minZ, s: o.area.maxZ, e: o.area.minX, w: o.area.maxX }[side];
      if (Math.abs(near - at) > 1.2) return false;
      const [lo, hi] = onX ? [o.area.minX, o.area.maxX] : [o.area.minZ, o.area.maxZ];
      const mid = onX ? f.x : f.z;
      return Math.min(hi, mid + half) - Math.max(lo, mid - half) > half;
    });
    const busy: Busy[] = isFront ? [...frontBusy!] : [];
    for (const w of level.interior?.walls ?? []) {
      const wx = Math.abs(w.from.z - w.to.z) < 0.01;
      if (wx !== onX || Math.abs((onX ? w.from.z : w.from.x) - at) > 0.4) continue;
      const len = Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z);
      for (const o of w.openings ?? []) {
        const p = (d: number) =>
          onX ? w.from.x + ((w.to.x - w.from.x) / len) * d : w.from.z + ((w.to.z - w.from.z) / len) * d;
        const z0 = alongWall(f, p(o.at), side);
        const z1 = alongWall(f, p(o.at + o.width), side);
        if (Math.max(z0, z1) < -half || Math.min(z0, z1) > half) continue;
        const sill = o.kind === 'window' ? (o.sill ?? 0.7) : 0;
        busy.push([Math.min(z0, z1), Math.max(z0, z1), sill, o.top ?? 2.4]);
      }
    }
    for (const t of bd.notes ?? [])
      if ((t.side ?? bd.facing) === side) {
        const z = alongWall(f, t.at, side);
        busy.push([z - t.w / 2, z + t.w / 2, t.y - t.h / 2, t.y + t.h / 2]);
      }
    const free = (z: number, y: number, w: number, t: number, gap = 0.2) =>
      !busy.some(
        ([l, r, lo, hi]) =>
          z + w / 2 + gap > l && z - w / 2 - gap < r && y + t / 2 + gap > lo && y - t / 2 - gap < hi,
      );

    // The cap on the parapet, and the teeth under the roof band.
    b.box(cap, 0.34, 0.1, half * 2 + 0.34, 0.04, h + 0.84, 0, f);
    if (hidden) continue;
    b.box(cap, 0.14, 0.09, half * 2 + 0.2, 0.05, h - 0.33, 0, f);
    const teeth = Math.floor((half * 2) / 0.8);
    for (let i = 0; i < teeth; i++) {
      const z = -half + ((i + 0.5) * half * 2) / teeth;
      if (free(z, h - 0.46, 0.22, 0.18, 0.05)) thin(b, trim, 0.12, 0.18, 0.22, 0.05, h - 0.46, z, f);
    }
    // Corner stones, or a plain post.
    for (const s of [-1, 1]) {
      if (!quoins) {
        if (free(s * (half - 0.16), h / 2, 0.36, h, 0))
          b.box(stone, 0.08, top, 0.36, 0.03, top / 2, s * (half - 0.16), f);
        continue;
      }
      for (let i = 0, y = 0.7; y < top - 0.2; i++, y += 0.46) {
        // Long on one wall where it is short on the next, as stones are laid round a corner.
        const w = (i + (onX ? 0 : 1)) % 2 ? 0.34 : 0.58;
        const z = s * (half + 0.03 - w / 2);
        if (free(z, y, w, 0.38, 0)) b.box(stone, 0.08, 0.38, w, 0.03, y, z, f);
      }
    }
    // A walk-in shop's footing, broken at its doors (a solid one has its own).
    if (bd.hollow) {
      let z = -half;
      const doors = busy.filter((o) => o[2] < 0.4).sort((p, q) => p[0] - q[0]);
      for (const [l, r] of [...doors, [half, half, 0, 0] as Busy]) {
        if (l - z > 0.1) b.box(footing, 0.08, 0.44, l - z, 0.02, 0.22, (l + z) / 2, f);
        z = Math.max(z, r);
      }
    }

    if (!isFront && !bd.rooms) {
      if (isBack && half > 1.8) {
        const z = -half * 0.45;
        if (free(z, 1.1, 1, 2.2, 0.3)) {
          b.box(doorMat, 0.08, 2.1, 0.95, 0.04, 1.05, z, f);
          b.box(cream, 0.12, 0.1, 1.15, 0.06, 2.15, z, f);
          for (const s of [-1, 1]) b.box(cream, 0.12, 2.2, 0.1, 0.06, 1.1, z + s * 0.525, f);
          b.box(steel, 0.1, 0.05, 0.16, 0.12, 1.02, z + 0.32, f, 0, true);
          b.box(trim, 0.7, 0.07, 1.5, 0.35, 2.5, z, f);
          busy.push([z - 0.75, z + 0.75, 0, 2.6]);
        }
      }
      const fh = h / floors;
      const count = Math.floor((half * 2 - 1.4) / 3.1);
      for (let fl = 0; fl < floors; fl++)
        for (let i = 0; i < count; i++) {
          const z = (i - (count - 1) / 2) * 3.1;
          const y = fl ? fl * fh + Math.min(2.1, fh - 1.1) : Math.min(1.85, fh - 1.3);
          if (rand() < 0.2 || y + 0.75 > top || !free(z, y, 1.3, 1.3)) continue;
          windowFrame(b, f, z, y, 1.1, 1.1, cream, glass);
          busy.push([z - 0.75, z + 0.75, y - 0.75, y + 0.75]);
        }
      // A drainpipe from the roof, and a vent with its louvres.
      const dz = half - 0.95;
      if (free(dz, h / 2, 0.14, h, 0.1)) {
        b.box(steel, 0.12, h - 0.5, 0.12, 0.1, (h - 0.5) / 2, dz, f);
        for (const y of [0.8, h * 0.5, h - 0.9]) b.box(steel, 0.08, 0.06, 0.22, 0.07, y, dz, f, 0, true);
        b.box(steel, 0.26, 0.12, 0.12, 0.2, 0.1, dz, f);
        busy.push([dz - 0.2, dz + 0.2, 0, h]);
      }
      const vz = -half + 1.5;
      if (free(vz, h - 1.0, 0.7, 0.45, 0.1) && half > 2.5) {
        b.box(steel, 0.1, 0.45, 0.7, 0.05, h - 1.0, vz, f);
        for (let i = 0; i < 3; i++)
          b.box(footing, 0.04, 0.05, 0.56, 0.1, h - 1.13 + i * 0.13, vz, f, 0, true);
        busy.push([vz - 0.4, vz + 0.4, h - 1.3, h - 0.7]);
      }
    }

    // Bricks showing through, in little staggered groups.
    const groups = Math.round((half * 2 * h) / 6);
    for (let i = 0; i < groups; i++) {
      const z = (rand() - 0.5) * (half * 2 - 2.4);
      const y = 0.75 + rand() * (h - 2.0);
      const mat = bricks[rand() < 0.65 ? 0 : 1]!;
      if (!free(z, y, 1.0, 0.5, 0.1)) continue;
      const rows = rand() < 0.5 ? [[-0.22, 0.24], [0]] : [[0], [-0.24, 0.23], [0.02]];
      rows.forEach((row, k) => {
        for (const o of row)
          b.add(mat, new THREE.PlaneGeometry(0.42, 0.14), 0.012, y + (k - 0.5) * 0.18, z + o, {
            frame: f,
            ry: Math.PI / 2,
          });
      });
    }
  }
}
