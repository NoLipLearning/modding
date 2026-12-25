import { levelGeometry, type Level, type Vec3 } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { sfx, type FallSurface } from './sfx';

/** What a thing in the level sounds like with somebody landing on it or against it, by its tag. */
const SOUNDS: Record<string, FallSurface> = {
  bin: 'bin',
  trashcan: 'bin',
  car: 'car',
  pump: 'car',
  wagon: 'car',
  fence: 'fence',
};
/** How far from a body's hips a thing can be and still be what they hit (metres). */
const REACH = 0.45;
/** A car on the move: half its length and width, and how high the hood is. Lying beside one is just the road. */
const CAR = { long: 2.25, wide: 0.95, hood: 0.55 };

type Thing = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: number;
  top: number;
  kind: FallSurface;
};
const known = new WeakMap<Level, Thing[]>();

/** Everything in a level that isn't plain ground to land on. Read once per level. */
function things(level: Level): Thing[] {
  let list = known.get(level);
  if (list) return list;
  list = levelGeometry(level).colliders.flatMap((c) => {
    const kind = SOUNDS[c.tag ?? ''];
    if (!kind) return [];
    return [
      {
        minX: c.center.x - c.half.x,
        maxX: c.center.x + c.half.x,
        minZ: c.center.z - c.half.z,
        maxZ: c.center.z + c.half.z,
        floor: c.center.y - c.half.y,
        top: c.center.y + c.half.y,
        kind,
      },
    ];
  });
  for (const e of level.edges ?? [])
    if (e.kind === 'water' && e.area) list.push({ ...e.area, floor: 0, top: 0, kind: 'water' });
  // The pier and the boardwalk stand over it: those are boards.
  for (const e of level.edges ?? [])
    if ((e.kind === 'pier' || e.kind === 'boardwalk') && e.area)
      list.unshift({ ...e.area, floor: 0, top: 0, kind: 'ground' });
  known.set(level, list);
  return list;
}

/** What somebody whose hips came to rest at `at` landed on or against: `ground` when it is nothing special. */
export function landedOn(level: Level | undefined, at: Vec3, cars: Frame['cars'] = []): FallSurface {
  for (const c of cars ?? []) {
    const dx = at.x - c.pos.x;
    const dz = at.z - c.pos.z;
    const along = Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw));
    const across = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw));
    if (along < CAR.long && across < CAR.wide && at.y > c.pos.y + CAR.hood) return 'car';
  }
  if (!level) return 'ground';
  let best: FallSurface = 'ground';
  let near = REACH;
  for (const s of things(level)) {
    // In the water means in it: the boards beside it are dry. Everything else is hit from beside or above.
    if (s.kind === 'water' || s.kind === 'ground') {
      if (at.x > s.minX && at.x < s.maxX && at.z > s.minZ && at.z < s.maxZ && at.y < 0.2) return s.kind;
      continue;
    }
    if (at.y > s.top + 0.6) continue;
    if (s.kind === 'car' && at.y < s.floor + CAR.hood) continue;
    const d = Math.hypot(
      Math.max(s.minX - at.x, 0, at.x - s.maxX),
      Math.max(s.minZ - at.z, 0, at.z - s.maxZ),
    );
    if (d >= near) continue;
    near = d;
    best = s.kind;
  }
  return best;
}

/** The sound of a landing, for `createBodyFalls`. */
export const fallSound =
  (level: () => Level | undefined) =>
  (at: Vec3, f: Frame): void =>
    sfx.fall(landedOn(level(), at, f.cars), at);
