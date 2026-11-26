import { FURNITURE, quarterTurns, type FurnitureKind, type Level } from '@ci/shared';

/** What the editor has picked: a piece of furniture, a prop, a wall or a named point. */
export type Pick =
  | { t: 'furniture'; i: number }
  | { t: 'prop'; i: number }
  | { t: 'wall'; i: number }
  | { t: 'place'; i: number }
  | { t: 'point'; name: string; site?: string };

type XZ = { x: number; z: number };

/** The level as the editor holds it, with an undo stack of earlier versions. */
export type EditState = { level: Level; undo: Level[] };

export const editState = (level: Level): EditState => ({ level: structuredClone(level), undo: [] });

/** Applies `fn` to a copy of the level, keeping the old one for undo. */
function change(s: EditState, fn: (l: Level) => void): void {
  s.undo.push(s.level);
  if (s.undo.length > 100) s.undo.shift();
  const next = structuredClone(s.level);
  fn(next);
  s.level = next;
}

export function undo(s: EditState): boolean {
  const prev = s.undo.pop();
  if (!prev) return false;
  s.level = prev;
  return true;
}

/** Rough footprint radius of a prop, for picking. */
function propRadius(p: Level['props'][number]): number {
  if (p.kind === 'block') {
    const w = Number(p.params?.w ?? 1);
    const d = Number(p.params?.d ?? 1);
    return Math.max(w, d) / 2;
  }
  return p.kind === 'car' || p.kind === 'house' ? 2 : 0.6;
}

/** Every point a level names, with the site it belongs to (if any). */
export function allPoints(l: Level): { name: string; site?: string; at: XZ }[] {
  const out: { name: string; site?: string; at: XZ }[] = [];
  for (const [name, at] of Object.entries(l.points)) out.push({ name, at });
  for (const s of l.sites ?? [])
    for (const [name, at] of Object.entries(s.points ?? {})) out.push({ name, site: s.id, at });
  return out;
}

/** Distance from (x, z) to a wall segment. */
function wallDist(w: { from: XZ; to: XZ }, x: number, z: number): number {
  const dx = w.to.x - w.from.x;
  const dz = w.to.z - w.from.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - w.from.x) * dx + (z - w.from.z) * dz) / len2));
  return Math.hypot(x - (w.from.x + t * dx), z - (w.from.z + t * dz));
}

/**
 * The thing under (x, z), within `r` metres: points first (they're small), then furniture,
 * props and walls.
 */
export function pickAt(l: Level, x: number, z: number, r = 0.5): Pick | null {
  let best: { p: Pick; d: number } | null = null;
  const consider = (p: Pick, d: number) => {
    if (!best || d < best.d) best = { p, d };
  };
  for (const pt of allPoints(l)) {
    const d = Math.hypot(pt.at.x - x, pt.at.z - z);
    if (d < r) consider({ t: 'point', name: pt.name, ...(pt.site ? { site: pt.site } : {}) }, d - 1);
  }
  if (best) return (best as { p: Pick }).p;
  (l.place ?? []).forEach((b, i) => {
    const d = Math.hypot(b.at.x - x, b.at.z - z);
    if (d < r * 1.6) consider({ t: 'place', i }, d);
  });
  if (best) return (best as { p: Pick }).p;
  (l.interior?.furniture ?? []).forEach((f, i) => {
    const spec = FURNITURE[f.kind];
    const [w, d] = quarterTurns(f.rotY) % 2 ? [spec.d, spec.w] : [spec.w, spec.d];
    if (Math.abs(f.pos.x - x) <= w / 2 + 0.1 && Math.abs(f.pos.z - z) <= d / 2 + 0.1)
      consider({ t: 'furniture', i }, Math.hypot(f.pos.x - x, f.pos.z - z));
  });
  if (best) return (best as { p: Pick }).p;
  l.props.forEach((p, i) => {
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    if (d <= propRadius(p) + r * 0.5) consider({ t: 'prop', i }, d);
  });
  if (best) return (best as { p: Pick }).p;
  (l.interior?.walls ?? []).forEach((w, i) => {
    const d = wallDist(w, x, z);
    if (d < r * 0.6) consider({ t: 'wall', i }, d);
  });
  return best ? (best as { p: Pick }).p : null;
}

/** Where the picked thing is (a wall's middle). */
export function pickPos(l: Level, p: Pick): XZ | null {
  if (p.t === 'furniture') return l.interior?.furniture[p.i]?.pos ?? null;
  if (p.t === 'prop') return l.props[p.i]?.pos ?? null;
  if (p.t === 'place') return l.place?.[p.i]?.at ?? null;
  if (p.t === 'wall') {
    const w = l.interior?.walls[p.i];
    return w ? { x: (w.from.x + w.to.x) / 2, z: (w.from.z + w.to.z) / 2 } : null;
  }
  return pointRef(l, p) ?? null;
}

