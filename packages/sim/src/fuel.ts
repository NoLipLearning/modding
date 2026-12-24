import { surfaceAt, type Vec3 } from '@ci/shared';
import { pointInBox } from './raycastTags';
import { geometryNow } from './stopCar';
import type { World } from './types';

/**
 * What burns. A fire only ever goes to something on this list, or over ground that burns (grass, floorboards,
 * carpet), and never through a wall. Petrol is the exception: a pump or a car leaks it, and it runs over anything.
 */
export type Fuel = 'pump' | 'car' | 'bin' | 'stove' | 'soft' | 'wood' | 'tree';
const FUEL: Record<string, Fuel> = {
  pump: 'pump',
  car: 'car',
  trashcan: 'bin',
  bin: 'bin',
  wood: 'wood',
  bench: 'wood',
  fence: 'wood',
  wagon: 'wood',
  tree: 'tree',
  'furniture:stove': 'stove',
  'furniture:counter': 'soft',
  'furniture:sofa': 'soft',
  'furniture:armchair': 'soft',
  'furniture:chair': 'soft',
  'furniture:bed': 'soft',
  'furniture:dresser': 'soft',
  'furniture:shelf': 'soft',
  'furniture:table': 'soft',
};
export const fuelOf = (tag: string | undefined): Fuel | null => (tag && FUEL[tag]) || null;

/** How far across each burns (metres, middle to edge). */
export const FUEL_SIZE: Record<Fuel, number> = {
  pump: 1.25,
  car: 1.35,
  bin: 0.55,
  stove: 0.7,
  soft: 0.8,
  wood: 0.75,
  tree: 0.9,
};

type Box = World['level']['colliders'][number];
/** Everything solid, the insides of buildings too (the level's own list leaves those out). */
export const solids = (world: World): readonly Box[] => geometryNow(world).colliders;

/** Where on a thing the fire sits: a car in its middle, a long fence at the end the fire came from. */
export function seatOn(b: Box, kind: Fuel, from: { x: number; z: number }): Vec3 {
  const near = (v: number, mid: number, half: number) => Math.max(mid - half, Math.min(mid + half, v));
  const top = b.center.y + b.half.y;
  const y =
    kind === 'pump' || kind === 'tree' || kind === 'wood'
      ? 0
      : kind === 'car'
        ? 0.75
        : Math.min(1, top * 0.9);
  if (kind === 'car' || kind === 'bin') return { x: b.center.x, y, z: b.center.z };
  return { x: near(from.x, b.center.x, b.half.x), y, z: near(from.z, b.center.z, b.half.z) };
}

export const groundBurns = (world: World, p: { x: number; z: number }): boolean =>
  /grass|wood|carpet/.test(surfaceAt(world.level, p.x, p.z));

/** A wall (not just a chair) stands between two places, `y` metres up. */
export function walled(
  world: World,
  a: { x: number; z: number },
  b: { x: number; z: number },
  y = 0.5,
): boolean {
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [z0, z1] = [Math.min(a.z, b.z), Math.max(a.z, b.z)];
  const near = solids(world).filter(
    (s) =>
      /^(wall|house|building)$/.test(s.tag ?? '') &&
      Math.abs(s.center.y - y) <= s.half.y &&
      s.center.x + s.half.x >= x0 &&
      s.center.x - s.half.x <= x1 &&
      s.center.z + s.half.z >= z0 &&
      s.center.z - s.half.z <= z1,
  );
  if (!near.length) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08));
  for (let k = 0; k <= n; k++) {
    const p = { x: a.x + ((b.x - a.x) * k) / n, y, z: a.z + ((b.z - a.z) * k) / n };
    if (near.some((s) => pointInBox(p, s, 0))) return true;
  }
  return false;
}
