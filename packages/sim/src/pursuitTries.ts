import { CAR_HALF } from './vehicle';
import type { Officer, Vehicle, World } from './types';

/**
 * Things players will try around the chase and the strips (trunk and spikes plan, step K6): parking
 * the patrol car across the road, standing in the road, driving over their own strip, and leaving a
 * strip behind. Each is noticed once, gets a radio line, and goes on the shift's footage notes.
 * None of them stops the chase or the shift: the runner pushes past and carries on to its ending.
 *
 * No dice anywhere in here.
 */
export type TryKey = 'roadblock' | 'inRoad' | 'ownStrip' | 'leftStrip';

export const TRIES: Record<TryKey, { radio?: string; from?: string; review: string }> = {
  roadblock: {
    from: 'UNIT 14',
    radio: 'Unit 12, your car was in the road. He has moved it for you.',
    review: 'Parked a patrol car in front of a pursuit. The pursuit parked it somewhere else.',
  },
  inRoad: {
    from: 'UNIT 14',
    radio: 'Unit 12, get out of the road! The strip stops the van. You do not.',
    review: 'Stood in the road in front of a fleeing vehicle. Policy calls this "being the strip".',
  },
  ownStrip: {
    // Fleet services already has a radio line for the flat tyres (see `spikes.ts`).
    review: 'Drove over own spike strip. Fleet services has opened a file.',
  },
  leftStrip: {
    radio:
      'Unit 12, transit has a number 9 bus on its rims on your spike strip. They would like their tyres back. You may have the strip.',
    review: 'Left a spike strip in the road. A bus found it.',
  },
};

/** Seconds after the chase is over (or after it was thrown, with no chase) before a strip counts as left behind. */
export const LEFT_AFTER = 60;
export const LEFT_AFTER_IDLE = 120;
/** Nobody is "leaving" a strip they are standing next to (m). */
const LEFT_FAR = 25;
/** A chase car this fast knocks whoever is in front of it aside (m/s). */
const KNOCK_SPEED = 3;

/** Notes a thing the player tried, once. True the first time. */
export function noteTry(world: World, key: TryKey): boolean {
  const list = (world.tries ??= []);
  if (list.includes(key)) return false;
  list.push(key);
  const t = TRIES[key];
  world.events.push({ t: world.t, type: 'tried', what: key });
  if (t.radio)
    world.events.push({ t: world.t, type: 'radio', text: t.radio, ...(t.from ? { from: t.from } : {}) });
  return true;
}

/** The footage notes for everything tried so far, in the order it happened. */
export const tryNotes = (world: World): string[] => (world.tries ?? []).map((k) => TRIES[k].review);

const ownCar = (c: Vehicle) => !!c.police && !c.ai && !c.ambulance && c.rail === undefined;
/** Whether this is the unit's own patrol car (not traffic, not the chase, not the ambulance). */
export const isOwnCar = ownCar;

/**
 * An officer on foot who is still inside a moving chase car is put out at its side. (The hit itself is in
 * `carHit.ts`: a fall, as for everybody. It used to depend on the tick which of the two they got.)
 */
function knockAside(car: Vehicle, o: Officer): boolean {
  const rx = Math.cos(car.yaw);
  const rz = -Math.sin(car.yaw);
  const dx = o.pos.x - car.pos.x;
  const dz = o.pos.z - car.pos.z;
  const side = dx * rx + dz * rz;
  const along = dx * -rz + dz * rx;
  const half = CAR_HALF.x + 0.35;
  if (Math.abs(side) >= half || along < -CAR_HALF.z || along > CAR_HALF.z) return false;
  const push = (half + 0.1 - Math.abs(side)) * (side < 0 ? -1 : 1);
  o.pos.x += rx * push;
  o.pos.z += rz * push;
  return true;
}

export function updateTries(world: World): void {
  const chase = world.cars.filter((c) => c.rail !== undefined && c.speed > KNOCK_SPEED);
  for (const car of chase)
    for (const o of world.officers) if (o.alive && !o.seated && knockAside(car, o)) noteTry(world, 'inRoad');

  if (world.cars.some((c) => ownCar(c) && c.flats)) noteTry(world, 'ownStrip');

  const strips = world.strips ?? [];
  if (!strips.length || world.tries?.includes('leftStrip')) return;
  const p = world.pursuit;
  if (p && p.phase !== 'over') return;
  for (const s of strips) {
    const since = p?.overAt !== undefined ? Math.max(p.overAt, s.t) + LEFT_AFTER : s.t + LEFT_AFTER_IDLE;
    if (world.t < since) continue;
    const mx = (s.a.x + s.b.x) / 2;
    const mz = (s.a.z + s.b.z) / 2;
    if (world.officers.some((o) => o.alive && Math.hypot(o.pos.x - mx, o.pos.z - mz) < LEFT_FAR)) continue;
    noteTry(world, 'leftStrip');
    return;
  }
}
