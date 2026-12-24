import { dist2d, wrapAngle, type Vec3 } from '@ci/shared';
import { ahead, clearance, goTo, GURNEY_REACH, settle, standable, type Medic } from './emsCrew';
import { DECK_HIGH, DECK_LOW, medicSay } from './emsCare';
import { ease, medicPose, type MedicAct } from './emsPose';
import type { EmsCall } from './ems';
import { takeAway } from './emsPatient';
import { AMBULANCE_HALF, carBlocked, carPoint, seatsIn, VAN_PERCH } from './vehicle';
import { DT, type Vehicle, type World } from './types';

/** The two medics and their ambulance: getting in and out, its back doors, and the stretcher through them. */

/** How high the floor in the back is (m). */
const FLOOR = 0.56;
/** How far the back doors swing open (radians). */
const OPEN = 2.1;
const BACK = -AMBULANCE_HALF.z;
/** Where whoever works the back doors stands, and where they stand with the stretcher right out of it. */
const AT_DOORS = BACK - 1.05;
export const AT_BACK = BACK - 2.6;
/** And with it right in. */
const STOWED = BACK - 0.22;
/** The one who isn't pushing waits here: clear of the doors as they swing. */
export const ASIDE = { x: 1.3, z: BACK - 1.6 };
const TAIL = 'tail';

export const isMoving = (car: Vehicle) => Math.abs(car.speed) > 0.3;

/** Sits a medic in it. */
export function seat(world: World, car: Vehicle, m: Medic, where: 'wheel' | 'side' | 'back'): void {
  hopFrom(world, m);
  const [wheel, side] = seatsIn(car);
  m.path = [];
  delete m.goal;
  m.seat = where === 'back' ? { x: -0.68, z: -1.35, turn: Math.PI / 2 } : { ...(where === 'wheel' ? wheel! : side!), turn: 0 }; // prettier-ignore
  m.act = where === 'wheel' ? 'drive' : where === 'side' ? 'ride' : 'attend';
}
/** Whoever is sat in it goes where it goes. */
export function ride(world: World, car: Vehicle | undefined, m: Medic): void {
  if (!m.seat || !car) return;
  const up = m.act === 'attend' ? FLOOR - 0.12 : VAN_PERCH;
  hopTo(world, m, carPoint(car, m.seat), wrapAngle(car.yaw + m.seat.turn), up);
  settle(m, medicPose(m.act, world.t));
}

/** Seconds into or out of a seat. */
const HOP_S = 0.45;
const hopFrom = (world: World, m: Medic) => {
  m.hop = { pos: { ...m.pos }, yaw: m.yaw, up: m.up ?? 0, at: world.t };
};
/** Part of the way there, or all of it once the time is up. */
function hopTo(world: World, m: Medic, pos: Vec3, yaw: number, up: number): void {
  const h = m.hop;
  const k = h ? ease((world.t - h.at) / HOP_S) : 1;
  if (!h || k >= 1) {
    delete m.hop;
    m.pos = pos;
    m.yaw = yaw;
    m.up = up;
    return;
  }
  m.pos = { x: h.pos.x + (pos.x - h.pos.x) * k, y: 0, z: h.pos.z + (pos.z - h.pos.z) * k };
  m.yaw = wrapAngle(h.yaw + wrapAngle(yaw - h.yaw) * k);
  m.up = h.up + (up - h.up) * k;
}
/** Stepping down beside the ambulance. True while they are at it: nothing else moves them. */
export function hopping(world: World, m: Medic): boolean {
  if (!m.hop || m.seat || !m.out) return false;
  hopTo(world, m, m.out.pos, m.out.yaw, 0);
  settle(m, medicPose('stand', world.t));
  if (m.hop) return true;
  delete m.out;
  delete m.up;
  // The way they planned from their seat starts here now.
  delete m.goal;
  m.path = [];
  return false;
}
/** Out of the cab, beside their own door. */
export function getOut(world: World, car: Vehicle, m: Medic, side: 1 | -1): void {
  hopFrom(world, m);
  delete m.seat;
  m.out = { pos: carPoint(car, { x: side * (AMBULANCE_HALF.x + 0.5), z: 1.3 }), yaw: car.yaw };
  m.act = 'stand';
}

/** Moves them by hand, facing the way the ambulance does: `z` behind its middle, `x` to its left. */
function put(world: World, car: Vehicle, m: Medic, x: number, z: number, act: MedicAct, since: number): void {
  m.pos = carPoint(car, { x, z });
  m.yaw = car.yaw;
  m.path = [];
  delete m.goal;
  if (m.act !== act) m.since = since;
  m.act = act;
  settle(m, medicPose(act, world.t - m.since));
}

/** With the stretcher this far out of the back, how high its wheels are, and how far its legs are down. */
export function threshold(e: EmsCall, car: Vehicle): void {
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  const z = (e.gurney.pos.x - car.pos.x) * s + (e.gurney.pos.z - car.pos.z) * c;
  // Its middle passes from well behind the bumper to just inside.
  const k = ease((z - (BACK - 1.1)) / 0.9);
  e.gurney.up = FLOOR * k;
  e.gurney.deck = DECK_HIGH + (DECK_LOW - DECK_HIGH) * k;
}

