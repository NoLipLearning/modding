import { roomAt, type Level, type Vec3 } from '@ci/shared';
import { findPath, raycast, type World } from '@ci/sim';

/**
 * Room acoustics: which kind of space the listener is in (picks the reverb) and whether a wall or
 * closed door lies between the listener and a sound (muffles it, and bends it through the open doorway). The decisions are pure; the live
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

/** How a sound reaches the ears: how much of it is left, the low-pass (0 = untouched), and where it seems to come from. */
export type Heard = { gain: number; cutoff: number; at: Vec3 };

/** Farther off than this (metres) nobody works out which doorway a sound came through. */
const DOORWAY_REACH = 25;
/** What one corner on the way takes off a sound: a little of its loudness and its top. */
const CORNER = { gain: 0.85, cutoff: 4200 };
/** Ears and mouths, for checking what stands between two points of the way. */
const HEAD_Y = 1.45;

/** The first wall or shut door between two points, or null. */
function between(w: World, a: Vec3, b: Vec3): 'wall' | 'door' | null {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const dist = Math.hypot(d.x, d.y, d.z);
  if (dist < 0.5) return null;
  const hit = raycast(w, a, d, dist - 0.05, { driver: false, civilians: false });
  if (hit?.kind !== 'world') return null;
  if (hit.tag === 'wall') return 'wall';
  if (!hit.tag.startsWith('door:')) return null;
  // The leaf of a door that stands open is in nobody's way: the sound goes round it.
  const i = (w.level.doors ?? []).findIndex((d) => hit.tag === `door:${d.id}`);
  return w.doors[i]?.open ? 'wall' : 'door';
}

/**
 * How a sound at `from` is heard at `ear` (Eric, Dec 24: "I can just tell the person is in the other
 * room"). In the open it is untouched. From another room with a way through, it comes out of the
 * doorway, a little duller for every corner. With the door shut only the dull part gets through the wall.
 */
export function heardFrom(w: World, ear: Vec3, from: Vec3): Heard {
  if (!between(w, ear, from)) return { gain: 1, cutoff: 0, at: from };
  const throughWall: Heard = { ...MUFFLE, at: from };
  const straight = Math.hypot(from.x - ear.x, from.z - ear.z);
  if (straight > DOORWAY_REACH) return throughWall;
  const way = findPath(w.level, from, ear);
  if (!way) return throughWall;
  const pts = [from, ...way].map((p) => ({ x: p.x, y: HEAD_Y, z: p.z }));
  let long = 0;
  for (let i = 1; i < pts.length; i++) {
    long += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
    if (between(w, pts[i - 1]!, pts[i]!) === 'door') return throughWall;
  }
  // All the way around the house is no shorter for the ear than the wall itself.
  if (long > straight * 2 + 6) return throughWall;
  // The first point along the way the ears can see: the doorway it comes out of.
  let turn = 1;
  while (turn < pts.length - 1 && between(w, ear, pts[turn]!)) turn++;
  const door = pts[turn]!;
  const k = long / (Math.hypot(door.x - ear.x, door.z - ear.z) || 1);
  return {
    gain: Math.max(MUFFLE.gain * 1.3, CORNER.gain ** turn),
    cutoff: Math.max(MUFFLE.cutoff * 1.6, CORNER.cutoff / turn),
    at: { x: ear.x + (door.x - ear.x) * k, y: from.y, z: ear.z + (door.z - ear.z) * k },
  };
}

/** Remembers each source's last answer for `ttl` seconds so a source is tested only a few times a second. */
export class HeardCache {
  private readonly seen = new Map<string, { t: number; heard: Heard }>();
  constructor(
    private readonly now: () => number,
    private readonly ttl = 0.3,
  ) {}

  get(key: string, test: () => Heard): Heard {
    const t = this.now();
    const hit = this.seen.get(key);
    if (hit && t - hit.t < this.ttl) return hit.heard;
    if (this.seen.size > 64) this.seen.clear();
    const heard = test();
    this.seen.set(key, { t, heard });
    return heard;
  }
}

// Live state: the world being heard and where the ears are.
let world: World | null = null;
const ear: Vec3 = { x: 0, y: 1.6, z: 0 };
const cache = new HeardCache(() => performance.now() / 1000);
let space: Space = 'outdoors';
let spaceAt = -1;
/** How often (seconds) the listener's space is looked up again. */
const SPACE_EVERY = 0.25;

/** Voices being said right now: each works out again how it is heard, a few times a second. */
const following = new Set<() => void>();
/** Keeps a voice up to date until the returned function is called. */
export function follow(update: () => void): () => void {
  following.add(update);
  return () => following.delete(update);
}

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
    // Voices still talking: a door that opens, or a step around the corner, is heard mid-sentence.
    for (const f of following) f();
  }
  return space;
}

export const listenerSpace = (): Space => space;

/** Where the listener's ears are (for distance checks). */
export const listenerPos = (): Readonly<Vec3> => ear;

/** Muffling and direction for a sound at (x, y, z), from wherever the ears are now. */
export function occlusionAt(key: string, x: number, y: number, z: number): Heard {
  const from = { x, y, z };
  const w = world;
  if (!w) return { gain: 1, cutoff: 0, at: from };
  // The place is part of the name: two people of one kind never share an answer.
  return cache.get(`${key}@${x.toFixed(1)},${z.toFixed(1)}`, () => heardFrom(w, ear, from));
}

/** Closer than this (metres) a gunshot rings in your ears; the ring fades in with nearness. */
export const RING_RANGE = 7;

/** How strongly a shot `dist` metres away rings (0 = not at all, 1 = right beside you). */
export function ringStrength(dist: number): number {
  return Math.max(0, Math.min(1, 1 - dist / RING_RANGE));
}
