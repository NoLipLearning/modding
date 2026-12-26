import { dist2d, everyRoom, heightAt, type Vec3 } from '@ci/shared';
import { freshGun } from './longGuns';
import { radio } from './mission';
import { findPath, walkable } from './nav';
import { BACKUP_CAR, walkInPoint } from './backup';
import { pointAt } from './points';
import { DT, type Officer, type Vehicle, type World } from './types';
import { carBounds, carPoint, seatOf } from './vehicle';

/**
 * Fleet services' drone (Eric, Dec 23): ask dispatch for ammo or for your cruiser to be fixed, and it
 * flies in with a crate, or hangs over the hood with a welder until the car is right again. It works
 * on patrol and on a call, and one that is on its way when a call starts or ends still turns up.
 *
 * No dice anywhere in here, so asking never shifts what else happens on a seed.
 */

export type FleetKind = 'ammo' | 'repair';
export type FleetJob = {
  kind: FleetKind;
  /** The officer who asked. */
  by: number;
  /** coming: not here yet. fly: on its way in. work: putting the crate down, or fixing. leave: off home. */
  phase: 'coming' | 'fly' | 'work' | 'leave';
  /** When this phase began, and when a coming one shows up. */
  since: number;
  pos: Vec3;
  yaw: number;
  /** Where the crate goes down. */
  spot?: Vec3;
};
export type AmmoCrate = {
  pos: Vec3;
  yaw: number;
  t: number;
  /** Officers who have filled up from it. */
  got: number[];
};
export type Fleet = { jobs: FleetJob[]; crate?: AmmoCrate };

export const FLEET_IDS = ['ammo', 'repair'] as const;
/** From the radio call to the drone coming over the houses (it needs about three seconds more). */
export const FLEET_ETA = 9;
/** How long it takes over the hood. */
export const FIX_S = 4.5;
const DROP_S = 0.9;
/** The crate stays this long, and fills you up from this close (from the driver's seat too). */
export const CRATE_S = 120;
export const CRATE_REACH = 1.6;
const CRATE_REACH_SEATED = 3;
const LEAVE_S = 4;
/** It comes in from this far off and this high, this fast. */
const FROM_M = 48;
const HIGH = 13;
/** Down a hallway it stays under the ceiling and takes it easier. */
const HALL_HIGH = 1.8;
const HALL_SPEED = 5;
const SPEED = 20;
/** Fast enough to catch a cruiser flat out. */
const CHASE_SPEED = 32;
/** Slower than this counts as stopped, to be worked on or handed a crate. */
const STOPPED = 0.8;

/** A cruiser this worn smokes from the hood, and this worn it will not do its top speed. */
export const WEAR_SMOKE = 0.3;
export const WEAR_BAD = 0.7;

export const AMMO_COMING = "Copy, Unit 12. Drone's on its way with more.";
export const AMMO_INSIDE = "Unit 12, your ammo's outside. The drone doesn't do doors.";
export const AMMO_HERE = "Unit 12, that's your ammo. It's right next to you.";
export const FIX_COMING = "Yeah, fleet saw. Drone's coming, stay with the car.";
export const FIX_FINE = "Your car's fine, Unit 12. They're sending the drone anyway, it's already up.";
export const FIX_WAITING = "Unit 12, you gotta stop the car. It can't fix it while you're driving it.";
export const FIX_DONE = "Fleet says you're good.";
export const ALREADY = "It's coming, Unit 12. It's a drone, it's doing its best.";

const roomOf = (world: World, p: Vec3) =>
  everyRoom(world.level).find((r) =>
    r.areas.some((q) => p.x >= q.minX && p.x <= q.maxX && p.z >= q.minZ && p.z <= q.maxZ),
  );

/** The top of the stairs, on a level that is all inside a building (the apartment): there it comes up those. */
const stairs = (world: World): Vec3 | null => {
  const p = pointAt(world, 'hallExit');
  return p && roomOf(world, p) ? p : null;
};

/** Somewhere the drone can get to: under the sky, or the hallway the stairs come up into. */
const reachable = (world: World, p: Vec3): boolean => {
  const top = stairs(world);
  return top ? roomOf(world, p) === roomOf(world, top) : !roomOf(world, p);
};