/** The next step of a little routine, and how long this one has gone on. */
const next = (world: World, e: EmsCall) => {
  e.part++;
  e.partAt = world.t;
};

/**
 * The driver, on scene: round to the back, doors open, stretcher out. True once they are behind it with the
 * stretcher in their hands. Out of the scripted steps `m.busy` keeps the walking code off them.
 */
export function unload(world: World, e: EmsCall, car: Vehicle, m: Medic): boolean {
  const t = world.t - e.partAt;
  const across = 0;
  switch (e.part) {
    case 0:
      if (!goTo(world, m, carPoint(car, { x: across, z: AT_DOORS }), car.yaw, 12)) return false;
      if (Math.abs(wrapAngle(m.yaw - car.yaw)) > 0.25) return false;
      e.gurney = { pos: carPoint(car, { x: 0, z: STOWED + GURNEY_REACH }), yaw: car.yaw, visible: true, up: FLOOR, deck: DECK_LOW }; // prettier-ignore
      next(world, e);
      return false;
    case 1:
      m.busy = car.loading = true;
      put(world, car, m, across, AT_DOORS, 'doors', world.t);
      car.rear = OPEN * ease((t - 0.2) / 0.55);
      if (t > 0.85) next(world, e);
      return false;
    case 2: {
      // In for its handles, then back with it.
      const k = ease(t / 0.45);
      car.loading = true;
      put(world, car, m, 0, AT_DOORS + (STOWED - AT_DOORS) * k, 'push', world.t);
      if (t > 0.55) next(world, e);
      return false;
    }
    default: {
      const k = ease(t / 1.5);
      car.loading = true;
      put(world, car, m, 0, STOWED + (AT_BACK - STOWED) * k, 'pull', world.t);
      e.grip = true;
      if (t < 1.5) return false;
      m.busy = false;
      m.act = 'push';
      m.since = world.t;
      return true;
    }
  }
}

/**
 * The stretcher into the back (with somebody on it: the other medic after them), doors shut, both aboard.
 * True once they are ready to go.
 */
export function loadUp(world: World, e: EmsCall, car: Vehicle, a: Medic, b: Medic): boolean {
  const t = world.t - e.partAt;
  const taking = e.held;
  if (e.part < 3) car.loading = true;
  switch (e.part) {
    case 0: {
      const k = ease(t / 1.4);
      b.busy = true;
      put(world, car, b, 0, AT_BACK + (STOWED - AT_BACK) * k, 'push', world.t);
      e.grip = true;
      car.rear = OPEN;
      if (t > 1.5) next(world, e);
      return false;
    }
    case 1: {
      // Clear of the back, for the other to get in.
      e.grip = false;
      const k = ease(t / 0.5);
      put(world, car, b, 0.5 * k * (taking ? 1 : 0), STOWED + (AT_DOORS - STOWED) * k, 'push', world.t);
      if (!taking) {
        if (t > 0.5) next(world, e);
        return false;
      }
      const up = (t - 0.45) / 1.5;
      if (up < 0) return false;
      a.busy = true;
      // Up to the bumper, then one big step in between the doors and round to the bench.
      const from = { x: -0.45, z: BACK - 0.5 };
      const to = { x: -0.62, z: -1.6 };
      a.climbFrom ??= { ...a.pos, yaw: a.yaw };
      const f = ease(up / 0.35);
      const s = ease((up - 0.35) / 0.5);
      const at = carPoint(car, { x: from.x + (to.x - from.x) * s, z: from.z + (to.z - from.z) * s });
      a.pos = { x: a.climbFrom.x + (at.x - a.climbFrom.x) * f, y: 0, z: a.climbFrom.z + (at.z - a.climbFrom.z) * f }; // prettier-ignore
      a.up = FLOOR * ease((up - 0.33) / 0.3);
      const faces = wrapAngle(car.yaw - a.climbFrom.yaw) * f + (Math.PI / 2) * ease((up - 0.65) / 0.35);
      a.yaw = wrapAngle(a.climbFrom.yaw + faces);
      if (a.act !== 'climb') a.since = world.t;
      a.act = 'climb';
      settle(a, medicPose('climb', world.t - a.since));
      if (up >= 1) {
        a.busy = false;
        seat(world, car, a, 'back');
        next(world, e);
      }
      return false;
    }
    case 2: {
      put(world, car, b, taking ? 0.5 * (1 - ease(t / 0.3)) : 0, AT_DOORS, 'shut', world.t);
      car.rear = OPEN * (1 - ease((t - 0.1) / 0.5));
      if (t < 0.75) return false;
      delete car.rear;
      b.busy = false;
      e.gurney.visible = false;
      tookThem(world, e);
      next(world, e);
      return false;
    }
    default: {
      // Off without them? They stand there until it stops.
      if (isMoving(car)) return false;
      // An officer at the wheel of it: they don't argue, they get in the other side.
      const taken = car.seats[0]! >= 0;
      if (taken && !e.done.includes('lift')) {
        e.done.push('lift');
        medicSay(world, "You're driving? Fine. Mercy General. The brakes are more of a suggestion.");
      }
      if (!a.seat && climbIn(world, car, a, car.seats[1]! >= 0 ? 'back' : 'side')) seat(world, car, a, car.seats[1]! >= 0 ? 'back' : 'side'); // prettier-ignore
      const mine = !taken
        ? 'wheel'
        : car.seats[1]! >= 0 || a.seat?.x === seatsIn(car)[1]!.x
          ? 'back'
          : 'side';
      if (!b.seat && climbIn(world, car, b, mine)) seat(world, car, b, mine);
      return !!a.seat && !!b.seat;
    }
  }
}
function climbIn(world: World, car: Vehicle, m: Medic, where: 'wheel' | 'side' | 'back'): boolean {
  const door = { wheel: { x: 1.75, z: 1.3 }, side: { x: -1.75, z: 1.3 }, back: { x: 0, z: AT_DOORS } }[where];
  const at = carPoint(car, door);
  return goTo(world, m, at, car.yaw, 12) && dist2d(m.pos, at) < 4;
}

