import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { seededRng } from '@ci/shared';
import { Batch } from './batch';
import { toonUnique } from './style';
import { kerbAt } from './terrain';

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const overlaps = (a: Rect, b: Rect) =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

/** How high a kerb stands (m). People walk level across it, so at 12 cm their shoes went through it. */
export const KERB = 0.05;
const LAWNS = [0x31502a, 0x2d4a27, 0x36562d, 0x2a4524, 0x34532c];

/**
 * The ground between the buildings, drawn only (nothing here blocks anyone): a lawn, driveway and
 * door path for every house, crosswalks and stop lines at every junction, a kerb along every
 * pavement, painted parking bays on `lots`, and road patches, manholes and puddles. Seeded by the
 * level id, so it is the same every time. One mesh per material, so it costs a handful of draws.
 */
export function buildGround(level: Level, root: THREE.Object3D): void {
  const rand = seededRng(`${level.id}:ground`);
  const surfaces = level.surfaces ?? [];
  const roads = surfaces.filter((s) => s.kind === 'road').map((s) => s.area);
  const paved = surfaces.filter((s) => s.kind !== 'road').map((s) => s.area);
  const b = new Batch();
  const mat = (color: number, extra: { polygonOffsetFactor?: number; polygonOffsetUnits?: number } = {}) =>
    toonUnique({ color, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...extra });
  const paint = mat(0xe8e2c8, { polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const drive = mat(0x8a877f);
  const patch = mat(0x2a2a30, { polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const manhole = mat(0x26262a, { polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const puddle = toonUnique({
    color: 0x1a2230,
    raw: true,
    transparent: true,
    opacity: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const kerb = toonUnique({ color: 0x8a8680 });
  const lawns = LAWNS.map((c) => toonUnique({ color: c, raw: true }));
  /** A flat rectangle on the ground. */
  const flat = (m: THREE.Material, r: Rect, y: number) => {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    if (w <= 0.01 || d <= 0.01) return;
    b.add(m, new THREE.PlaneGeometry(w, d), (r.minX + r.maxX) / 2, y, (r.minZ + r.maxZ) / 2, {
      rx: -Math.PI / 2,
    });
  };
  const disc = (m: THREE.Material, x: number, z: number, rx: number, rz: number, y: number, ry = 0) =>
    b.add(m, new THREE.CircleGeometry(1, 14).scale(rx, rz, 1), x, y, z, { rx: -Math.PI / 2, ry });
  const onRoad = (r: Rect) => roads.some((a) => overlaps(a, r));
  const onPaved = (r: Rect) => paved.some((a) => overlaps(a, r));

  // --- Houses: a lawn of their own, a driveway and a path from the door ----------------------
  for (const h of level.props.filter((p) => p.kind === 'house')) {
    const prm = (h.params ?? {}) as { w?: number; d?: number };
    const hw = (prm.w ?? 8) / 2;
    const hd = (prm.d ?? 8) / 2;
    const { x, z } = h.pos;
    // Work in the house's own space (front is +x), then turn each rectangle into the world. Houses
    // only turn in quarter turns, so a rectangle stays a rectangle.
    const c = Math.round(Math.cos(h.rotY ?? 0));
    const s = Math.round(Math.sin(h.rotY ?? 0));
    const world = (r: Rect): Rect => {
      const xs = [r.minX * c + r.minZ * s, r.maxX * c + r.maxZ * s];
      const zs = [-r.minX * s + r.minZ * c, -r.maxX * s + r.maxZ * c];
      return {
        minX: x + Math.min(...xs),
        maxX: x + Math.max(...xs),
        minZ: z + Math.min(...zs),
        maxZ: z + Math.max(...zs),
      };
    };
    // The lawn: the yard around the house, trimmed back from roads and pavements.
    const yard: Rect = world({ minX: -hw - 4, maxX: hw + 7, minZ: -hd - 4, maxZ: hd + 4 });
    for (const a of [...roads, ...paved]) {
      if (!overlaps(a, yard)) continue;
      // Trim the side the road is on.
      const cut = [a.minX - yard.minX, yard.maxX - a.maxX, a.minZ - yard.minZ, yard.maxZ - a.maxZ];
      const k = cut.indexOf(Math.max(...cut));
      if (k === 0) yard.maxX = Math.min(yard.maxX, a.minX);
      else if (k === 1) yard.minX = Math.max(yard.minX, a.maxX);
      else if (k === 2) yard.maxZ = Math.min(yard.maxZ, a.minZ);
      else yard.minZ = Math.max(yard.minZ, a.maxZ);
    }
    flat(lawns[Math.floor(rand() * lawns.length)]!, yard, 0.0);
    // Driveway and door path run out of the front (+x) toward the nearest pavement that way.
    let end = hw + 6;
    for (let t = hw + 1; t < hw + 30; t += 0.5) {
      const r = world({ minX: t, maxX: t + 0.5, minZ: 1.9, maxZ: 4.5 });
      if (onPaved(r) || onRoad(r)) {
        end = t;
        break;
      }
    }
    flat(drive, world({ minX: hw, maxX: end, minZ: 1.9, maxZ: 4.5 }), 0.003);
    flat(drive, world({ minX: hw, maxX: Math.min(end, hw + 30), minZ: -1.6, maxZ: -0.4 }), 0.003);
  }

  // --- Junctions: crosswalks and stop lines ----------------------------------------------------
  // Roads that meet end to end with the same width are one street with two names (Oak and Alder).
  const merged: Rect[] = [];
  for (const r of roads) {
    const same = merged.find(
      (m) =>
        (m.minZ === r.minZ && m.maxZ === r.maxZ && (m.maxX === r.minX || m.minX === r.maxX)) ||
        (m.minX === r.minX && m.maxX === r.maxX && (m.maxZ === r.minZ || m.minZ === r.maxZ)),
    );
    if (same) {
      same.minX = Math.min(same.minX, r.minX);
      same.maxX = Math.max(same.maxX, r.maxX);
      same.minZ = Math.min(same.minZ, r.minZ);
      same.maxZ = Math.max(same.maxZ, r.maxZ);
    } else merged.push({ ...r });
  }
  const tall = merged.filter((r) => r.maxZ - r.minZ > r.maxX - r.minX);
  const wide = merged.filter((r) => r.maxX - r.minX >= r.maxZ - r.minZ);
  const STRIPE = 0.55;
  for (const v of tall)
    for (const h of wide) {
      if (!overlaps(v, h)) continue;
      const box = { minX: v.minX, maxX: v.maxX, minZ: h.minZ, maxZ: h.maxZ };
      // North and south arms of the tall road (stripes run along z), if the road carries on.
      for (const side of [1, -1]) {
        const edge = side > 0 ? box.maxZ : box.minZ;
        if (side > 0 ? v.maxZ <= edge + 4 : v.minZ >= edge - 4) continue;
        for (let x = v.minX + 0.6; x + STRIPE < v.maxX - 0.4; x += STRIPE * 2)
          flat(
            paint,
            {
              minX: x,
              maxX: x + STRIPE,
              minZ: Math.min(edge, edge + side * 3),
              maxZ: Math.max(edge, edge + side * 3),
            },
            0.012,
          );
        const sz = edge + side * 3.6;
        const cx = (v.minX + v.maxX) / 2;
        flat(
          paint,
          side > 0
            ? { minX: cx, maxX: v.maxX - 0.3, minZ: sz, maxZ: sz + 0.4 }
            : { minX: v.minX + 0.3, maxX: cx, minZ: sz - 0.4, maxZ: sz },
          0.012,
        );
      }
      for (const side of [1, -1]) {
        const edge = side > 0 ? box.maxX : box.minX;
        if (side > 0 ? h.maxX <= edge + 4 : h.minX >= edge - 4) continue;
        for (let z = h.minZ + 0.6; z + STRIPE < h.maxZ - 0.4; z += STRIPE * 2)
          flat(
            paint,
            {
              minX: Math.min(edge, edge + side * 3),
              maxX: Math.max(edge, edge + side * 3),
              minZ: z,
              maxZ: z + STRIPE,
            },
            0.012,
          );
        const sx = edge + side * 3.6;
        const cz = (h.minZ + h.maxZ) / 2;
        flat(
          paint,
          side > 0
            ? { minX: sx, maxX: sx + 0.4, minZ: h.minZ + 0.3, maxZ: cz }
            : { minX: sx - 0.4, maxX: sx, minZ: cz, maxZ: h.maxZ - 0.3 },
          0.012,
        );
      }
    }

  // --- Kerbs: a low raised edge where a pavement meets a road ----------------------------------
  for (const s of surfaces.filter((x) => x.kind === 'concrete')) {
    const a = s.area;
    for (const r of roads) {
      // Touching along a long edge: build the kerb on the shared line, broken where other roads cross.
      const alongZ = a.maxZ - a.minZ > a.maxX - a.minX;
      const touch = alongZ
        ? Math.abs(a.maxX - r.minX) < 0.05
          ? r.minX
          : Math.abs(a.minX - r.maxX) < 0.05
            ? r.maxX
            : null
        : Math.abs(a.maxZ - r.minZ) < 0.05
          ? r.minZ
          : Math.abs(a.minZ - r.maxZ) < 0.05
            ? r.maxZ
            : null;
      if (touch === null) continue;
      const lo = Math.max(alongZ ? a.minZ : a.minX, alongZ ? r.minZ : r.minX);
      const hi = Math.min(alongZ ? a.maxZ : a.maxX, alongZ ? r.maxZ : r.maxX);
      // Gaps where a crossing road runs through the pavement.
      const gaps = roads
        .filter((o) => o !== r && overlaps(o, a))
        .map((o) => (alongZ ? [o.minZ, o.maxZ] : [o.minX, o.maxX]) as [number, number])
        .sort((p, q) => p[0] - q[0]);
      let t = lo;
      for (const [g0, g1] of [...gaps, [hi, hi] as [number, number]]) {
        const t1 = Math.min(g0, hi);
        if (t1 - t > 0.5) {
          const len = t1 - t;
          const mid = (t + t1) / 2;
          kerbAt(alongZ ? touch : mid, alongZ ? mid : touch, alongZ ? 0.18 : len, alongZ ? len : 0.18);
          if (alongZ) b.box(kerb, 0.18, KERB, len, touch, KERB / 2, mid);
          else b.box(kerb, len, KERB, 0.18, mid, KERB / 2, touch);
        }
        t = Math.max(t, g1);
      }
    }
  }

  // --- Parking bays on lots ---------------------------------------------------------------------
  for (const lot of level.lots ?? []) {
    if (lot.kind !== 'parking') continue;
    const a = lot.area;
    const f = lot.facing ?? 's';
    const alongX = f === 'n' || f === 's';
    const lo = alongX ? a.minX : a.minZ;
    const hi = alongX ? a.maxX : a.maxZ;
    const depth = Math.min(5, alongX ? a.maxZ - a.minZ : a.maxX - a.minX);
    for (let t = lo; t <= hi + 0.01; t += 2.6) {
      const line: Rect = alongX
        ? f === 's'
          ? { minX: t - 0.06, maxX: t + 0.06, minZ: a.minZ, maxZ: a.minZ + depth }
          : { minX: t - 0.06, maxX: t + 0.06, minZ: a.maxZ - depth, maxZ: a.maxZ }
        : f === 'w'
          ? { minX: a.minX, maxX: a.minX + depth, minZ: t - 0.06, maxZ: t + 0.06 }
          : { minX: a.maxX - depth, maxX: a.maxX, minZ: t - 0.06, maxZ: t + 0.06 };
      flat(paint, line, 0.012);
    }
  }

  // --- Roads: patches, manholes and puddles ------------------------------------------------------
  for (const r of roads) {
    const alongZ = r.maxZ - r.minZ > r.maxX - r.minX;
    const len = alongZ ? r.maxZ - r.minZ : r.maxX - r.minX;
    const across = alongZ ? r.maxX - r.minX : r.maxZ - r.minZ;
    const at = (t: number, s: number) =>
      alongZ ? { x: r.minX + s, z: r.minZ + t } : { x: r.minX + t, z: r.minZ + s };
    const inJunction = (x: number, z: number) =>
      roads.some((o) => o !== r && x > o.minX - 3 && x < o.maxX + 3 && z > o.minZ - 3 && z < o.maxZ + 3);
    for (let t = 6 + rand() * 20; t < len - 4; t += 18 + rand() * 26) {
      const p = at(t, 0.8 + rand() * (across - 1.6));
      if (inJunction(p.x, p.z)) continue;
      const k = rand();
      if (k < 0.45) {
        const pw = 1 + rand() * 2.4;
        const pd = 0.8 + rand() * 1.6;
        flat(
          patch,
          { minX: p.x - pw / 2, maxX: p.x + pw / 2, minZ: p.z - pd / 2, maxZ: p.z + pd / 2 },
          0.007,
        );
      } else if (k < 0.75) {
        const q = at(t, across * (rand() < 0.5 ? 0.3 : 0.7));
        disc(manhole, q.x, q.z, 0.4, 0.4, 0.011);
      } else {
        disc(puddle, p.x, p.z, 0.8 + rand() * 1.4, 0.5 + rand() * 0.8, 0.013, rand() * Math.PI);
      }
    }
  }
  const g = new THREE.Group();
  g.name = 'ground';
  b.flush(g, false);
  root.add(g);
}
