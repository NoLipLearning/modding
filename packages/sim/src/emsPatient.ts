import { dist2d, wrapAngle, type Sex, type Vec3 } from '@ci/shared';
import { pointAt } from './points';
import { ahead, clearance, cotIn, GURNEY_REACH, standable, towards } from './emsCrew';
import { cotAcross, lyingAbout, overThem } from './cotPath';
import { findPath } from './nav';
import { kneelBeside, nobodyAt } from './emsBeside';
import type { EmsCall } from './ems';
import { P } from './ragdoll/body';
import { startRagdoll } from './ragdoll/control';
import { CAR_HALF } from './vehicle';
import type { Civilian, Driver, DriverState, Vehicle, World } from './types';

/**
 * Who the ambulance crew (see `ems.ts`) has come for, where they are, and whether the crew can go to them.
 * Anybody can be a patient, by the id everything else knows them by: 'driver', 'extra1', a bystander's id,
 * 'walker:3', 'fire:2' or 'officer:1'.
 */

const LYING: readonly DriverState[] = ['down', 'prone', 'cuffed', 'tased'];
const SUBDUED: readonly DriverState[] = ['down', 'prone', 'cuffed', 'tased', 'kneeling'];

/** Everybody the crew has seen to, this one included. */
const cared = (world: World, id: string): boolean =>
  !!world.ems && (world.ems.seen.includes(id) || (world.ems.patient === id && !!world.ems.outcome));
/** The medics have seen to the suspect whose turn it is (he stops getting worse; an overdose comes round). */
export const emsCared = (world: World): boolean => cared(world, world.si ? `extra${world.si}` : 'driver');

/** The suspect with this id, outside anybody's turn. */
export function suspectOf(world: World, id: string | null): Driver | undefined {
  if (id === 'driver') return world.driver;
  const n = /^extra(\d+)$/.exec(id ?? '');
  return n ? world.extras[Number(n[1]) - 1] : undefined;
}
export const civOf = (world: World, id: string | null): Civilian | undefined =>
  id ? world.civilians.find((c) => c.id === id) : undefined;
/** `walker:3` and the like: the one with that number in a list. */
const nth = <T>(id: string | null, kind: string, list: readonly T[] | undefined): T | undefined =>
  id?.startsWith(`${kind}:`) ? list?.[Number(id.slice(kind.length + 1))] : undefined;
export const walkerOf = (world: World, id: string | null) => nth(id, 'walker', world.walkers);
export const firemanOf = (world: World, id: string | null) => nth(id, 'fire', world.fireCrew?.men);
export const officerOf = (world: World, id: string | null) => nth(id, 'officer', world.officers);

const badly = (world: World, d: Driver): boolean =>
  !d.escaped &&
  (d.wounded ||
    d.hp < 100 ||
    d.slump === 'overdose' ||
    (d === world.driver && !!world.incident.roles.driver.startsDown));

/** Only tased or winded: they get to their feet by themselves. */
const getsUp = (world: World, id: string): boolean => world.bodies?.[id]?.upAt !== undefined;

/**
 * Who the crew goes to next: an officer who is down, then whoever is hurt and alive, then somebody who was
 * hit in a fight, and the dead last. Null when nobody (else) needs them.
 */
export function pickPatient(world: World, seen: readonly string[] = []): string | null {
  const suspects = [world.driver, ...world.extras].map((d, i) => ({ d, id: i ? `extra${i}` : 'driver' }));
  const left = (id: string) => !seen.includes(id);
  const fire = world.fireCrew?.men ?? [];
  const hit = world.events.filter((x) => x.type === 'brawlHit' && x.by === 'driver').at(-1);
  const beaten = hit?.type === 'brawlHit' ? civOf(world, hit.id) : undefined;
  const order = [
    ...world.officers.flatMap((o, i) => (o.down && !o.down.tased && !o.down.winded ? [`officer:${i}`] : [])),
    ...suspects.flatMap(({ d, id }) => (d.hp > 0 && badly(world, d) ? [id] : [])),
    ...world.civilians.flatMap((c) => (c.state === 'down' && c.hp > 0 ? [c.id] : [])),
    ...streetHurt(world),
    ...fire.flatMap((m, i) => (m.act === 'down' && !m.gone ? [`fire:${i}`] : [])),
    ...(beaten && beaten.state !== 'gone' && beaten.state !== 'down' ? [beaten.id] : []),
    ...suspects.flatMap(({ d, id }) => (d.hp <= 0 && !d.escaped ? [id] : [])),
    ...world.civilians.flatMap((c) => (c.state === 'down' && c.hp <= 0 ? [c.id] : [])),
  ];
  return order.find(left) ?? null;
}