/** The doors are shut on whoever they came for: they go where the ambulance goes, and are off this call. */
export function tookThem(world: World, e: EmsCall): void {
  if (!e.held || !e.patient) return;
  world.events.push({ t: world.t, type: 'emsTransport', patient: e.patient });
  takeAway(world, e.patient, e.base);
  e.held = false;
  e.done.push('took');
}

/** The other one is hurt in the middle of it: the stretcher is let down off the back of the ambulance. */
export function rollOut(e: EmsCall, car: Vehicle | undefined): void {
  if (!car || !e.gurney.visible || !(e.gurney.up > 0)) return;
  e.gurney.pos = ahead(e.gurney.pos, e.gurney.yaw, -1.6 * DT);
  threshold(e, car);
}

/** The stretcher is where its pusher is, unless they have let go of it. */
export function follow(e: EmsCall, b: Medic, car: Vehicle | undefined): void {
  if (!e.gurney.visible || !e.grip) return;
  e.gurney.pos = { x: b.pos.x + Math.sin(b.yaw) * GURNEY_REACH, y: 0, z: b.pos.z + Math.cos(b.yaw) * GURNEY_REACH }; // prettier-ignore
  e.gurney.yaw = b.yaw;
  if (car && (e.phase === 'board' || !e.out)) threshold(e, car);
  else {
    e.gurney.up = 0;
    // Pumped back up to pushing height as they set off.
    if (b.path.length) e.gurney.deck = Math.min(DECK_HIGH, e.gurney.deck + DT * 0.6);
  }
}

/** Straight on (or back: -1), if there is a clear road that way: how far it can go (m), up to `far`. */
export function roadAhead(world: World, car: Vehicle, far: number, way: 1 | -1 = 1): number {
  const probe: Vehicle = { ...car, id: TAIL, pos: { ...car.pos }, seats: [] };
  const rest = world.cars;
  world.cars = rest.filter((c) => c !== car);
  let d = 0;
  while (d < far) {
    probe.pos = carPoint(car, { x: 0, z: way * (d + 1) });
    if (carBlocked(world, probe)) break;
    d++;
  }
  world.cars = rest;
  return d;
}

/** Beside the stretcher as it goes, a hand on it: a spot that moves, so no planned path. True when there. */
export function alongside(world: World, e: EmsCall, m: Medic, b: Medic): void {
  const g = e.gurney;
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const side = (m.pos.x - g.pos.x) * c - (m.pos.z - g.pos.z) * s >= 0 ? 1 : -1;
  const at = (x: number, z: number): Vec3 => ({
    x: g.pos.x + x * c + z * s,
    y: 0,
    z: g.pos.z - x * s + z * c,
  });
  // Level with their chest; with no room there, further back on the same side (never across, through whoever
  // is on it); through a door, or along a wall, behind whoever is pushing.
  const to = [0.25, -0.7, -1.5].map((z) => at(side * 0.8, z)).find((p) => standable(world, p) && world.cars.every((q) => clearance(q, p) > 0.3)) ?? at(side * 0.3, -GURNEY_REACH - 0.8); // prettier-ignore
  const d = dist2d(m.pos, to);
  if (d > 3) {
    goTo(world, m, to, b.yaw);
    return;
  }
  m.path = [];
  delete m.goal;
  const step = Math.min(d, 3.2 * DT);
  if (d > 0.05) {
    const p = {
      x: m.pos.x + ((to.x - m.pos.x) / d) * step,
      y: 0,
      z: m.pos.z + ((to.z - m.pos.z) / d) * step,
    };
    if (standable(world, p)) m.pos = p;
  }
  m.face = b.yaw;
}
