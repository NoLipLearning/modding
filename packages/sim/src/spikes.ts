import type { Vec3 } from '@ci/shared';
import { radio } from './mission';
import { carPoint, reachableSeat } from './vehicle';
import { DT, type Officer, type Strip, type Vehicle, type World } from './types';

/**
 * Spike strips and tyres (trunk and spikes plan, step K2). A patrol car carries two strips at its
 * rear. An officer takes one, throws it out across the road in front of them, and can pick it up
 * again. Any car whose wheel rolls over a strip gets that tyre flattened: traffic limps to the kerb,
 * and a patrol car is held to walking pace until fleet services gets round to it.
 *
 * No dice anywhere in here, so laying a strip never shifts what else happens on a seed.
 */

export const STRIPS_PER_CAR = 2;
/** How far the strip reaches across the road once thrown (m), and how far in front it starts. */
export const STRIP_LEN = 7.5;
const STRIP_START = 0.7;
/** Where you stand to reach the strips: behind the car, in its own frame. */
export const TRUNK = { x: 0, z: -2.95 };
// Generous: the whole back of the car counts, not one spot behind the bumper (playtest, Dec 7).
export const TRUNK_REACH = 1.9;
/** Seconds the trunk lid stays up after someone opens it (the model and the other player see it). */
export const TRUNK_OPEN_S = 3.5;
/** How close to a laid strip you must be to pick it up (m). */
export const STRIP_REACH = 1.3;
/** Seconds before fleet services puts new tyres on a patrol car somebody is driving. */
export const FLEET_S = 45;
// Keep the tyre pop and short slowdown without turning the chase route into a car park.
const CIVILIAN_LIMP_S = 3;
/** Wheels in the car's own frame, in bit order: front left, front right, rear left, rear right. */
export const WHEELS: readonly { x: number; z: number }[] = [
  { x: 0.8, z: 1.45 },
  { x: -0.8, z: 1.45 },
  { x: 0.8, z: -1.45 },
  { x: -0.8, z: -1.45 },
];

export const FLAT_RADIO = 'Unit 12, fleet services advises that tyres work best with air in them. Stand by.';
export const FIXED_RADIO =
  'Unit 12, fleet services has changed your tyres. It took four men and a form. Try to keep these ones.';

const officerIndex = (w: World) => w.officers.indexOf(w.officer);
const onFoot = (o: Officer) => o.alive && !o.seated;
const strips = (w: World): Strip[] => (w.strips ??= []);

/** Strips left in a car (patrol cars start with two; anything else has none). */
export const stripsIn = (car: Vehicle): number =>
  car.strips ?? (car.police && !car.ambulance ? STRIPS_PER_CAR : 0);

/** The parked patrol car whose rear the acting officer is standing at, if any. */
export function trunkCar(world: World, o: Officer = world.officer): Vehicle | null {
  if (!onFoot(o)) return null;
  let best: Vehicle | null = null;
  let bestD = TRUNK_REACH;
  for (const car of world.cars) {
    if (!car.police || car.ambulance || car.rail !== undefined || Math.abs(car.speed) > 0.5) continue;
    const p = carPoint(car, TRUNK);
    const d = Math.hypot(p.x - o.pos.x, p.z - o.pos.z);
    if (d < bestD) {
      best = car;
      bestD = d;
    }
  }
  return best;
}

/** Takes a strip out of a car. False when it has none left or the officer already carries one. */
export function takeStrip(world: World, car: Vehicle): boolean {
  const o = world.officer;
  if (o.strip || stripsIn(car) <= 0) return false;
  car.strips = stripsIn(car) - 1;
  car.trunkAt = world.t;
  o.strip = true;
  world.events.push({ t: world.t, type: 'stripTaken', from: 'car', ...oiOf(world) });
  return true;
}

/** Puts the carried strip back in a car. */
export function stowStrip(world: World, car: Vehicle): boolean {
  const o = world.officer;
  if (!o.strip) return false;
  car.strips = stripsIn(car) + 1;
  car.trunkAt = world.t;
  delete o.strip;
  world.events.push({ t: world.t, type: 'stripStowed', ...oiOf(world) });
  return true;
}

const oiOf = (w: World) => (officerIndex(w) > 0 ? { oi: officerIndex(w) } : {});

/** Where the strip would land if this officer threw it now (the ghost outline draws this). */
export function layPreview(o: { pos: Vec3; yaw: number }): { a: Vec3; b: Vec3 } {
  // An officer faces (-sin yaw, -cos yaw).
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  return {
    a: { x: o.pos.x + fx * STRIP_START, y: 0, z: o.pos.z + fz * STRIP_START },
    b: { x: o.pos.x + fx * (STRIP_START + STRIP_LEN), y: 0, z: o.pos.z + fz * (STRIP_START + STRIP_LEN) },
  };
}

/**
 * The outline to draw for officer `oi`: where their strip will land when they press use, or null
 * when they carry none or the key would do something else (put it back, get in the car).
 */
export function stripGhost(world: World, oi = 0): { a: Vec3; b: Vec3 } | null {
  const o = world.officers[oi] ?? world.officer;
  if (!o.strip || !onFoot(o) || trunkCar(world, o)) return null;
  return layPreview(o);
}

/** Throws the carried strip out in front of the acting officer. */
export function layStrip(world: World): boolean {
  const o = world.officer;
  if (!o.strip || !onFoot(o)) return false;
  const { a, b } = layPreview(o);
  delete o.strip;
  strips(world).push({ a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, by: officerIndex(world), t: world.t });
  world.events.push({ t: world.t, type: 'stripLaid', a, b, ...oiOf(world) });
  return true;
}

