import type { World } from '@ci/sim';
import { sfx } from './sfx';

/**
 * Engines and sirens: the nearest car's engine by distance and speed, and the siren of the
 * nearest car that has it on. With no cars, the idling engine of the call's parked car.
 * `held`: the game is paused, so they all wait.
 */
export function carSounds(w: Pick<World, 'officer' | 'cars'>, held = false): void {
  if (held) {
    sfx.setSiren(0);
    sfx.setEngine(0);
    return;
  }
  const o = w.officer.pos;
  const dist = (c: { pos: { x: number; z: number } }) => Math.hypot(c.pos.x - o.x, c.pos.z - o.z);
  if (!w.cars.length) {
    sfx.setSiren(0);
    sfx.setEngine(Math.min(0.05, 0.05 / (1 + Math.hypot(o.x + 4.4, o.z + 3) * 0.25)));
    return;
  }
  let car = w.cars[0]!;
  for (const c of w.cars) if (dist(c) < dist(car)) car = c;
  const rev = Math.min(1, Math.abs(car.speed) / 24);
  sfx.setEngine(Math.min(0.08, (0.05 + rev * 0.05) / (1 + dist(car) * 0.25)), rev);
  let siren = Infinity;
  for (const c of w.cars) if (c.siren) siren = Math.min(siren, dist(c));
  sfx.setSiren(siren < Infinity ? 1 / (1 + siren * 0.08) : 0);
}