/** The unit's own cruisers: not traffic, a car on a chase, the ambulance or Unit 14's. */
const ours = (c: Vehicle): boolean =>
  c.police && !c.ai && !c.ambulance && c.rail === undefined && !c.by && c.id !== BACKUP_CAR;

/** The cruiser a repair is for: the one the officer sits in, else the nearest. */
export function fleetCar(world: World, o: Officer = world.officer): Vehicle | null {
  const mine = seatOf(world, world.officers.indexOf(o))?.car;
  if (mine && ours(mine)) return mine;
  return world.cars.filter(ours).sort((a, b) => dist2d(a.pos, o.pos) - dist2d(b.pos, o.pos))[0] ?? null;
}

/** Anything for fleet services to fix. */
export const needsFix = (c: Vehicle): boolean => !!c.flats || (c.wear ?? 0) >= WEAR_SMOKE;

/** Whether the drone comes here: not into a Real Call, a serious one, the ride-along, the horde or the hills. */
function served(world: World): boolean {
  const { incident, opts, level } = world;
  if (opts.patrol) return true;
  return !(incident.real || incident.serious || incident.tutorial || opts.horde || level.terrain);
}

const jobOf = (world: World, kind: FleetKind) =>
  world.fleet?.jobs.find((j) => j.kind === kind && j.phase !== 'leave');

/** What the radio offers from fleet services right now. */
export function fleetCalls(world: World): readonly FleetKind[] {
  if (!served(world) || world.mission.ended) return [];
  return FLEET_IDS.filter((k) => k === 'ammo' || !!fleetCar(world));
}

/** The radio call for ammo or a repair. */
export function callFleet(world: World, kind: FleetKind): void {
  if (!fleetCalls(world).includes(kind)) return;
  if (jobOf(world, kind)) return radio(world, ALREADY);
  const by = Math.max(0, world.officers.indexOf(world.officer));
  (world.fleet ??= { jobs: [] }).jobs.push({
    kind,
    by,
    phase: 'coming',
    since: world.t,
    pos: { ...world.officer.pos },
    yaw: 0,
  });
  if (kind === 'ammo') radio(world, AMMO_COMING);
  else radio(world, needsFix(fleetCar(world)!) ? FIX_COMING : FIX_FINE);
}

/** Low enough that asking is worth a hint: the last magazine is in the gun, or nearly. */
export const lowOnAmmo = (world: World, o: Officer = world.officer): boolean =>
  o.mags === 0 && o.ammo <= world.equipment.pistol.magSize / 2;

/** Fills an officer's belt, and whatever long gun they carry. False when nothing was missing. */
export function refill(world: World, o: Officer): boolean {
  const eq = world.equipment;
  const gun = o.longGun ? freshGun(o.longGun.id, eq) : null;
  const was = [o.ammo, o.mags, o.taserSpares, o.pepper, o.longGun?.spare].join();
  o.mags = Math.max(o.mags, eq.pistol.mags);
  // An empty gun is loaded too, unless a reload is under way (that takes one of the new magazines).
  if (o.ammo === 0 && world.t >= o.reloadUntil) o.ammo = eq.pistol.magSize;
  o.taserSpares = Math.max(o.taserSpares, eq.taser.spareCartridges);
  o.pepper = Math.max(o.pepper, eq.pepper.charges);
  if (gun) o.longGun!.spare = Math.max(o.longGun!.spare, gun.spare);
  return was !== [o.ammo, o.mags, o.taserSpares, o.pepper, o.longGun?.spare].join();
}

/** Clear ground the officer can reach, for the crate: in front of them, beside their car, or outside. */
function crateSpot(world: World, o: Officer): Vec3 {
  const { level } = world;
  const inCar = (p: Vec3) =>
    world.cars.some((c) => {
      const b = carBounds(c, 0.3);
      return p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;
    });
  const clear = (p: Vec3) => walkable(level, p, p) && !inCar(p) && reachable(world, p);
  const seat = seatOf(world, world.officers.indexOf(o));
  if (seat) {
    const side = seat.seat === 0 ? 1 : -1;
    for (const x of [2.1 * side, -2.1 * side])
      for (const z of [-0.15, 1.6, -1.8]) {
        const p = carPoint(seat.car, { x, z });
        if (clear(p)) return p;
      }
  }
  const inside = !reachable(world, o.pos);
  for (const r of inside ? [2, 4, 6, 8, 11, 14, 18, 23] : [1.5, 2.2, 3.2, 5, 8])
    for (let k = 0; k < 16; k++) {
      // An officer faces (-sin yaw, -cos yaw): straight ahead first, then round to either side.
      const a = o.yaw + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
      const p = { x: o.pos.x + Math.sin(a) * r, y: 0, z: o.pos.z + Math.cos(a) * r };
      if (!clear(p)) continue;
      const end = findPath(level, o.pos, p)?.at(-1);
      if (end && dist2d(end, p) < 1) return p;
    }
  return { ...(inside ? walkInPoint(world) : o.pos), y: 0 };
}

