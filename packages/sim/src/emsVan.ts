import { dist2d, wrapAngle, type Vec3 } from '@ci/shared';
import {
  ahead,
  clearance,
  cotReach,
  goTo,
  GURNEY_REACH,
  RADIUS,
  settle,
  standable,
  type Medic,
  toLocal,
} from './emsCrew';
import { DECK_HIGH, DECK_LOW, medicSay } from './emsCare';
import { ease, medicPose, type MedicAct } from './emsPose';
import type { EmsCall } from './ems';
import {
  BACK,
  CAB_OPEN,
  HINGE,
  hold,
  leafAt,
  OPEN,
  onLeaf,
  reach,
  stand,
  swing,
  type Leaf,
} from './emsDoors';
import { collide } from './player';
import { solidsNearPoint } from './colliderGrid';
import { geometryNow } from './stopCar';
import { takeAway } from './emsPatient';
import { carBlocked, carPoint, seatsIn, VAN_PERCH } from './vehicle';
import { DT, type Vehicle, type World } from './types';

/** The two medics and their ambulance: getting in and out, its back doors, and the stretcher through them. */

/** How high the floor in the back is (m). */
const FLOOR = 0.56;
/** Where whoever works the back doors walks up to, up close to the handles, and out of the way of them. */
const AT_DOORS = BACK - 0.95;
const CLOSE = BACK - 0.34;
const CLEAR = BACK - 0.98;
/** Beside the door that is shut next, well clear of whoever climbs in. */
const BY_LEAF = { x: 1.23, z: BACK - 1.22 };
/** Where they stand with the stretcher right out of it. */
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
  const pose = medicPose(m.act, world.t).slice();
  // In: the door after them, pulled by its handle.
  const d = m.door;
  if (d?.way === 'in' && !m.hop) {
    d.sat ??= world.t;
    const t = world.t - d.sat;
    const leaf = leafOf(d.side);
    swing(car, leaf, Math.min(leafAt(car, leaf), CAB_OPEN * (1 - ease((t - 0.12) / 0.38))));
    if (d.side) hold(car, m, pose, { hand: d.side > 0 ? 'L' : 'R', leaf, ...CAB_GRIP, k: Math.min(t / 0.15, (0.62 - t) / 0.15) }); // prettier-ignore
    if (t > 0.62) delete m.door;
  }
  settle(m, pose, d ? 18 : 10);
}
/** The door they use on that side (at the back, the one on the bench's side). */
const leafOf = (side: 1 | -1 | 0): Leaf => (side > 0 ? 2 : side < 0 ? 3 : 1);
const CAB_GRIP = { r: HINGE.cab.edge, y: HINGE.cab.y };

/** Seconds into or out of a seat. */
const HOP_S = 0.5;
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
/** Seconds till the cab door is open enough to step out; and from their feet landing to its being shut. */
const DOOR_S = 0.38;
const SHUT_S = 0.62;
/** Beside the cab, in its own frame (the driver's side): where they land, and out of the way of the door. */
const LAND = { x: 1.45, z: 0.78 };
const BY_CAB = { x: 1.78, z: 0.66 };
/**
 * Getting out of the cab: its door open, a step down, and the door shut behind them. True while they are at it:
 * nothing else moves them.
 */
export function hopping(world: World, m: Medic): boolean {
  if (m.seat || !m.out) return false;
  const d = m.door;
  const car = d && world.cars.find((c) => c.ambulance && !c.engine && dist2d(c.pos, m.pos) < 4);
  if (d && car && d.side) {
    const t = world.t - d.at;
    const leaf = leafOf(d.side);
    const s = d.side;
    const hand = s > 0 ? 'L' : 'R';
    const down = t - DOOR_S - HOP_S;
    if (down < 0) {
      swing(car, leaf, CAB_OPEN * ease(t / DOOR_S));
      hopTo(world, m, m.out.land, car.yaw, 0);
      if (t > DOOR_S && m.act !== 'stepOut') [m.act, m.since] = ['stepOut', world.t];
      const pose = medicPose(
        t > DOOR_S ? 'stepOut' : 'ride',
        t > DOOR_S ? world.t - m.since : world.t,
      ).slice();
      hold(car, m, pose, { hand, leaf, ...CAB_GRIP, k: Math.min(t / 0.12, 1) });
      settle(m, pose, 18);
      return true;
    }
    delete m.hop;
    if (down < SHUT_S) {
      // Back out of its way, and it swings shut past them.
      const k = ease(down / 0.42);
      swing(car, leaf, CAB_OPEN * (1 - ease((down - 0.12) / 0.4)));
      const [from, to] = [toLocal(car, m.out.land), toLocal(car, m.out.pos)];
      const spot = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, turn: -s * 0.75 * k };
      const grip = Math.min(1, (0.48 - down) / 0.12);
      stand(world, car, m, spot, 'cabDoor', [{ hand: s > 0 ? 'R' : 'L', leaf, ...CAB_GRIP, k: grip }]);
      delete m.up;
      return true;
    }
    swing(car, leaf, 0);
  }
  m.act = 'stand';
  delete m.door;
  delete m.hop;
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
  // Not before the door is open.
  m.hop!.at = world.t + DOOR_S;
  m.door = { side, way: 'out', at: world.t };
  delete m.seat;
  // Parked up against a post or a hedge: beside it, not in it.
  const clear = (at: { x: number; z: number }) => {
    const p = carPoint(car, { x: side * at.x, z: at.z });
    collide(p, RADIUS, solidsNearPoint(geometryNow(world).solids, p.x, p.z, 0.4), world.level.bounds);
    return p;
  };
  m.out = { pos: clear(BY_CAB), yaw: car.yaw, land: clear(LAND) };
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

