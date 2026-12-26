import type { Vec3 } from '@ci/shared';
import type { Vehicle } from './types';

/** Most dents one car carries, and how near (m) and how deep (together) a spot can be hit again. */
const MOST = 6;
const SAME = 0.8;
const FULL = 1;
/** The body the dents are drawn on: half its width and length. */
const BODY = { x: 0.95, z: 2.4 };

/** A dent in a car's bodywork: where on it (its left, its front), and how deep (0 to 1). */
export function bend(car: Vehicle, x: number, z: number, deep: number): void {
  car.dents = [...(car.dents ?? []), { x, z, deep }].slice(-MOST);
}

/** How deep a hit at this speed (m/s) goes: nothing at a crawl, a crumpled end near top speed. */
export const dentDepth = (speed: number): number => Math.min(1, Math.max(0, (Math.abs(speed) - 4) / 16));

/**
 * The car hit something at `at` (world) doing `speed`. The same corner run into again goes a little
 * deeper, but never past fully crumpled, so ramming one wall for a minute doesn't fold the car up.
 */
export function dentAt(car: Vehicle, at: Vec3, speed: number): void {
  // The big ones shrug it off, and are drawn from other parts.
  if (car.ambulance || car.engine || car.hirail) return;
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  const dx = at.x - car.pos.x;
  const dz = at.z - car.pos.z;
  let x = dx * c - dz * s;
  let z = dx * s + dz * c;
  // Out to the side or the end it is nearest to.
  if (Math.abs(x) / BODY.x > Math.abs(z) / BODY.z) x = Math.sign(x) * BODY.x;
  else z = Math.sign(z || 1) * BODY.z;
  x = Math.max(-BODY.x, Math.min(BODY.x, x));
  z = Math.max(-BODY.z, Math.min(BODY.z, z));
  const there = (car.dents ?? [])
    .filter((d) => Math.hypot(d.x - x, d.z - z) < SAME)
    .reduce((n, d) => n + d.deep, 0);
  const deep = Math.min(dentDepth(speed), FULL - there);
  if (deep < 0.08 || (car.dents?.length ?? 0) >= MOST) return;
  bend(car, Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round(deep * 100) / 100);
}
