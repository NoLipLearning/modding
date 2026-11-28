import { roomAt, type Level, type Vec3 } from '@ci/shared';
import { raycast, type World } from '@ci/sim';

/**
 * Room acoustics: which kind of space the listener is in (picks the reverb) and whether a wall or
 * closed door lies between the listener and a sound (muffles it). The decisions are pure; the live
 * bits at the bottom only remember the world and the listener between frames.
 */
export type Space = 'outdoors' | 'small' | 'hall';

/** Rooms with more floor than this (square metres) sound like a hall, or any room named like one. */
export const HALL_AREA = 28;
const HALL_NAME = /hall|corridor|lobby|warehouse|garage|gym|atrium/i;

/** The kind of space around (x, z): outdoors when no interior room holds the point. */
export function classifySpace(level: Level, x: number, z: number): Space {
  const id = roomAt(level, x, z);
  if (id === null) return 'outdoors';
  const room = level.interior?.rooms.find((r) => r.id === id);
  if (!room) return 'small';
  const area = room.areas.reduce((s, a) => s + (a.maxX - a.minX) * (a.maxZ - a.minZ), 0);
  return area >= HALL_AREA || HALL_NAME.test(room.name) ? 'hall' : 'small';
}

/** How a sound behind a wall or closed door is changed: quieter and low-passed (0 cutoff = untouched). */
export const MUFFLE = { gain: 0.4, cutoff: 650 };

/** What to do to a sound given whether something solid is in the way. */
export function occlusionFor(blocked: boolean): { gain: number; cutoff: number } {
  return blocked ? MUFFLE : CLEAR;
}
const CLEAR = { gain: 1, cutoff: 0 };

/** Remembers each source's last answer for `ttl` seconds so a source is tested only a few times a second. */
export class OcclusionCache {
  private readonly seen = new Map<string, { at: number; blocked: boolean }>();
  constructor(
    private readonly now: () => number,
    private readonly ttl = 0.3,
  ) {}

  blocked(key: string, test: () => boolean): boolean {
    const t = this.now();
    const hit = this.seen.get(key);
    if (hit && t - hit.at < this.ttl) return hit.blocked;
    if (this.seen.size > 64) this.seen.clear();
    const blocked = test();
    this.seen.set(key, { at: t, blocked });
    return blocked;
  }
}

// Live state: the world being heard and where the ears are.
let world: World | null = null;
const ear: Vec3 = { x: 0, y: 1.6, z: 0 };
const cache = new OcclusionCache(() => performance.now() / 1000);
let space: Space = 'outdoors';
let spaceAt = -1;
/** How often (seconds) the listener's space is looked up again. */
const SPACE_EVERY = 0.25;

/** Called every frame with the world and the camera position; cheap (the space lookup is throttled). */
export function tickAcoustics(w: World, pos: { x: number; y: number; z: number }): Space {
  world = w;
  ear.x = pos.x;
  ear.y = pos.y;
  ear.z = pos.z;
  const t = performance.now() / 1000;
  if (t - spaceAt >= SPACE_EVERY || t < spaceAt) {
    spaceAt = t;
    space = classifySpace(w.level, pos.x, pos.z);
  }
  return space;
}

export const listenerSpace = (): Space => space;

/** Where the listener's ears are (for distance checks). */
export const listenerPos = (): Readonly<Vec3> => ear;

/** True when a wall or closed door stands between the listener and (x, y, z). `key` names the source for caching. */
export function isOccluded(key: string, x: number, y: number, z: number): boolean {
  const w = world;
  if (!w) return false;
  return cache.blocked(key, () => {
    const dx = x - ear.x;
    const dy = y - ear.y;
    const dz = z - ear.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.5) return false;
    const hit = raycast(w, ear, { x: dx, y: dy, z: dz }, dist - 0.05, { driver: false, civilians: false });
    return !!hit && hit.kind === 'world' && (hit.tag === 'wall' || hit.tag.startsWith('door:'));
  });
}

/** Muffling for a sound at (x, y, z): a shared result object, so do not keep it. */
export function occlusionAt(key: string, x: number, y: number, z: number): { gain: number; cutoff: number } {
  return occlusionFor(isOccluded(key, x, y, z));
}

/** Closer than this (metres) a gunshot rings in your ears; the ring fades in with nearness. */
export const RING_RANGE = 7;

/** How strongly a shot `dist` metres away rings (0 = not at all, 1 = right beside you). */
export function ringStrength(dist: number): number {
  return Math.max(0, Math.min(1, 1 - dist / RING_RANGE));
}