const BACK_GRIP = { r: HINGE.back.handle, y: HINGE.back.y };
/** Shutting one back door: they take it by its edge and walk it round, always behind it. `u` 0 to 1. */
function shutLeaf(world: World, car: Vehicle, m: Medic, leaf: 0 | 1, t: number, secs: number): void {
  const s = leaf ? -1 : 1;
  swing(car, leaf, OPEN * (1 - ease(t / secs)));
  const a = leafAt(car, leaf);
  const edge = onLeaf(leaf, a, HINGE.back.edge);
  const k = ease((1.5 - a) / 1.5);
  stand(world, car, m, { x: edge.x - s * 0.25, z: BY_LEAF.z + (CLOSE - BY_LEAF.z) * k }, 'shut', [
    { hand: s > 0 ? 'L' : 'R', leaf, r: HINGE.back.edge, y: HINGE.back.y, k: Math.min(1, (t + 0.15) / 0.15) },
  ]);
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
  switch (e.part) {
    case 0:
      if (!goTo(world, m, carPoint(car, { x: 0, z: AT_DOORS }), car.yaw, 12)) return false;
      if (Math.abs(wrapAngle(m.yaw - car.yaw)) > 0.25) return false;
      e.gurney = { pos: carPoint(car, { x: 0, z: STOWED + GURNEY_REACH }), yaw: car.yaw, visible: true, up: FLOOR, deck: DECK_LOW }; // prettier-ignore
      next(world, e);
      return false;
    case 1: {
      // A step in, a hand on each handle, back with them, and let them fly.
      m.busy = car.loading = true;
      swing(car, 0, OPEN * ease((t - 0.36) / 0.8));
      swing(car, 1, OPEN * ease((t - 0.44) / 0.8));
      const back = ease(leafAt(car, 0) / 0.75);
      const z = t < 0.4 ? AT_DOORS + (CLOSE - AT_DOORS) * ease(t / 0.34) : CLOSE + (CLEAR - CLOSE) * back;
      const grip = (leaf: Leaf) => Math.min(t / 0.3, 1, (1.05 - leafAt(car, leaf)) / 0.25);
      stand(world, car, m, { x: 0, z }, 'doors', [
        { hand: 'L', leaf: 0, ...BACK_GRIP, k: grip(0) },
        { hand: 'R', leaf: 1, ...BACK_GRIP, k: grip(1) },
      ]);
      if (t > 1.4) next(world, e);
      return false;
    }
    case 2: {
      // In for its handles, then back with it.
      const k = ease(t / 0.45);
      car.loading = true;
      put(world, car, m, 0, CLEAR + (STOWED - CLEAR) * k, 'push', world.t);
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
  const way = e.clear ?? 1;
  const [first, last] = way > 0 ? ([0, 1] as const) : ([1, 0] as const);
  switch (e.part) {
    case 0: {
      const k = ease(t / 1.4);
      b.busy = true;
      put(world, car, b, 0, AT_BACK + (STOWED - AT_BACK) * k, 'push', world.t);
      e.grip = true;
      car.rear = OPEN;
      if (t > 1.5) {
        // Out of it on the side their partner is not on, and that is the door they shut first.
        const [dx, dz] = [a.pos.x - car.pos.x, a.pos.z - car.pos.z];
        e.clear = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw) > 0 ? -1 : 1;
        next(world, e);
      }
      return false;
    }
    case 1: {
      // Right out of the way, beside the first door to shut, and only then does the other one get in.
      e.grip = false;
      const k = ease((t - 0.32) / 0.6);
      const z = STOWED + (BY_LEAF.z - STOWED) * ease(t / 0.55);
      stand(world, car, b, { x: way * BY_LEAF.x * k, z }, t < 0.3 ? 'push' : 'shut');
      if (!taking) {
        if (t > 0.95) next(world, e);
        return false;
      }
      const up = (t - 0.6) / 1.7;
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
      // One door, across, the other one, and two slaps on it: good to go.
      if (t < 0.7) {
        shutLeaf(world, car, b, first, t, 0.7);
        return false;
      }
      swing(car, first, 0);
      if (t < 1.3) {
        const k = ease((t - 0.7) / 0.6);
        const x = way * (-0.22 + (0.22 - BY_LEAF.x) * k);
        stand(world, car, b, { x, z: CLOSE + (BY_LEAF.z - CLOSE) * Math.min(1, k * 1.5) }, 'shut');
        return false;
      }
      if (t < 2.0) {
        shutLeaf(world, car, b, last, t - 1.3, 0.7);
        return false;
      }
      swing(car, last, 0);
      const slap = Math.abs(Math.sin(((t - 2.0) / 0.5) * Math.PI * 2));
      const flat = onLeaf(last, 0, 0.62);
      const palm = carPoint(car, { x: flat.x, z: flat.z - 0.06 - 0.2 * slap });
      stand(world, car, b, { x: way * 0.12, z: CLOSE }, 'shut');
      const pose = medicPose('shut', 0).slice();
      reach(pose, { ...b.pos }, b.yaw, way > 0 ? 'R' : 'L', { ...palm, y: 1.22 });
      settle(b, pose, 30);
      if (t < 2.5) return false;
      b.busy = false;
      e.gurney.visible = false;
      tookThem(world, e);
      next(world, e);
      return false;
    }
    default: {
      // Off without them? They stand there until it stops.
      if (isMoving(car)) {
        for (const m of [a, b])
          if (m.door && !m.seat) {
            delete m.door;
            m.busy = false;
          }
        return false;
      }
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
      return [a, b].every((m) => m.seat && !m.hop && !m.door);
    }
  }
}
/** Seconds from a hand on the cab door to a foot on the step. */
const OPEN_S = 0.55;
/** To their door, and it open. True once they can get in: it is shut after them from the seat (`ride`). */
function climbIn(world: World, car: Vehicle, m: Medic, where: 'wheel' | 'side' | 'back'): boolean {
  const s = where === 'wheel' ? 1 : where === 'side' ? -1 : 0;
  if (m.door?.way !== 'in' || m.door.side !== s) {
    const at = carPoint(car, s ? { x: s * 1.75, z: 0.5 } : { x: 0, z: AT_DOORS });
    if (!goTo(world, m, at, car.yaw - s * 0.7, 12) || dist2d(m.pos, at) >= 4) return false;
    m.door = { side: s, way: 'in', at: world.t };
    m.climbFrom = { ...m.pos, yaw: m.yaw };
  }
  const t = world.t - m.door.at;
  const leaf = leafOf(s);
  m.busy = true;
  swing(car, leaf, CAB_OPEN * ease((t - 0.18) / (OPEN_S - 0.18)));
  const to = s ? { x: s * 1.36, z: 0.5 } : { x: 0, z: AT_DOORS };
  const k = ease(t / 0.25);
  const r = s ? HINGE.cab.handle : HINGE.back.handle;
  const y = s ? HINGE.cab.y : HINGE.back.y;
  stand(world, car, m, { ...to, turn: -s * 0.7 }, 'cabDoor', [{ hand: s < 0 ? 'L' : 'R', leaf, r, y, k: t / 0.15 }]); // prettier-ignore
  const from = m.climbFrom ?? m.pos;
  m.pos = { x: from.x + (m.pos.x - from.x) * k, y: 0, z: from.z + (m.pos.z - from.z) * k };
  if (m.climbFrom) m.yaw = wrapAngle(m.climbFrom.yaw + wrapAngle(m.yaw - m.climbFrom.yaw) * k);
  if (t < OPEN_S) return false;
  delete m.climbFrom;
  m.busy = false;
  return true;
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
  e.gurney.pos = { ...ahead(b.pos, b.yaw, cotReach(e.gurney.tilt)), y: 0 };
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
