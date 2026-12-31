/** What the officer aims with, for Front/Hud/Crosshair.cs: `CrosshairFacts`. */
import { shotgunStats, type World } from '@ci/sim';

export function crosshairFacts(w: World) {
  const o = w.officer;
  return {
    weapon: o.weapon,
    velX: o.vel.x,
    velZ: o.vel.z,
    aim: o.aimBlend,
    recoil: o.recoil,
    cone: o.weapon === 4 && o.longGun?.id === 'shotgun' ? shotgunStats(w).cone : 0,
  };
}