const ground = (world: World, p: Vec3): number => heightAt(world.level, p.x, p.z);

/** Flies towards a place, slowing as it gets there. Returns how far is left on the flat. */
function flyTo(world: World, j: FleetJob, to: Vec3, over: number, speed: number): number {
  const dx = to.x - j.pos.x;
  const dz = to.z - j.pos.z;
  const d = Math.hypot(dx, dz);
  const go = Math.min(d, Math.min(stairs(world) ? HALL_SPEED : speed, 1.5 + d * 2.6) * DT);
  if (d > 1e-6) {
    j.pos.x += (dx / d) * go;
    j.pos.z += (dz / d) * go;
  }
  if (d > 1.5) j.yaw = Math.atan2(dx, dz);
  // High over the houses until it is close, then down.
  const high = stairs(world) ? HALL_HIGH : HIGH;
  const y = ground(world, to) + over + Math.min(high - over, Math.max(0, d - 2) * 0.55);
  j.pos.y += (y - j.pos.y) * Math.min(1, 3.2 * DT);
  return Math.hypot(to.x - j.pos.x, to.z - j.pos.z);
}

/** The phase it goes on to, from now. */
function next(world: World, j: FleetJob, phase: FleetJob['phase']): void {
  j.phase = phase;
  j.since = world.t;
}

function ammoRun(world: World, fleet: Fleet, j: FleetJob): void {
  const o = world.officers[j.by] ?? world.officers[0]!;
  const car = seatOf(world, world.officers.indexOf(o))?.car;
  const speed = car ? Math.abs(car.speed) : 0;
  if (j.phase === 'fly') {
    // A car that is still rolling is followed until it stops.
    if (speed > STOPPED) {
      delete j.spot;
      flyTo(world, j, o.pos, 4.5, CHASE_SPEED);
      return;
    }
    // They walked off while it was coming: bring it to where they are now.
    if (j.spot && dist2d(j.spot, o.pos) > 6 && reachable(world, o.pos)) delete j.spot;
    j.spot ??= crateSpot(world, o);
    if (flyTo(world, j, j.spot, 1.15, SPEED) < 0.1 && j.pos.y < ground(world, j.spot) + 1.35)
      next(world, j, 'work');
    return;
  }
  flyTo(world, j, j.spot!, 0.75, SPEED);
  if (world.t - j.since < DROP_S) return;
  fleet.crate = { pos: { ...j.spot!, y: ground(world, j.spot!) }, yaw: j.yaw, t: world.t, got: [] };
  world.events.push({ t: world.t, type: 'crateDown', at: { ...fleet.crate.pos } });
  radio(world, reachable(world, o.pos) ? AMMO_HERE : AMMO_INSIDE);
  next(world, j, 'leave');
}

function repairRun(world: World, j: FleetJob): void {
  const o = world.officers[j.by] ?? world.officers[0]!;
  const car = fleetCar(world, o);
  // The car is gone (it went with a call): nothing to do here.
  if (!car) return next(world, j, 'leave');
  const hood = carPoint(car, { x: 0, z: 1.85 });
  const moving = Math.abs(car.speed) > STOPPED;
  if (j.phase === 'fly') {
    const left = flyTo(world, j, hood, moving ? 4.5 : 1.75, moving ? CHASE_SPEED : SPEED);
    if (moving) {
      // Right behind them and they are still driving: say so, once.
      if (left < 9 && !j.spot) {
        j.spot = { ...hood };
        radio(world, FIX_WAITING);
      }
    } else if (left < 0.1 && j.pos.y < ground(world, hood) + 2) next(world, j, 'work');
    return;
  }
  // Driven off in the middle of it: start over once it stops.
  if (moving) return next(world, j, 'fly');
  flyTo(world, j, hood, 1.7, SPEED);
  j.yaw = car.yaw + Math.PI;
  if (world.t - j.since < FIX_S) return;
  delete car.flats;
  delete car.flatT;
  delete car.wear;
  delete car.dents;
  delete car.glass;
  world.events.push({ t: world.t, type: 'cruiserFixed', id: car.id, at: { ...car.pos } });
  radio(world, FIX_DONE);
  next(world, j, 'leave');
}

