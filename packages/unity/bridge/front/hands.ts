import { gunsIn, trunkCar, type World } from '@ci/sim';

/** What the keys ask of the call (Hands.cs): the long gun, the trunk behind the officer, and whether Space is the handbrake. */
export function handsFacts(w: World) {
  const o = w.officer;
  const car = trunkCar(w, o);
  return {
    weapon: o.weapon,
    ...(o.longGun ? { longGun: o.longGun.id } : {}),
    ...(car ? { trunk: gunsIn(car, w.equipment).map((g) => g.id) } : {}),
    rolling:
      !!o.seated &&
      w.cars.some((c) => Math.abs(c.speed) > 2 && Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) < 2),
  };
}
