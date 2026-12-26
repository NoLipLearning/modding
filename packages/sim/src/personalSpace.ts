import type { Aabb2, Vec3 } from '@ci/shared';
import { solidsNearPoint } from './colliderGrid';
import { onGurney } from './ems';
import { walkable } from './nav';
import { collide } from './player';
import { geometryNow } from './stopCar';
import { DT, type World } from './types';

/** Two people with these big heads stand at least this far apart (m), or they are inside each other. */
export const ELBOW_ROOM = 0.7;

/**
 * Where somebody new can stand: at `p`, or, when somebody already does, the nearest spot next to them. (Two
 * walk-ons on one call used to be put on the very same spot, one inside the other: Eric, Dec 24.)
 */
export function freeSpot(world: World, p: Vec3, taken: readonly Vec3[]): Vec3 {
  const free = (q: Vec3) => taken.every((o) => Math.hypot(o.x - q.x, o.z - q.z) >= ELBOW_ROOM);
  if (free(p)) return { ...p };
  for (const far of [0.85, 1.2, 1.7])
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const q = { ...p, x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
      if (free(q) && walkable(world.level, p, q)) return q;
    }
  return { ...p };
}

/** How fast they make room for each other (m/s): a quick step aside. */
const ASIDE = 2;
/** Two people on their feet who got too close each step aside, unless there is a wall there. */
export function makeRoom(world: World, a: Vec3, b: Vec3, room = ELBOW_ROOM): void {
  let [dx, dz] = [b.x - a.x, b.z - a.z];
  let d = Math.hypot(dx, dz);
  if (d >= room) return;
  if (d < 0.01) [dx, dz, d] = [1, 0, 1];
  const step = Math.min((room - Math.hypot(b.x - a.x, b.z - a.z)) / 2, ASIDE * DT);
  for (const [p, k] of [
    [a, -step / d],
    [b, step / d],
  ] as const) {
    const to = { x: p.x + dx * k, y: p.y, z: p.z + dz * k };
    if (walkable(world.level, p, to)) Object.assign(p, { x: to.x, z: to.z });
  }
}

/** How much room somebody takes up on the floor (m), and how far from the hips a lying body still is one. */
const BODY = 0.26;
const LYING = 0.55;
/** Sitting, lying or leaning on it because the call has them there. */
const ON_IT: readonly string[] = [
  'sit',
  'slouch',
  'sitForward',
  'sitCross',
  'lean',
  'leanOver',
  'lie',
  'sitFloor',
];

const inside = (s: Aabb2, x: number, z: number, r: number) =>
  x > s.minX - r && x < s.maxX + r && z > s.minZ - r && z < s.maxZ + r;

/** The way out of the furniture somebody is standing in: the side they face, if there is room for them there. */
function wayOut(solids: readonly Aabb2[], p: Vec3, yaw: number): { x: number; z: number } | null {
  const s = solids.find((b) => inside(b, p.x, p.z, 0));
  if (!s) return null;
  const r = BODY + 0.02;
  let best: { x: number; z: number } | null = null;
  let least = Infinity;
  for (const [x, z] of [
    [s.minX - r, p.z],
    [s.maxX + r, p.z],
    [p.x, s.minZ - r],
    [p.x, s.maxZ + r],
  ] as const) {
    if (solids.some((b) => inside(b, x, z, BODY))) continue;
    const far = Math.hypot(x - p.x, z - p.z);
    const cost = far - 0.6 * (((x - p.x) * Math.sin(yaw) + (z - p.z) * Math.cos(yaw)) / (far || 1));
    if (cost < least) [least, best] = [cost, { x, z }];
  }
  return best;
}

/** People stand outside the edges a player is kept in: on a neighbour's side of a wall, say. */
export const ANYWHERE = { minX: -Infinity, maxX: Infinity, minZ: -Infinity, maxZ: Infinity };
type Placed = { pos: Vec3; yaw: number; stage?: { body?: string; move?: unknown } };

/**
 * Nobody stands, kneels or lies in a wall, a table or the sofa they just got up from: whoever does takes a
 * quick step out of it (Eric, Dec 24). Walking people already go round things; this is for the ones who are
 * put somewhere, get up, or go down where they are. Straight there on the first tick of a call.
 */
