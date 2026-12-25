import { dist2d, type Vec3 } from '@ci/shared';
import { doorSegment } from '../doors';
import { lineOfSight } from '../raycast';
import { CHEST_Y } from '../skeleton';
import type { Officer, World } from '../types';

/** An officer this far off when he bolts is not who he is running from: he has forgotten about that one. */
const FORGOTTEN_M = 6;
/** How near that officer has to be, and how squarely in his way, for him to try to stop. */
const MEET_M = 2.8;
const AHEAD = 0.35;
/** How far outside a door he makes for, and how far off it Unit 14 stands to watch it. */
const OUTSIDE_M = 1.6;
const WATCH_M = 2;

/** The doors he can leave by, each with the way out of it. */
function exits(world: World): { m: Vec3; out: Vec3 }[] {
  const from = world.driver.pos;
  return (world.incident.waysOut ?? []).flatMap((id) => {
    // Every house in town has a door called that: his is the nearest.
    const def = (world.level.doors ?? [])
      .filter((x) => x.id === id || x.id.endsWith(`:${id}`))
      .sort((x, y) => dist2d(x.hinge, from) - dist2d(y.hinge, from))[0];
    if (!def) return [];
    const [a, b] = doorSegment(def, 0);
    const m = { x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 };
    const across = { x: Math.sin(def.rotY), y: 0, z: Math.cos(def.rotY) };
    const side = (from.x - m.x) * across.x + (from.z - m.z) * across.z > 0 ? -1 : 1;
    return [{ m, out: { x: across.x * side, y: 0, z: across.z * side } }];
  });
}
const stepOut = (e: { m: Vec3; out: Vec3 }, far: number): Vec3 => ({
  x: e.m.x + e.out.x * far,
  y: 0,
  z: e.m.z + e.out.z * far,
});
const furthest = (all: { m: Vec3; out: Vec3 }[], from: Vec3) =>
  all.reduce((a, b) => (dist2d(b.m, from) > dist2d(a.m, from) ? b : a));

/** Where he is making for first: out of the door that the officer nearest to him is not at. */
export function wayOut(world: World): Vec3 | null {
  const d = world.driver;
  if (d.extra) return null;
  if (d.wayOut === undefined) {
    const all = exits(world);
    const near = world.officers
      .filter((o) => o.alive && !o.away && !o.ai)
      .sort((a, b) => dist2d(a.pos, d.pos) - dist2d(b.pos, d.pos))[0];
    d.wayOut = all.length < 2 || !near ? null : stepOut(furthest(all, near.pos), OUTSIDE_M);
  }
  if (d.wayOut && dist2d(d.pos, d.wayOut) < 0.7) d.wayOut = null;
  return d.wayOut;
}

/** He is running for the door this officer stands outside of, and does not know it. */
export function ambushAt(world: World, at: Vec3): boolean {
  const d = world.driver;
  return !!d.wayOut && !d.metOne && dist2d(at, d.wayOut) < MEET_M;
}

/** You take one door, Unit 14 takes the other: where he stands to watch it while the man is still inside. */
export function doorToWatch(world: World, lead: Vec3): Vec3 | null {
  const d = world.driver;
  if (d.fledOnce || d.escaped || world.mission.ended || !['standing', 'holding'].includes(d.state))
    return null;
  const all = exits(world);
  if (all.length < 2) return null;
  const e = furthest(all, lead);
  return stepOut(e, WATCH_M);
}

/**
 * One officer at the front door, one at the back (Eric, Dec 25). Somebody running from one officer comes
 * round the corner straight at another who was nowhere near when he set off. True once per suspect: after
 * that he knows. Unit 14 counts, so it works for an officer who came alone. A real call runs as it happened.
 */
export function headedOff(world: World): boolean {
  const d = world.driver;
  if (world.incident.real || world.horde || d.metOne) return false;
  const there = world.officers.map((o, i) => ({ o, i })).filter(({ o }) => o.alive && !o.down && !o.away);
  const chest = (p: { x: number; y: number; z: number }) => ({ x: p.x, y: p.y + CHEST_Y, z: p.z });
  const sees = (o: Officer) => lineOfSight(world, chest(d.pos), chest(o.pos));
  if (!d.forgot || d.t < 0.05)
    d.forgot = there.filter(({ o }) => dist2d(o.pos, d.pos) > FORGOTTEN_M || !sees(o)).map(({ i }) => i);
  const next = d.path[0];
  if (!next) return false;
  const run = Math.hypot(next.x - d.pos.x, next.z - d.pos.z) || 1;
  return there.some(({ o, i }) => {
    if (o.seated || !d.forgot!.includes(i)) return false;
    const far = dist2d(o.pos, d.pos);
    if (far > MEET_M) return false;
    const dot = (o.pos.x - d.pos.x) * (next.x - d.pos.x) + (o.pos.z - d.pos.z) * (next.z - d.pos.z);
    if (dot / (run * (far || 1)) < AHEAD) return false;
    if (!sees(o)) return false;
    d.metOne = true;
    return true;
  });
}
