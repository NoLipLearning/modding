import type { Vec3 } from './math';
import type { Aabb2, Box, Color, FurnitureKind, Interior, Level, Wall } from './schemas';

/** A visible, solid block built from the interior kit (a run of wall, a lintel, a piece of furniture). */
export type Piece = {
  kind: 'wall' | 'lintel' | 'sill' | 'header' | 'furniture';
  center: Vec3;
  half: Vec3;
  color?: Color;
  /** For furniture: which kind, and its quarter-turn rotation (0-3). */
  furniture?: FurnitureKind;
  turns?: number;
};

/** Everything the sim and renderer need from a level's walls and furniture, derived once. */
export type LevelGeometry = {
  /** Walk-blocking footprints: the level's own plus walls, windows and furniture. */
  solids: Aabb2[];
  /** Bullet- and sight-blocking boxes: the level's own plus every piece (not window glass). */
  colliders: Box[];
  pieces: Piece[];
  /** Window glass panes (see-through, shoot-through). */
  glass: { center: Vec3; half: Vec3 }[];
};

export const WALL_THICK = 0.12;
export const DOOR_TOP = 2.1;
export const WINDOW_SILL = 0.9;
export const WINDOW_TOP = 2.0;

/** Footprint (w along X, d along Z, before rotation), height, and a default color, per furniture kind. */
export const FURNITURE: Record<FurnitureKind, { w: number; h: number; d: number; color: number }> = {
  sofa: { w: 2.0, h: 0.85, d: 0.9, color: 0x4a4f5a },
  armchair: { w: 0.9, h: 0.85, d: 0.9, color: 0x5a4a3e },
  table: { w: 1.4, h: 0.75, d: 0.8, color: 0x6b4a30 },
  chair: { w: 0.45, h: 0.9, d: 0.45, color: 0x6b4a30 },
  bed: { w: 1.6, h: 0.55, d: 2.05, color: 0x6f7c8c },
  counter: { w: 2.4, h: 0.92, d: 0.62, color: 0xb9b2a5 },
  fridge: { w: 0.75, h: 1.8, d: 0.7, color: 0xd8d8d4 },
  stove: { w: 0.76, h: 0.92, d: 0.64, color: 0x3a3a3c },
  tv: { w: 1.2, h: 0.75, d: 0.12, color: 0x101114 },
  shelf: { w: 1.0, h: 1.9, d: 0.35, color: 0x5d4632 },
  dresser: { w: 1.2, h: 0.9, d: 0.5, color: 0x5d4632 },
  toilet: { w: 0.4, h: 0.78, d: 0.7, color: 0xe8e8e4 },
  bathtub: { w: 1.7, h: 0.58, d: 0.75, color: 0xe8e8e4 },
  sink: { w: 0.6, h: 0.86, d: 0.48, color: 0xe8e8e4 },
  coffeeTable: { w: 1.1, h: 0.42, d: 0.55, color: 0x6b4a30 },
  /** Four coin washers bolted side by side. */
  washers: { w: 2.8, h: 1.0, d: 0.7, color: 0xe2e4e6 },
};

/** Quarter turns (0-3) for a rotation in radians. */
export const quarterTurns = (rotY = 0) => ((Math.round(rotY / (Math.PI / 2)) % 4) + 4) % 4;

