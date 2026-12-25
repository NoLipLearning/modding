import { dist2d, levelGeometry, roomAt, type Level, type Vec3 } from '@ci/shared';
import { lineOfSight } from './raycast';
import { eyeOf } from './player';
import { bump } from './driver/mood';
import { driverSay } from './driver/actions';
import type { DriverState, World } from './types';
import { say } from './dialogue/floor';

/** Sample spacing, height, how wide the bodycam "sees", how far, and how much of a room must be seen. */
const GRID = 0.75;
const SAMPLE_Y = 1.0;
const VIEW_HALF = 1.0;
const RANGE = 14;
export const CLEAR_SHARE = 0.85;
const CHECK_EVERY = 3;

/** The suspect counts as under control in these states (a room can be cleared with them in it). */
const CONTROLLED: readonly DriverState[] = ['cuffed', 'prone', 'kneeling', 'tased', 'down'];

export type RoomState = { id: string; seen: boolean[]; cleared: boolean };

type RoomSamples = { id: string; name: string; points: Vec3[] };
const cache = new WeakMap<Level, RoomSamples[]>();

/** Grid points across every clearable room's floor (not inside furniture or walls), cached per level. */
export function roomSamples(level: Level): RoomSamples[] {
  const hit = cache.get(level);
  if (hit) return hit;
  const solids = levelGeometry(level).solids;
  const free = (x: number, z: number) =>
    !solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
  const out = (level.interior?.rooms ?? [])
    .filter((r) => r.clearable !== false)
    .map((r) => {
      const points: Vec3[] = [];
      for (const a of r.areas)
        for (let x = a.minX + GRID / 2; x < a.maxX; x += GRID)
          for (let z = a.minZ + GRID / 2; z < a.maxZ; z += GRID)
            if (free(x, z)) points.push({ x, y: SAMPLE_Y, z });
      return { id: r.id, name: r.name, points };
    })
    .filter((r) => r.points.length > 0);
  cache.set(level, out);
  return out;
}

export function initRooms(level: Level): RoomState[] {
  return roomSamples(level).map((r) => ({ id: r.id, seen: r.points.map(() => false), cleared: false }));
}

/** Share of a room's floor the officer has seen so far (0-1). */
export function roomSeen(st: RoomState): number {
  let n = 0;
  for (const x of st.seen) if (x) n++;
  return st.seen.length ? n / st.seen.length : 1;
}

/**
 * Marks what the bodycam can see, and clears a room once most of it has been seen and the
 * suspect isn't loose inside it. The officer calls it out ("Kitchen clear!").
 */
export function updateRooms(world: World): void {
  if (!world.rooms.length || world.tick % CHECK_EVERY !== 0 || !world.officer.alive) return;
  const o = world.officer;
  const eye = eyeOf(o);
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  const cosHalf = Math.cos(VIEW_HALF);
  const samples = roomSamples(world.level);
  const d = world.driver;
  const suspectRoom = roomAt(world.level, d.pos.x, d.pos.z);
  samples.forEach((r, ri) => {
    const st = world.rooms[ri]!;
    if (st.cleared) return;
    r.points.forEach((p, i) => {
      if (st.seen[i]) return;
      const dx = p.x - eye.x;
      const dz = p.z - eye.z;
      const dist = Math.hypot(dx, dz);
      if (dist > RANGE) return;
      if (dist > 0.4 && (dx * fx + dz * fz) / dist < cosHalf) return;
      if (lineOfSight(world, eye, p)) st.seen[i] = true;
    });
    const loose = suspectRoom === r.id && !CONTROLLED.includes(d.state) && !d.escaped;
    if (!loose && roomSeen(st) >= CLEAR_SHARE) {
      st.cleared = true;
      world.events.push({ t: world.t, type: 'roomCleared', id: r.id, name: r.name });
      if (worthCalling(world, r.id)) say(world, { type: 'speak', who: 'officer', text: `${r.name} clear!` });
    }
  });
}

const COMPANY_M = 5;
/** Clearing rooms is for looking for somebody: not over a talk with them, nor with people standing there. */
function worthCalling(world: World, room: string): boolean {
  if (world.incident.scenes?.length && !CONTROLLED.includes(world.driver.state)) return false;
  return !world.civilians.some(
    (c) =>
      c.state !== 'gone' &&
      c.hp > 0 &&
      (roomAt(world.level, c.pos.x, c.pos.z) === room || dist2d(c.pos, world.officer.pos) < COMPANY_M),
  );
}

/** A kicked-in door startles a suspect who can see or hear it close by. */
export function startleFromKick(world: World, i: number): void {
  startle(world, i, 1, true);
}

/** One slamming shut goes right through a small house: he hears it in the next room too. He shouts about it once. */
export function startleFromSlam(world: World, i: number, aloud: boolean): void {
  startle(world, i, 0.6, aloud, true);
}

function startle(world: World, i: number, hard: number, aloud: boolean, through = false): void {
  const def = world.level.doors![i]!;
  const d = world.driver;
  const mid = {
    x: def.hinge.x + (Math.cos(def.rotY) * def.width) / 2,
    y: 1.2,
    z: def.hinge.z - (Math.sin(def.rotY) * def.width) / 2,
  };
  const dist = Math.hypot(d.pos.x - mid.x, d.pos.z - mid.z);
  if (dist > 8 || d.state === 'cuffed' || d.state === 'down' || d.state === 'in_car') return;
  const close = through || dist < 4 || lineOfSight(world, mid, { x: d.pos.x, y: 1.2, z: d.pos.z });
  if (!close) return;
  bump(world, 'fear', 12 * hard);
  bump(world, 'panic', 10 * hard);
  d.flinch = Math.max(d.flinch, 0.6 * hard);
  if (aloud) driverSay(world, 'Whoa! What the hell!', true);
}