/** People hurt in the street. Between calls the nearest to an officer first, and nobody across the whole town. */
function streetHurt(world: World): string[] {
  const near = (i: number) =>
    Math.min(...world.officers.map((o) => (o.away ? Infinity : dist2d(o.pos, world.walkers[i]!.pos))));
  const ids = world.walkers.flatMap((w, i) => (w.down && !getsUp(world, `walker:${i}`) ? [i] : []));
  const mine = world.opts.patrol
    ? ids.filter((i) => near(i) < AROUND).sort((a, b) => near(a) - near(b) || a - b)
    : ids;
  return mine.map((i) => `walker:${i}`);
}
/** Between calls the crew sees to whoever is hurt this near an officer (m). */
const AROUND = 70;

/** Man or woman, so the crew says "he" or "she" about the right person. */
export function sexOf(world: World, id: string): Sex | undefined {
  if (id === 'driver') return world.incident.roles.driver.look?.sex;
  const c = world.incident.civilians?.find((x) => x.id === id);
  return c?.sex ?? c?.look?.sex;
}

export function patientPos(world: World, id: string | null): Vec3 {
  return (
    suspectOf(world, id) ??
    civOf(world, id) ??
    walkerOf(world, id) ??
    firemanOf(world, id) ??
    officerOf(world, id) ??
    // Between calls there is no suspect: they come to whoever called.
    (world.opts.patrol ? world.officer : world.driver)
  ).pos;
}

/** The patient is lying on the ground (rather than standing, kneeling or in a car). */
export function lying(world: World, id: string | null): boolean {
  const d = suspectOf(world, id);
  if (d) return !!d.ragdoll || LYING.includes(d.state);
  const c = civOf(world, id);
  return c ? c.state === 'down' : true;
}

export const deadNow = (world: World, id: string | null): boolean =>
  ((suspectOf(world, id) ?? civOf(world, id))?.hp ?? 1) <= 0;

/**
 * Metres before the ambulance would be on top of somebody lying in the road (`dir` 1 forward, -1 back).
 * `clearOfPeople` only knows about the ones on their feet, and it drove off over the man it had just covered.
 */
export function clearOfBodies(world: World, car: Vehicle, dir: 1 | -1): number {
  const ids = [
    ...[world.driver, ...world.extras].flatMap((d, i) =>
      d.state === 'in_car' || d.escaped ? [] : [i ? `extra${i}` : 'driver'],
    ),
    ...world.civilians.flatMap((c) => (c.state === 'down' ? [c.id] : [])),
    ...world.walkers.flatMap((w, i) => (w.down ? [`walker:${i}`] : [])),
    ...world.officers.flatMap((o, i) => (o.down ? [`officer:${i}`] : [])),
    ...(world.fireCrew?.men ?? []).flatMap((m, i) => (m.act === 'down' && !m.gone ? [`fire:${i}`] : [])),
  ];
  const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  const half = car.half ?? CAR_HALF;
  let clear = Infinity;
  for (const id of ids) {
    if (world.ems?.taken.includes(id) || !lying(world, id)) continue;
    const p = patientPos(world, id);
    const [dx, dz] = [p.x - car.pos.x, p.z - car.pos.z];
    const along = (dx * s + dz * c) * dir;
    if (along > 0 && Math.abs(dx * c - dz * s) < half.x + BODY_R)
      clear = Math.min(clear, along - half.z - BODY_R);
  }
  return Math.max(0, clear);
}
/** Someone lying down reaches about this far from their hips (m). */
const BODY_R = 0.8;

/**
 * For looking at the crew at work in the preview (and never in a game): the driver out of his car, then in
 * the road in some state or other with the officer a few steps off.
 */
export function stagePatient(world: World, what: 'out' | 'hurt' | 'dead' | 'fine' | 'od'): void {
  const d = world.driver;
  if (what === 'out') {
    d.exitAt = 0;
    return;
  }
  if (what !== 'od') d.pos = { x: d.pos.x + 2.4, y: 0, z: d.pos.z - 1 };
  world.officer.pos = { x: d.pos.x + 3, y: 0, z: d.pos.z - 2 };
  // Down the way anybody really goes down: limp.
  d.prevPos = { ...d.pos };
  if (what === 'hurt' || what === 'dead') startRagdoll(world, 'shot');
  if (what === 'hurt') Object.assign(d, { state: 'down', wounded: true, hp: 70 });
  if (what === 'dead') Object.assign(d, { state: 'down', wounded: true, hp: 0 });
}