/** Splits one wall into solid runs, lintels over doors, and sill/header around windows. */
function buildWall(wall: Wall, interior: Interior, out: LevelGeometry): void {
  const alongX = wall.from.z === wall.to.z;
  const len = alongX ? Math.abs(wall.to.x - wall.from.x) : Math.abs(wall.to.z - wall.from.z);
  const sign = (alongX ? wall.to.x - wall.from.x : wall.to.z - wall.from.z) >= 0 ? 1 : -1;
  const thick = wall.thick ?? WALL_THICK;
  const height = wall.height ?? interior.height;
  /** A box covering [a, b] along the wall and [y0, y1] up it. Ends of the wall grow by half the
   *  thickness so corners close. */
  const box = (a: number, b: number, y0: number, y1: number) => {
    const ext0 = a <= 1e-6 ? thick / 2 : 0;
    const ext1 = b >= len - 1e-6 ? thick / 2 : 0;
    const lo = a - ext0;
    const hi = b + ext1;
    const mid = wall.from[alongX ? 'x' : 'z'] + sign * ((lo + hi) / 2);
    const halfLen = (hi - lo) / 2;
    const fixed = alongX ? wall.from.z : wall.from.x;
    const center = alongX ? { x: mid, y: (y0 + y1) / 2, z: fixed } : { x: fixed, y: (y0 + y1) / 2, z: mid };
    const half = alongX
      ? { x: halfLen, y: (y1 - y0) / 2, z: thick / 2 }
      : { x: thick / 2, y: (y1 - y0) / 2, z: halfLen };
    return { center, half };
  };
  const add = (kind: Piece['kind'], a: number, b: number, y0: number, y1: number, solid: boolean) => {
    if (b - a < 1e-6 || y1 - y0 < 1e-6) return;
    const { center, half } = box(a, b, y0, y1);
    out.pieces.push({ kind, center, half, ...(wall.color !== undefined ? { color: wall.color } : {}) });
    out.colliders.push({ center, half, tag: 'wall' });
    if (solid) out.solids.push(footprint(center, half));
  };
  let cursor = 0;
  const openings = [...(wall.openings ?? [])].sort((p, q) => p.at - q.at);
  for (const o of openings) {
    const a = Math.max(cursor, o.at);
    const b = Math.min(len, o.at + o.width);
    add('wall', cursor, a, 0, height, true);
    if (o.kind === 'window') {
      const sill = o.sill ?? WINDOW_SILL;
      const top = Math.min(height, o.top ?? WINDOW_TOP);
      add('sill', a, b, 0, sill, true);
      add('header', a, b, top, height, false);
      const g = box(a, b, sill, top);
      out.glass.push({ center: g.center, half: { ...g.half, [alongX ? 'z' : 'x']: 0.01 } });
    } else {
      add('lintel', a, b, Math.min(height, o.top ?? DOOR_TOP), height, false);
    }
    cursor = Math.max(cursor, b);
  }
  add('wall', cursor, len, 0, height, true);
}

const footprint = (c: Vec3, h: Vec3): Aabb2 => ({
  minX: c.x - h.x,
  maxX: c.x + h.x,
  minZ: c.z - h.z,
  maxZ: c.z + h.z,
});

const cache = new WeakMap<Level, LevelGeometry>();

/**
 * The level's solids and colliders with the interior kit expanded into plain boxes. The level file
 * keeps only the walls and furniture (what an editor writes); this is derived and cached per level.
 */
export function levelGeometry(level: Level): LevelGeometry {
  const hit = cache.get(level);
  if (hit) return hit;
  const out: LevelGeometry = {
    solids: [...level.solids],
    colliders: [...level.colliders],
    pieces: [],
    glass: [],
  };
  const inside = level.interior;
  if (inside) {
    for (const w of inside.walls) buildWall(w, inside, out);
    for (const f of inside.furniture) {
      const spec = FURNITURE[f.kind];
      const turns = quarterTurns(f.rotY);
      const [w, d] = turns % 2 ? [spec.d, spec.w] : [spec.w, spec.d];
      const center = { x: f.pos.x, y: f.pos.y + spec.h / 2, z: f.pos.z };
      const half = { x: w / 2, y: spec.h / 2, z: d / 2 };
      out.pieces.push({
        kind: 'furniture',
        center,
        half,
        furniture: f.kind,
        turns,
        color: f.color ?? spec.color,
      });
      out.colliders.push({ center, half, tag: `furniture:${f.kind}` });
      out.solids.push(footprint(center, half));
    }
  }
  cache.set(level, out);
  return out;
}

/** The interior room that contains (x, z), if any. */
export function roomAt(level: Level, x: number, z: number): string | null {
  for (const r of level.interior?.rooms ?? [])
    if (r.areas.some((a) => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ)) return r.id;
  return null;
}