function pointRef(l: Level, p: Extract<Pick, { t: 'point' }>): XZ | undefined {
  if (!p.site) return l.points[p.name];
  return l.sites?.find((s) => s.id === p.site)?.points?.[p.name];
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * Moves the picked thing by (dx, dz). A greybox block keeps the collider and solid that stand
 * on the same footprint with it, so it still blocks where it's drawn.
 */
export function movePick(s: EditState, p: Pick, dx: number, dz: number): void {
  change(s, (l) => {
    if (p.t === 'furniture') {
      const f = l.interior!.furniture[p.i]!;
      f.pos.x += dx;
      f.pos.z += dz;
    } else if (p.t === 'prop') {
      const pr = l.props[p.i]!;
      if (pr.kind === 'block') {
        for (const c of l.colliders)
          if (near(c.center.x, pr.pos.x) && near(c.center.z, pr.pos.z)) {
            c.center.x += dx;
            c.center.z += dz;
          }
        const w = Number(pr.params?.w ?? 1) / 2;
        const d = Number(pr.params?.d ?? 1) / 2;
        for (const so of l.solids)
          if (near(so.minX, pr.pos.x - w) && near(so.maxZ, pr.pos.z + d)) {
            so.minX += dx;
            so.maxX += dx;
            so.minZ += dz;
            so.maxZ += dz;
          }
      }
      pr.pos.x += dx;
      pr.pos.z += dz;
    } else if (p.t === 'place') {
      const b = l.place![p.i]!;
      b.at = { x: b.at.x + dx, z: b.at.z + dz };
    } else if (p.t === 'wall') {
      const wall = l.interior!.walls[p.i]!;
      wall.from = { x: wall.from.x + dx, z: wall.from.z + dz };
      wall.to = { x: wall.to.x + dx, z: wall.to.z + dz };
    } else {
      const pt = pointRef(l, p);
      if (pt) {
        pt.x += dx;
        pt.z += dz;
      }
    }
  });
}

/** Turns the picked thing a quarter turn (furniture, walls about their middle) or 15° (props). */
export function rotatePick(s: EditState, p: Pick): void {
  // Placed buildings can't turn yet (see placeBuildings); points have no heading.
  if (p.t === 'point' || p.t === 'place') return;
  change(s, (l) => {
    if (p.t === 'furniture') {
      const f = l.interior!.furniture[p.i]!;
      f.rotY = ((quarterTurns(f.rotY) + 1) % 4) * (Math.PI / 2);
    } else if (p.t === 'prop') {
      const pr = l.props[p.i]!;
      pr.rotY = ((pr.rotY ?? 0) + Math.PI / 12) % (Math.PI * 2);
    } else {
      const wall = l.interior!.walls[p.i]!;
      const c = { x: (wall.from.x + wall.to.x) / 2, z: (wall.from.z + wall.to.z) / 2 };
      const turn = (q: XZ) => ({ x: c.x - (q.z - c.z), z: c.z + (q.x - c.x) });
      wall.from = turn(wall.from);
      wall.to = turn(wall.to);
    }
  });
}

/** Removes the picked thing. Named points stay (missions need them); returns false for those. */
export function removePick(s: EditState, p: Pick): boolean {
  if (p.t === 'point') return false;
  change(s, (l) => {
    if (p.t === 'furniture') l.interior!.furniture.splice(p.i, 1);
    else if (p.t === 'prop') l.props.splice(p.i, 1);
    else if (p.t === 'place') l.place!.splice(p.i, 1);
    else l.interior!.walls.splice(p.i, 1);
  });
  return true;
}

/** Adds a piece of furniture at (x, z) and returns its pick. Makes an empty interior if needed. */
export function addFurniture(s: EditState, kind: FurnitureKind, at: XZ): Pick {
  change(s, (l) => {
    l.interior ??= { height: 2.7, ceiling: true, walls: [], floors: [], rooms: [], furniture: [] };
    l.interior.furniture.push({ kind, pos: { x: at.x, y: 0, z: at.z } });
  });
  return { t: 'furniture', i: s.level.interior!.furniture.length - 1 };
}

/** Adds a wall 3 m long along X from (x, z). */
export function addWall(s: EditState, at: XZ): Pick {
  change(s, (l) => {
    l.interior ??= { height: 2.7, ceiling: true, walls: [], floors: [], rooms: [], furniture: [] };
    l.interior.walls.push({ from: { x: at.x, z: at.z }, to: { x: at.x + 3, z: at.z } });
  });
  return { t: 'wall', i: s.level.interior!.walls.length - 1 };
}

/** Adds a greybox block (1 × 1 × 1 m) with its collider and solid. */
export function addBlock(s: EditState, at: XZ): Pick {
  change(s, (l) => {
    l.props.push({
      kind: 'block',
      pos: { x: at.x, y: 0, z: at.z },
      params: { w: 1, h: 1, d: 1, color: 0x9a9a9a },
    });
    l.colliders.push({
      center: { x: at.x, y: 0.5, z: at.z },
      half: { x: 0.5, y: 0.5, z: 0.5 },
      tag: 'block',
    });
    l.solids.push({ minX: at.x - 0.5, maxX: at.x + 0.5, minZ: at.z - 0.5, maxZ: at.z + 0.5 });
  });
  return { t: 'prop', i: s.level.props.length - 1 };
}

/** A short label for the picked thing, for the editor's status line. */
export function pickLabel(l: Level, p: Pick): string {
  if (p.t === 'furniture') return `Furniture: ${l.interior?.furniture[p.i]?.kind ?? '?'}`;
  if (p.t === 'prop')
    return `Prop: ${l.props[p.i]?.kind ?? '?'}${l.props[p.i]?.id ? ` (${l.props[p.i]!.id})` : ''}`;
  if (p.t === 'wall') return 'Wall';
  if (p.t === 'place') return `Building: ${l.place?.[p.i]?.id ?? '?'} (from ${l.place?.[p.i]?.level ?? '?'})`;
  return `Point: ${p.name}${p.site ? ` (site ${p.site})` : ''}`;
}
