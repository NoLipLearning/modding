import { DS, railOf, spikePoints, type XZ } from './pursuitRail';
import type { Vehicle, World } from './types';
import { CAR_HALF } from './vehicle';
import { isOwnCar, noteTry } from './pursuitTries';

/** Traffic pulls over until it is this far from the middle of the road the chase is using (m). */
const YIELD_AT = 3;
/** Right against the kerb: when he is on their side of the road. */
const KERB_AT = 4.6;

const pursuitCars = (world: World): Vehicle[] => world.cars.filter((c) => c.rail !== undefined);

/**
 * What ordinary traffic should do about the chase: pull in and stop at `stopAt` (it is beside the
 * path and the chase is coming), `clear` (it is on the path: keep going until it is off it), or null.
 */
export function pursuitYield(world: World, car: Vehicle): { stopAt: XZ } | 'clear' | null {
  const p = world.pursuit;
  if (!p || p.phase === 'coming' || p.phase === 'over' || car.rail !== undefined) return null;
  const point = spikePoints(world.level).find((x) => x.id === p.point);
  if (!point) return null;
  const line = pursuitCars(world);
  // (Everybody standing still is only the end of it once they are braking for good.)
  if (!line.length || (p.stop && line.every((c) => c.speed < 1))) return null;
  const rail = railOf(world.level, point);
  const head = Math.max(...line.map((c) => c.rail ?? 0));
  const tail = Math.min(...line.map((c) => c.rail ?? 0));
  // Only the stretch the chase has yet to cover (and a little behind its last car).
  const from = Math.max(0, Math.floor((tail - 12) / DS));
  // (All the way to the end: a car needs a few seconds to get over, and the chase covers 22 m a second.)
  void head;
  const to = rail.x.length - 1;
  let near = Infinity;
  let at = from;
  for (let i = from; i <= to; i += 4) {
    const d = Math.hypot(rail.x[i]! - car.pos.x, rail.z[i]! - car.pos.z);
    if (d < near) {
      near = d;
      at = i;
    }
  }
  if (near > 10) return null;
  const j = Math.min(rail.x.length - 1, at + 4);
  const k = Math.max(0, at - 4);
  const along = Math.atan2(rail.x[j]! - rail.x[k]!, rail.z[j]! - rail.z[k]!);
  const parallel = Math.abs(Math.sin(car.yaw - along)) < 0.3;
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const ahead = 1 + Math.abs(car.speed) * 0.9;
  if (!parallel) {
    // Turning or crossing: stop short of the road the chase is on, or (too close for that) carry on through.
    // (Only stop where the stopping distance still leaves it short of the chase's path.)
    if (near < ahead + 4.5) return 'clear';
    return { stopAt: { x: car.pos.x + fx * ahead, z: car.pos.z + fz * ahead } };
  }
  // In its lane beside the chase: over to the kerb, away from the middle, and stop. The spot is
  // worked out from the road (not from the car's own heading, which is still crooked after a turn).
  const ax = Math.sin(along);
  const az = Math.cos(along);
  const sense = fx * ax + fz * az >= 0 ? 1 : -1;
  // Which side of the middle it is on (straddling the middle: its own left).
  let side = (car.pos.x - rail.x[at]!) * az - (car.pos.z - rail.z[at]!) * ax;
  if (Math.abs(side) < 0.4) side = fz * az + fx * ax >= 0 ? 1 : -1;
  const sx = az * Math.sign(side);
  const sz = -ax * Math.sign(side);
  const go = (ahead + 5) * sense;
  // The point on the middle line level with the car, then forward and out to the kerb.
  const t = (car.pos.x - rail.x[at]!) * ax + (car.pos.z - rail.z[at]!) * az;
  const off = Math.max(p.style === 'wrong' && side > 0 ? KERB_AT : YIELD_AT, Math.abs(side));
  return {
    stopAt: { x: rail.x[at]! + ax * (t + go) + sx * off, z: rail.z[at]! + az * (t + go) + sz * off },
  };
}

const boxAxes = (c: Vehicle): [XZ, XZ] => [
  { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) },
  { x: Math.sin(c.yaw), z: Math.cos(c.yaw) },
];
/** Half the width of a car's footprint measured along `axis`. */
function reach(c: Vehicle, axis: XZ): number {
  const [r, f] = boxAxes(c);
  return (
    CAR_HALF.x * Math.abs(r.x * axis.x + r.z * axis.z) + CAR_HALF.z * Math.abs(f.x * axis.x + f.z * axis.z)
  );
}

/**
 * The last resort: a car that still ended up in the chase's way (stuck in a junction, mid-turn) is
 * shunted sideways out of it, so nothing ever drives through anything. Returns how many were moved.
 */
export function shoveFromChase(world: World): number {
  let n = 0;
  for (const r of pursuitCars(world)) {
    if (r.speed < 1) continue;
    const [right] = boxAxes(r);
    for (const c of world.cars) {
      if (c.rail !== undefined) continue;
      const dx = c.pos.x - r.pos.x;
      const dz = c.pos.z - r.pos.z;
      if (dx * dx + dz * dz > 36) continue;
      const apart = [...boxAxes(r), ...boxAxes(c)].some(
        (a) => Math.abs(dx * a.x + dz * a.z) >= reach(r, a) + reach(c, a),
      );
      if (apart) continue;
      const side = dx * right.x + dz * right.z;
      const push = (CAR_HALF.x + reach(c, right) - Math.abs(side) + 0.05) * (side < 0 ? -1 : 1);
      c.pos.x += right.x * push;
      c.pos.z += right.z * push;
      c.speed = 0;
      if (isOwnCar(c)) noteTry(world, 'roadblock');
      n += 1;
    }
  }
  return n;
}