/** Distance from a point to a strip. */
function toStrip(s: Strip, p: { x: number; z: number }): number {
  const dx = s.b.x - s.a.x;
  const dz = s.b.z - s.a.z;
  const k = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - s.a.x - dx * k, p.z - s.a.z - dz * k);
}

/** The laid strip the acting officer can reach, or -1. */
export function nearStrip(world: World): number {
  const o = world.officer;
  if (!onFoot(o)) return -1;
  let best = -1;
  let bestD = STRIP_REACH;
  (world.strips ?? []).forEach((s, i) => {
    const d = toStrip(s, o.pos);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
}

/** Picks a laid strip back up. */
export function pickUpStrip(world: World, i: number): boolean {
  const o = world.officer;
  const s = world.strips?.[i];
  if (!s || o.strip) return false;
  world.strips!.splice(i, 1);
  o.strip = true;
  world.events.push({
    t: world.t,
    type: 'stripTaken',
    from: 'road',
    at: { x: s.a.x, y: 0, z: s.a.z },
    ...oiOf(world),
  });
  return true;
}

/** What the use key does with strips right now, for the hint bar; null when nothing. */
export function spikeHint(world: World): string | null {
  const o = world.officer;
  if (!onFoot(o)) return null;
  const car = trunkCar(world);
  if (o.strip) {
    if (car) return 'F  Put the spike strip back';
    // At a car door the key gets you in, strip and all.
    return reachableSeat(world) ? null : 'F  Throw the spike strip across the road';
  }
  if (nearStrip(world) >= 0) return 'F  Pick up the spike strip';
  if (car) {
    const n = stripsIn(car);
    if (n > 0) return `F  Take a spike strip (${n} left)`;
    return trunkOpen(world, car) ? null : 'F  Open the trunk (no strips left)';
  }
  return null;
}

/** The use key, for strips. True when it did something. */
export function useSpikes(world: World): boolean {
  const o = world.officer;
  if (!onFoot(o)) return false;
  const car = trunkCar(world);
  if (o.strip) return car ? stowStrip(world, car) : reachableSeat(world) ? false : layStrip(world);
  const near = nearStrip(world);
  if (near >= 0) return pickUpStrip(world, near);
  if (!car) return false;
  if (takeStrip(world, car)) return true;
  // Nothing to take: the lid still comes up, so you can see it's down to cones and donuts.
  if (trunkOpen(world, car)) return false;
  car.trunkAt = world.t;
  world.events.push({ t: world.t, type: 'trunkOpened', ...oiOf(world) });
  return true;
}

/** Whether a car's trunk lid is up right now. */
export const trunkOpen = (world: World, car: Vehicle): boolean =>
  car.trunkAt !== undefined && world.t - car.trunkAt < TRUNK_OPEN_S;

/** Flattens the tyres of anything rolling over a strip, and sees to cars already on their rims. */
export function updateSpikes(world: World): void {
  const laid = world.strips ?? [];
  for (const car of world.cars) {
    if (laid.length && Math.abs(car.speed) > 0.2) {
      // A wheel moves up to this far in a tick, so nothing skips over a strip at speed.
      const reach = 0.14 + (Math.abs(car.speed) * DT) / 2;
      let hit = 0;
      const chase = world.pursuit;
      let missionHit = false;
      WHEELS.forEach((wh, bit) => {
        if ((car.flats ?? 0) & (1 << bit)) return;
        const p = carPoint(car, wh);
        for (const strip of laid) {
          if (toStrip(strip, p) >= reach) continue;
          hit |= 1 << bit;
          // A strip left behind after the call must not start a queue either.
          if (
            chase &&
            (chase.phase !== 'over' || (strip.t >= chase.startedAt && strip.t <= (chase.overAt ?? -1)))
          )
            missionHit = true;
        }
      });
      if (hit) {
        const first = !car.flats;
        car.flats = (car.flats ?? 0) | hit;
        world.events.push({
          t: world.t,
          type: 'spiked',
          id: car.id,
          tyres: car.flats,
          pos: { ...car.pos },
          speed: Math.abs(car.speed),
          ...(car.police ? { police: true } : {}),
        });
        if (
          first &&
          missionHit &&
          car.ai &&
          !car.police &&
          !car.ambulance &&
          car.rail === undefined &&
          (car.ai.mode === 'drive' || car.ai.mode === 'yield')
        ) {
          car.flatT = 0;
          car.ai.honkCool = CIVILIAN_LIMP_S;
          world.events.push({ t: world.t, type: 'carHonk', id: car.id });
        }
        if (first && car.police && !car.ai && !car.ambulance && car.rail === undefined)
          radio(world, FLAT_RADIO);
      }
    }
    // A civilian may be waiting for the convoy. Don't reinflate on top of the strip
    // and trigger a second hit when the rear wheels finally cross it.
    if (car.ai && car.flatT !== undefined && car.flats) {
      car.flatT += DT;
      if (car.flatT >= CIVILIAN_LIMP_S && !laid.some((s) => toStrip(s, car.pos) < 2.1)) {
        delete car.flats;
        delete car.flatT;
      }
      continue;
    }
    if (!car.flats || car.ai || car.ambulance || !car.police || car.rail !== undefined) continue;
    // The unit's own car: new tyres after a while, so a shift is never stuck at walking pace.
    car.flatT = (car.flatT ?? 0) + DT;
    if (car.flatT >= FLEET_S) {
      delete car.flats;
      delete car.flatT;
      world.events.push({ t: world.t, type: 'tyresFixed', id: car.id });
      radio(world, FIXED_RADIO);
    }
  }
}
