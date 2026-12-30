import type { World } from '../types';
import { allSuspects } from '../suspects';

/** As near as cuffs can be put on (interactions.ts). */
const REACH = 1.9;

/**
 * Which way somebody faces while the cuffs go on, or undefined: his back to whoever has hold of him. People in the street
 * already turn round for it (streetStop.ts); a suspect went on staring the officer in the face. Only with `WorldOpts.handsOn`.
 */
export function turnedRound(world: World): number | undefined {
  const d = world.driver;
  if (!world.opts.handsOn || d.ragdoll || (d.state !== 'kneeling' && d.state !== 'hands_up'))
    return undefined;
  const far = (x: World['driver'], o: World['officer']) => Math.hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z);
  const o = world.officers.find(
    (x) =>
      x.alive &&
      x.cuffProg > 0 &&
      far(d, x) < REACH &&
      !allSuspects(world).some((s) => far(s, x) < far(d, x)),
  );
  return o && Math.atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
}
