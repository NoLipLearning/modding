import type { Vec3 } from '@ci/shared';
import { above } from '../raycast';
import type { Civilian, World } from '../types';

// One nearby person can kneel beside a casualty. Never change orders, navigation or health.
export function chooseHelper(
  world: World,
  safe: (world: World) => boolean,
  visible: (world: World, a: Vec3, b: Vec3) => boolean,
) {
  if (world.horde) return;
  let best = 1.65;
  let pair: { helper: Civilian; patient: Civilian } | undefined;
  for (const patient of world.civilians) {
    if (
      patient.state !== 'down' ||
      patient.hp <= 0 ||
      patient.t < 2 ||
      patient.fighter ||
      world.ems?.patient === patient.id
    )
      continue;
    for (const helper of world.civilians) {
      if (
        (helper.state !== 'idle' && helper.state !== 'cower') ||
        helper.fighter ||
        helper.hp <= 0 ||
        helper.stagger > 0 ||
        helper.phoneOut ||
        helper.react ||
        Object.keys(helper.told).length
      )
        continue;
      const d = Math.hypot(patient.pos.x - helper.pos.x, patient.pos.z - helper.pos.z);
      if (d < 0.55 || d > best) continue;
      if (
        !pair &&
        (!safe(world) ||
          world.events.some(
            (e) =>
              world.t - e.t < 2 &&
              (e.type === 'taser' || e.type === 'civilianHit' || (e.type === 'door' && e.how === 'kick')),
          ))
      )
        return;
      if (!visible(world, above(world, helper.pos, 0.95), above(world, patient.pos, 0.32))) continue;
      best = d;
      pair = { helper, patient };
    }
  }
  return pair;
}