export function updateFleet(world: World): void {
  const fleet = world.fleet;
  if (!fleet) return;
  for (const j of fleet.jobs) {
    if (j.phase === 'coming') {
      if (world.t - j.since < FLEET_ETA) continue;
      // In from behind whoever asked, so they hear it first and then see it come over.
      const o = world.officers[j.by] ?? world.officers[0]!;
      const top = stairs(world);
      j.pos = top
        ? { ...top, y: HALL_HIGH }
        : {
            x: o.pos.x + Math.sin(o.yaw + 0.6) * FROM_M,
            y: HIGH,
            z: o.pos.z + Math.cos(o.yaw + 0.6) * FROM_M,
          };
      next(world, j, 'fly');
    } else if (j.phase === 'leave' && stairs(world)) {
      // Back down the stairs.
      if (flyTo(world, j, stairs(world)!, HALL_HIGH, SPEED) < 0.2) j.since = -LEAVE_S;
    } else if (j.phase === 'leave') {
      const k = Math.min(1, (world.t - j.since) / 1.4);
      j.pos.y += 7 * k * DT;
      j.pos.x += Math.sin(j.yaw) * 13 * k * DT;
      j.pos.z += Math.cos(j.yaw) * 13 * k * DT;
    } else if (j.kind === 'ammo') ammoRun(world, fleet, j);
    else repairRun(world, j);
  }
  fleet.jobs = fleet.jobs.filter((j) => j.phase !== 'leave' || world.t - j.since < LEAVE_S);
  const crate = fleet.crate;
  if (crate) {
    world.officers.forEach((o, i) => {
      if (o.ai || !o.alive || crate.got.includes(i)) return;
      if (dist2d(o.pos, crate.pos) > (o.seated ? CRATE_REACH_SEATED : CRATE_REACH)) return;
      if (!refill(world, o)) return;
      crate.got.push(i);
      world.events.push({ t: world.t, type: 'ammoTaken', ...(i > 0 ? { oi: i } : {}) });
    });
    if (world.t - crate.t > CRATE_S) delete fleet.crate;
  }
  if (!fleet.jobs.length && !fleet.crate) delete world.fleet;
}

/** A hard hit wears a cruiser down: about three at speed and it is limping. */
export function wearCar(car: Vehicle, speed: number): void {
  if (!ours(car)) return;
  car.wear = Math.min(1, (car.wear ?? 0) + Math.max(0, speed - 4) / 45);
}

/** Whatever is on its way or lying there goes along when a call starts or ends (each has its own clock). */
export function moveFleet(from: World, to: World): void {
  const f = from.fleet;
  if (!f) return;
  const by = to.t - from.t;
  to.fleet = {
    jobs: f.jobs.map((j) => ({ ...j, pos: { ...j.pos }, since: j.since + by })),
    ...(f.crate ? { crate: { ...f.crate, got: [...f.crate.got], t: f.crate.t + by } } : {}),
  };
  delete from.fleet;
}

/** What the view draws: the drones in the air, and the crate on the ground. */
export function fleetFrame(world: World) {
  const f = world.fleet!;
  return {
    drones: f.jobs
      .filter((j) => j.phase !== 'coming')
      .map((j) => ({
        kind: j.kind,
        pos: { ...j.pos },
        yaw: j.yaw,
        ...(j.kind === 'ammo' && j.phase !== 'leave' ? { crate: true as const } : {}),
        ...(j.kind === 'repair' && j.phase === 'work' ? { fixing: world.t - j.since } : {}),
      })),
    ...(f.crate ? { crate: { pos: { ...f.crate.pos }, yaw: f.crate.yaw, age: world.t - f.crate.t } } : {}),
  };
}
