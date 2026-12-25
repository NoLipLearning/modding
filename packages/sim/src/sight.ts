import type { Level, Vec3 } from '@ci/shared';
import { STOP_CAR } from './points';
import { driverSkeletonFromFrame, lineOfSight, ownBodyHides, suspectSkeleton, type Place } from './raycast';
import { eyeOf, LEAN_OFFSET } from './player';
import { apply, hitVolumes, type Skeleton } from './skeleton';
import type { Driver, Frame, Vehicle, World } from './types';

/**
 * What an officer or a camera can really see (Eric, Dec 24: no x-ray through walls). Everything that points
 * at somebody asks here first: the glow outline, the red circle in the video, the word KNIFE over the hint bar.
 * Walls, shut doors, furniture and car bodies hide things; car windows do not.
 */

type Body = Frame['driver'];
export type SightTarget = 'hand' | 'chest' | 'head';

/** Where that part of them is. The hand is the right one: weapons are held there. */
function partOf(s: Skeleton, part: SightTarget): Vec3 {
  if (part === 'hand') {
    const m = apply(s.handR.R, { x: 0, y: -0.08, z: 0.03 });
    return { x: s.handR.p.x + m.x, y: s.handR.p.y + m.y, z: s.handR.p.z + m.z };
  }
  const v = hitVolumes(s).find((h) => h.zone === (part === 'head' ? 'head' : 'torso'))!;
  return { x: (v.a.x + v.b.x) / 2, y: (v.a.y + v.b.y) / 2, z: (v.a.z + v.b.z) / 2 };
}

/** The far ends of what is in the hand: any of it sticking out past the hip or a door frame is in the picture. */
const HELD: Vec3[] = [
  { x: 0, y: -0.2, z: 0.04 },
  { x: 0, y: -0.1, z: 0.16 },
  { x: 0, y: -0.02, z: 0 },
];
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

/** Whether a point can be seen, through car windows too. */
export const clearView = (place: Place, from: Vec3, to: Vec3): boolean =>
  lineOfSight(place, from, to) || lineOfSight(place, from, to, true);

/** The officer can see some of this suspect: any part of the body, or the hand with the weapon in it. */
export function seesSuspect(world: World, d: Driver): boolean {
  const eye = eyeOf(world.officer);
  const s = suspectSkeleton(d);
  if ((['head', 'chest', 'hand'] as const).some((p) => clearView(world, eye, partOf(s, p)))) return true;
  // Lying behind something low, or half round a corner: a leg sticking out is still them.
  return hitVolumes(s).some(({ a, b }) =>
    clearView(world, eye, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }),
  );
}

/** The walls, doors and cars of a recording at one moment. */
function placeAt(level: Level, f: Frame): Place {
  return {
    level,
    site: null,
    doors: f.doors.map((angle) => ({ angle })) as World['doors'],
    cars: (f.cars ?? []).map((c, i) => ({ ...c, id: c.stopped ? STOP_CAR : `car${i}` })) as Vehicle[],
    ...(f.glass ? { glass: f.glass } : {}),
  };
}

/** Whether nothing solid stands between two points at a recorded moment. */
export const clearAt = (level: Level, f: Frame, from: Vec3, to: Vec3): boolean =>
  clearView(placeAt(level, f), from, to);

/** Whether a camera at `from` has a clear look at that part of a recorded suspect (not whether it points there). */
export function cameraSees(level: Level, f: Frame, from: Vec3, body: Body, part: SightTarget): boolean {
  const s = driverSkeletonFromFrame(body);
  const at = partOf(s, part);
  // The face blur errs on the side of blurring: any corner of the head showing counts.
  const spots =
    part === 'head'
      ? [
          at,
          ...[0.2, -0.2].flatMap((k) => [
            { ...at, x: at.x + k },
            { ...at, y: at.y + k },
            { ...at, z: at.z + k },
          ]),
        ]
      : part === 'hand'
        ? [at, ...HELD.map((h) => add(s.handR.p, apply(s.handR.R, h)))]
        : [at];
  const place = placeAt(level, f);
  return spots.some((p) => !(part === 'hand' && ownBodyHides(s, from, p)) && clearView(place, from, p));
}

/** Half the bodycam's picture, a little inside its edges, as slopes (74 degrees tall, 16 by 9). */
const TALL = Math.tan((37 * Math.PI) / 180) * 0.88;
const WIDE = (TALL * 16) / 9;
/** Further than this a knife is a few dots. */
const FAR = 30;

/** Whether that part of a recorded suspect is in an officer's bodycam picture: in the frame and not behind anything. */
export function bodycamSees(
  level: Level,
  f: Frame,
  o: Frame['officer'],
  body: Body,
  part: SightTarget,
): boolean {
  if (!o.alive || o.lying) return false;
  const [sy, cy, sp, cp] = [Math.sin(o.yaw), Math.cos(o.yaw), Math.sin(o.pitch), Math.cos(o.pitch)];
  const lean = (o.lean ?? 0) * LEAN_OFFSET;
  const eye = {
    x: o.pos.x + cy * lean - sy * 0.18,
    y: o.pos.y + (o.seated ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : 1.35),
    z: o.pos.z - sy * lean - cy * 0.18,
  };
  const p = partOf(driverSkeletonFromFrame(body), part);
  const [x, y, z] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
  const flat = -x * sy - z * cy;
  const ahead = flat * cp + y * sp;
  if (ahead < 0.15 || ahead > FAR) return false;
  if (Math.abs(x * cy - z * sy) > ahead * WIDE || Math.abs(y * cp - flat * sp) > ahead * TALL) return false;
  return cameraSees(level, f, eye, body, part);
}
