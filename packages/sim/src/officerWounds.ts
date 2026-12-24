import { officerFalls } from './officerDown';
import { DT, type Officer, type PlayerInput, type World } from './types';

/**
 * The wounded officer (officer down and co-op plan, step O2). A hit lands somewhere: a leg makes
 * you limp, an arm makes your aim shake, the body bleeds hardest. Every wound bleeds slowly, and
 * holding the bandage key for a few seconds stops the bleeding (it does not heal). Left alone, a
 * bleed takes you down, where a partner can still get you up (see `officerDown.ts`).
 *
 * No dice: where a hit lands comes from a hash of the tick, so it never shifts the call's other rolls.
 */
export type OfficerZone = 'arm' | 'leg' | 'torso';
export type OfficerWound = {
  /** Hits taken in each place this call. */
  arm: number;
  leg: number;
  torso: number;
  /** Health lost per second while it bleeds (0 once bandaged). */
  bleed: number;
  /** Seconds the bandage key has been held so far (0 when not bandaging). */
  bandage: number;
};

/** Health per second each hit bleeds, by where it landed. */
export const BLEED: Record<OfficerZone, number> = { arm: 0.25, leg: 0.35, torso: 0.6 };
/** No faster than this, however many holes. */
export const BLEED_MAX = 1.2;
/** Seconds of holding the bandage key to stop the bleeding. */
export const BANDAGE_S = 5;
/** Walking speed with a leg hit (no sprinting either), and while bandaging. */
export const LIMP = 0.62;
export const BANDAGING_SPEED = 0.35;
/** How much wider the aim wanders with an arm hit. */
export const SHAKY_AIM = 1.8;

/** Where a hit lands: gunfire anywhere (the vest makes torso hits no likelier), a knife mostly the arms you raise. */
export function hitZone(world: World, oi: number, by: 'gun' | 'knife'): OfficerZone {
  let h = Math.imul(world.tick + 1, 0x9e3779b1) ^ Math.imul(oi + 7, 0x85ebca6b) ^ world.events.length;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  const u = (h % 1000) / 1000;
  if (by === 'knife') return u < 0.6 ? 'arm' : 'torso';
  return u < 0.34 ? 'arm' : u < 0.66 ? 'leg' : 'torso';
}

/** Marks a hit on the officer and starts (or worsens) the bleed. */
export function woundOfficer(o: Officer, zone: OfficerZone): void {
  const w = (o.wound ??= { arm: 0, leg: 0, torso: 0, bleed: 0, bandage: 0 });
  w[zone] += 1;
  w.bleed = Math.min(BLEED_MAX, w.bleed + BLEED[zone]);
  w.bandage = 0;
}

export const limping = (o: Officer): boolean => (o.wound?.leg ?? 0) > 0;
export const shaky = (o: Officer): boolean => (o.wound?.arm ?? 0) > 0;
export const bleeding = (o: Officer): boolean => (o.wound?.bleed ?? 0) > 0;
export const bandaging = (o: Officer): boolean => (o.wound?.bandage ?? 0) > 0;

/** Walking speed factor from wounds (1 when unhurt). */
export function woundSpeed(o: Officer): number {
  return bandaging(o) ? BANDAGING_SPEED : limping(o) ? LIMP : 1;
}

/** Can bandage now: up, on foot, bleeding, nothing two-handed going on. */
export function canBandage(o: Officer): boolean {
  return o.alive && !o.down && !o.seated && !o.away && bleeding(o) && o.cuffProg <= 0;
}

/** Each tick for the officer in `world.officer`: the bleed, and the bandage key. */
export function updateWounds(world: World, input: PlayerInput): void {
  const o = world.officer;
  const w = o.wound;
  if (!w) return;
  if (!o.alive || o.down || o.away) {
    // Knocked down halfway through: the bandage has to be started again.
    w.bandage = 0;
    return;
  }
  if (input.bandage && canBandage(o)) {
    w.bandage += DT;
    if (w.bandage >= BANDAGE_S - 1e-9) {
      w.bleed = 0;
      w.bandage = 0;
      const oi = world.officers.indexOf(o);
      world.events.push({ t: world.t, type: 'bandaged', ...(oi > 0 ? { oi } : {}) });
    }
  } else w.bandage = 0;
  if (w.bleed > 0) {
    o.hp -= w.bleed * DT;
    if (o.hp <= 0) officerFalls(world, o);
  }
}
