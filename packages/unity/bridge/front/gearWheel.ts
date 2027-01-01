import { LONG_GUN_NAME, type World } from '@ci/sim';

/** What hangs on the officer's belt (Hud/GearWheel.cs). */
export function gearFacts(w: World) {
  const o = w.officer;
  const g = o.longGun;
  return {
    weapon: o.weapon,
    ammo: o.ammo,
    magSize: w.equipment.pistol.magSize,
    mags: o.mags,
    taser: !!o.taser,
    taserSpares: o.taserSpares,
    light: o.fl,
    pepper: o.pepper,
    ...(g ? { longGun: { name: LONG_GUN_NAME[g.id], mag: g.mag, spare: g.spare } } : {}),
  };
}