function stepOut(world: World, p: Placed, lying: boolean): void {
  if (p.pos.y < -1 || p.stage?.move) return;
  const near = solidsNearPoint(geometryNow(world).solids, p.pos.x, p.pos.z, 1.2);
  if (!near.length) return;
  let to = wayOut(near, p.pos, p.yaw);
  if (!to) {
    // Beside it, but too close; a body on the floor is long.
    const [sx, cx] = [Math.sin(p.yaw) * LYING, Math.cos(p.yaw) * LYING];
    to = { x: p.pos.x, z: p.pos.z };
    for (const k of lying ? [0, 1, -1] : [0]) {
      const at = { x: p.pos.x + sx * k, y: 0, z: p.pos.z + cx * k };
      const out = { ...at };
      collide(out, BODY, near, ANYWHERE);
      to.x += out.x - at.x;
      to.z += out.z - at.z;
    }
    // Out of one thing and into the next: better left where they are.
    if (near.some((b) => inside(b, to!.x, to!.z, BODY - 0.02))) return;
  }
  const [dx, dz] = [to.x - p.pos.x, to.z - p.pos.z];
  const d = Math.hypot(dx, dz);
  if (d < 0.005) return;
  const k = world.tick <= 1 ? 1 : Math.min(1, (ASIDE * DT) / d);
  p.pos.x += dx * k;
  p.pos.z += dz * k;
}

/**
 * Standing about and able to step aside, or scared on the floor and able to shuffle (Dec 26: a man on his knees
 * in the bar's back door was walked through); and how much room (m) they give: seen coming, so early.
 */
const ON_FEET: readonly string[] = ['idle', 'handsUp', 'film', 'argue', 'cower', 'kneel'];
const BY = 1;
/**
 * Whoever stands about in a doorway steps aside for the ones on their way out: in the bar fight two patrons
 * left through the lawyer who had just walked in by that door (Dec 24). Only the one standing moves.
 */
function letBy(world: World): void {
  const here = world.civilians.filter(
    (c) => c.state !== 'gone' && c.state !== 'down' && !world.bodies?.[c.id],
  );
  for (const c of here) {
    if (c.path.length || c.fighter || c.stage?.move || !ON_FEET.includes(c.state) || onGurney(world, c.id))
      continue;
    if (ON_IT.includes(c.stage?.body ?? '')) continue;
    for (const o of here)
      if (o.path.length && (o.goal === 'leave' || o.goal === 'flee') && Math.abs(o.pos.y - c.pos.y) < 1)
        stepAside(world, c.pos, o.pos, o.path[0]!);
  }
}

/**
 * Out of the line somebody walks, to the side they are already on: pushed straight away from them they only
 * went ahead of them through the door, slower, and were walked through. No room either side: straight away.
 */
function stepAside(world: World, p: Vec3, from: Vec3, to: Vec3): void {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const l = Math.hypot(dx, dz);
  const [px, pz] = [p.x - from.x, p.z - from.z];
  if (Math.hypot(px, pz) >= BY) return;
  const off = l > 0.01 ? (px * dz - pz * dx) / l : BY;
  if (l > 0.01 && Math.abs(off) < ELBOW_ROOM && px * dx + pz * dz > 0)
    for (const side of off < 0 ? [-1, 1] : [1, -1]) {
      const k = (side * ASIDE * DT) / l;
      const q = { x: p.x + dz * k, y: p.y, z: p.z - dx * k };
      if (!walkable(world.level, p, q)) continue;
      Object.assign(p, { x: q.x, z: q.z });
      return;
    }
  makeRoom(world, p, { ...from }, BY);
}

const FLOORED: readonly string[] = ['prone', 'cuffed'];
export function standClear(world: World): void {
  letBy(world);
  for (const c of world.civilians) {
    if (
      c.fighter ||
      c.path.length ||
      c.state === 'gone' ||
      c.state === 'down' ||
      world.bodies?.[c.id] ||
      onGurney(world, c.id)
    )
      continue;
    if (c.state === 'idle' && ON_IT.includes(c.stage?.body ?? '')) continue;
    stepOut(world, c, false);
  }
  for (const [k, d] of [world.driver, ...world.extras].entries()) {
    if (onGurney(world, k ? `extra${k}` : 'driver')) continue;
    if (d.ragdoll || d.loaded || d.state === 'in_car' || d.state === 'exiting' || d.state === 'down')
      continue;
    if (d.state === 'standing' && ON_IT.includes(d.stage?.body ?? '')) continue;
    stepOut(world, d, FLOORED.includes(d.state) && !d.onFeet);
  }
}
