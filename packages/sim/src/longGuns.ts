import type { Equipment } from '@ci/shared';
import { trunkCar } from './spikes';
import { longGunRadio } from './longGunPeople';
import type { LongGun, LongGunId, Officer, Vehicle, World } from './types';

/**
 * Long guns from the trunk (plan 08, part L, step L2: carry rules). A patrol car's trunk holds one
 * of each long gun. An officer at the trunk takes one (one each) and puts it back the same way.
 * While it is in their hands (weapon 4) they cannot cuff, search, give aid, take someone down or
 * pick up a dropped gun; switching to anything else slings it on their back and frees the hands.
 * It goes back in the trunk at the end of every call. Firing comes with each gun's own step.
 *
 * No dice in here, so taking a gun never shifts what else happens on a seed.
 */

export const LONG_GUNS: readonly LongGunId[] = ['beanbag', 'shotgun', 'rifle'];

/** What the department calls each one, for hints and the review. */
export const LONG_GUN_NAME: Record<LongGunId, string> = {
  beanbag: 'beanbag shotgun',
  shotgun: 'shotgun',
  rifle: 'rifle',
};

/**
 * What the long-gun key asks for at the trunk: with nothing carried, the first gun the officer may
 * take; carrying one, the next in order (a swap), and after the last, putting it back. Null when
 * there is nothing to do. Which guns an officer may take is the career locker's call (by rank).
 */
export function nextTrunkGun(
  held: LongGunId | undefined,
  inCar: readonly LongGunId[],
  mayTake: (id: LongGunId) => boolean,
): LongGunId | 'return' | null {
  const order = LONG_GUNS.filter((id) => mayTake(id) && inCar.includes(id));
  if (!held) return order[0] ?? null;
  return order.find((id) => LONG_GUNS.indexOf(id) > LONG_GUNS.indexOf(held)) ?? 'return';
}

/** A full gun as it sits in the trunk: loaded, with its spare ammunition. */
export function freshGun(id: LongGunId, eq: Equipment): LongGun {
  if (id === 'rifle') {
    const r = eq.rifle;
    const mag = r?.magSize ?? 20;
    return { id, mag, spare: mag * Math.max(0, (r?.mags ?? 2) - 1) };
  }
  const s = id === 'beanbag' ? eq.beanbag : eq.shotgun;
  return { id, mag: s?.shells ?? 5, spare: s?.spareShells ?? 5 };
}

/** The long guns still in a car (a patrol car starts with one of each; missing means untouched). */
export function gunsIn(car: Vehicle, eq: Equipment): LongGun[] {
  if (car.guns) return car.guns;
  return car.police && !car.ambulance ? LONG_GUNS.map((id) => freshGun(id, eq)) : [];
}

/** True while a long gun is in the officer's hands (not slung): both hands are taken. */
export const handsFull = (o: Officer): boolean => o.weapon === 4 && !!o.longGun;

/** The plain reason a two-handed job is refused while a long gun is in hand. */
export const slingFirst = (o: Officer): string =>
  `Sling the ${LONG_GUN_NAME[o.longGun?.id ?? 'shotgun']} first (1, 2 or 3)`;

const oiOf = (w: World) => {
  const i = w.officers.indexOf(w.officer);
  return i > 0 ? { oi: i } : {};
};

/**
 * The long-gun key at the trunk: take `want` (putting back the one you carry first, if any), or
 * put yours back when `want` is 'return'. False when nothing changed.
 */
export function trunkGun(world: World, want: LongGunId | 'return'): boolean {
  const o = world.officer;
  if (o.strip) return false;
  const car = trunkCar(world);
  if (!car) return false;
  const inside = gunsIn(car, world.equipment);
  if (want !== 'return' && !inside.some((g) => g.id === want)) return false;
  if (want === 'return' && !o.longGun) return false;
  const guns = [...inside];
  if (o.longGun) {
    guns.push(o.longGun);
    world.events.push({ t: world.t, type: 'longGun', gun: o.longGun.id, how: 'returned', ...oiOf(world) });
    delete o.longGun;
    if (o.weapon === 4) o.weapon = 0;
  }
  if (want !== 'return') {
    const i = guns.findIndex((g) => g.id === want);
    o.longGun = guns.splice(i, 1)[0]!;
    o.weapon = 4;
    world.events.push({ t: world.t, type: 'longGun', gun: want, how: 'taken', ...oiOf(world) });
    longGunRadio(world);
  }
  // Kept in a fixed order so both co-op players see the same trunk.
  car.guns = LONG_GUNS.flatMap((id) => guns.filter((g) => g.id === id));
  car.trunkAt = world.t;
  return true;
}

/** Remembers that a two-handed job was refused, so the HUD can say why for a few seconds. */
export function refuseTwoHands(world: World): void {
  const o = world.officer;
  o.refused = { t: world.t, why: slingFirst(o) };
}