/** Which way their head points from their hips, lying down. */
export function headDir(world: World, id: string | null): number {
  const d = suspectOf(world, id);
  const rd = d ? d.ragdoll : id ? world.bodies?.[id]?.rd : undefined;
  if (rd) {
    const at = (p: number) => ({ x: rd.pos[p * 3]!, y: 0, z: rd.pos[p * 3 + 2]! });
    return towards(at(P.pelvis), at(P.head));
  }
  if (d) return d.state === 'down' ? d.yaw + Math.PI : d.yaw; // face down (prone, cuffed): head ahead
  const o = officerOf(world, id);
  if (o) return o.yaw; // officers face the other way round from everyone else
  const x = civOf(world, id) ?? walkerOf(world, id) ?? firemanOf(world, id);
  return (x?.yaw ?? 0) + Math.PI; // face up: the head is behind the hips
}

/** Somebody on the call could still hurt the crew: armed, running, fighting, or meaning to. */
function threat(x: Driver): boolean {
  if (x.escaped || x.hp <= 0) return false;
  if (x.gunOut || x.knifeOut || x.brawl) return true;
  if (x.state === 'reaching' || x.state === 'armed' || x.state === 'flee') return true;
  return x.intent === 'fight' && !SUBDUED.includes(x.state) && !(x.state === 'in_car' && x.slump);
}

/** Whoever they have come for has got up, or means to do something else: there is nobody to treat. */
export function upAgain(world: World, id: string | null): boolean {
  const o = officerOf(world, id);
  if (o) return !o.down;
  const w = walkerOf(world, id);
  if (w) return !w.down;
  const m = firemanOf(world, id);
  if (m) return m.act !== 'down';
  const d = suspectOf(world, id);
  if (d) return threat(d);
  return civOf(world, id)?.state === 'gone';
}

/** The medics come in only once nobody is a danger and nobody has fired for a few seconds. */
export function sceneSafe(world: World): boolean {
  if (world.events.some((x) => x.type === 'shot' && world.t - x.t < 8)) return false;
  return ![world.driver, ...world.extras].some(threat);
}

/** They are on the stretcher: put there, `up` metres off the ground, in this pose. */
export function layOn(world: World, id: string, at: Vec3, up: number, yaw: number, pose: number[]): void {
  const pos = { x: at.x, y: at.y + up, z: at.z };
  if (world.ems) world.ems.lifted = up;
  const d = suspectOf(world, id) ?? civOf(world, id);
  if (d) {
    d.pos = pos;
    d.yaw = yaw;
    d.pose = pose.slice();
    d.blend = pose.slice();
    return;
  }
  const w = walkerOf(world, id) ?? firemanOf(world, id);
  if (!w) return;
  w.pos = { ...at };
  w.yaw = yaw;
  w.ride = up;
}
/** Out of sight: where the patient is kept once the doors of the ambulance are shut. */
export const HIDDEN_Y = -20;
export function takeAway(world: World, id: string, at: Vec3): void {
  const c = civOf(world, id);
  if (c) c.state = 'gone';
  const m = firemanOf(world, id);
  if (m) m.gone = true;
  const d = suspectOf(world, id);
  if (d) d.pos = { ...at, y: HIDDEN_Y };
  const w = walkerOf(world, id);
  if (w) w.ride = HIDDEN_Y;
}

/** Where each medic goes to see to the patient, and the way the gurney points beside them (its head end first). */
export type Stations = {
  /** The one who treats: beside the chest, or in front of somebody standing. */
  treat: Vec3;
  treatFace: number;
  /** The one with the gurney. */
  push: Vec3;
  gurneyYaw: number;
  /** The way the patient's head points. */
  head: number;
};
/** Room to stand there: no wall, and no car nearer than `room`. */
const free = (world: World, p: Vec3, room: number): boolean =>
  standable(world, p) && world.cars.every((c) => clearance(c, p) > room);
/** Room for the whole length of the stretcher with its middle at `g`, not only for its middle, and nobody under it. */
export const cotFits = (world: World, g: Vec3, yaw: number): boolean =>
  free(world, g, 0.35) && cotIn(world, g, yaw) < 0.04 && !cotAcross(world, g, yaw) && overThem(lyingAbout(world), g, yaw) < 0.06; // prettier-ignore
/** There is a way there on foot from the ambulance (and not only a wall in between). */
const reached = (world: World, p: Vec3): boolean => !!findPath(world.level, world.ems?.base ?? p, p);
const ROUND = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, Math.PI];
/**
 * Where the stretcher is left, pointing at them from a little way off: which way from `p`, and how far from
 * them whoever pushes it stands. On the side the crew comes from if it fits there, all of it: their own
 * ambulance is often right behind (it was left standing in the hood of it).
 */
function cotSpot(world: World, p: Vec3, toBase: number): { push: Vec3; yaw: number } {
  const spots = ROUND.flatMap((r) => [3.4, 2.7, 4.2].map((far) => ({ r: toBase + r, far })));
  const at = (s: { r: number; far: number }) => ahead(p, s.r, s.far - GURNEY_REACH);
  const stand = spots.filter((s) => free(world, ahead(p, s.r, s.far), 0.3) && free(world, at(s), 0.35));
  const there = stand.filter((s) => reached(world, ahead(p, s.r, s.far)));
  const good = there.find((s) => cotFits(world, at(s), s.r));
  if (!good) {
    // No room to point it at them: near them whichever way round it fits, in the next room if need be.
    const turns = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
    for (const far of [1.6, 2.2, 2.8, 3.4])
      for (const r of ROUND)
        for (const turn of turns) {
          const g = ahead(p, toBase + r, far);
          const push = ahead(g, turn, -GURNEY_REACH);
          if (cotFits(world, g, turn) && free(world, push, 0.3) && reached(world, push))
            return { push, yaw: turn };
        }
  }
  const s = good ?? there[0] ?? stand[0] ?? { r: toBase, far: 3.4 };
  return { push: ahead(p, s.r, s.far), yaw: s.r + Math.PI };
}
export function stations(world: World, e: EmsCall): Stations {
  const p = patientPos(world, e.patient);
  const toBase = towards(p, e.base);
  const d = suspectOf(world, e.patient);
  if (d?.state === 'in_car') {
    const door = (d === world.driver && pointAt(world, 'driverDoor')) || ahead(p, toBase, 1.2);
    const back = towards(door, e.base);
    const spot = cotSpot(world, door, back);
    return {
      treat: door,
      push: spot.push,
      treatFace: towards(door, p),
      gurneyYaw: spot.yaw,
      head: back,
    };
  }
  if (lying(world, e.patient)) {
    const head = wrapAngle(headDir(world, e.patient));
    // The gurney goes alongside, on the side the crew came from, and the first medic kneels across the
    // patient; against a wall or a car, the medic kneels on the gurney's side instead.
    let near = head + Math.PI / 2;
    if (Math.cos(near - toBase) < 0) near += Math.PI;
    const layouts = [
      { perp: near, gap: 1.05, kneel: -0.62 },
      { perp: near + Math.PI, gap: 1.05, kneel: -0.62 },
      { perp: near, gap: 1.7, kneel: 0.62 },
      { perp: near + Math.PI, gap: 1.7, kneel: 0.62 },
    ];
    // Not in the face of an officer who is down there with them, if there is another way.
    for (const l of [...layouts, ...layouts].map((x, i) => ({ ...x, polite: i < layouts.length }))) {
      const g = ahead(p, l.perp, l.gap);
      const push = ahead(g, head, -GURNEY_REACH);
      // Level with the chest, not the hips.
      const treat = ahead(ahead(p, l.perp, l.kneel), head, 0.3);
      if (l.polite && !nobodyAt(world, treat)) continue;
      if (cotFits(world, g, head) && free(world, push, 0.3) && free(world, treat, 0.1) && reached(world, push))
        return { treat, push, treatFace: head + Math.PI / 2 + (Math.sin(l.perp - head) * l.kneel > 0 ? Math.PI : 0), gurneyYaw: head, head }; // prettier-ignore
    }
    // Wedged in somewhere: from whichever side there is room, and the stretcher as near as it will go.
    const { at: treat, face: treatFace } = kneelBeside(world, p, head, toBase);
    const spot = cotSpot(world, p, toBase);
    return { treat, push: spot.push, treatFace, gurneyYaw: spot.yaw, head };
  }
  // Standing: round to where they can look them in the eye; or, with no room there, from the way in.
  const yaw = (suspectOf(world, e.patient) ?? civOf(world, e.patient) ?? walkerOf(world, e.patient))?.yaw;
  const side =
    yaw === undefined
      ? undefined
      : [0, 0.5, -0.5].map((r) => yaw + r).find((r) => free(world, ahead(p, r, 0.8), 0.15));
  const from = side ?? toBase;
  const spot = cotSpot(world, p, toBase);
  return {
    treat: ahead(p, from, 0.8),
    push: spot.push,
    treatFace: from + Math.PI,
    gurneyYaw: spot.yaw,
    head: toBase,
  };
}
