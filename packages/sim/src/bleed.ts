import type { Zone } from '@ci/shared';
import { allSuspects } from './suspects';
import type { Driver, World } from './types';

/**
 * The wound record: how much damage each hit area has taken and how fast the person is bleeding.
 * A wounded person on the move leaves a trail of drops, which the rules place (not the picture), so
 * both co-op players and the replay see the same trail and a runner can be tracked by it.
 * No dice are rolled here.
 */

/** How much one wound adds to the bleed rate, by where it is. */
export const BLEED_PER_WOUND: Record<Zone, number> = { head: 1.2, torso: 1, leg: 0.6, arm: 0.4 };
export const BLEED_MAX = 4;
/** First aid leaves this much of the bleeding. */
export const AID_BLEED = 0.2;
/**
 * The aid clock: how long a wounded person lasts on the ground with nobody helping, at a bleed rate
 * of 1, and the shortest it can ever be. Forgiving on purpose: there is time to cuff and then help.
 */
export const BLEED_OUT_S = 110;
export const BLEED_OUT_MIN = 40;
/** Seconds on the ground before this bleed rate kills, with no aid. */
export const bleedOutSeconds = (bleed: number): number =>
  Math.max(BLEED_OUT_MIN, BLEED_OUT_S / Math.max(0.5, bleed));
/** Seconds left on a downed person's aid clock (0 when it is not running). */
export const aidSecondsLeft = (d: Driver): number =>
  d.bleed > 0 && d.state === 'down' && d.hp > 0 && !d.aided
    ? (1 - d.bleedClock) * bleedOutSeconds(d.bleed)
    : 0;
/** Metres between drops at a bleed rate of 1, and the closest they ever fall. */
export const DRIP_EVERY = 1.1;
export const DRIP_MIN = 0.35;
/** A trail stops being added to after this many drops (the picture keeps a limited number anyway). */
export const DRIP_LIMIT = 400;

/** Metres between drops at this bleed rate. */
export const dripSpacing = (bleed: number): number => Math.max(DRIP_MIN, DRIP_EVERY / Math.max(0.4, bleed));

/** Records a wound on `d`. `part` is the hit area (see `HIT_PARTS`); a hit with none still bleeds. */
export function noteWound(d: Driver, zone: Zone, part: number | undefined, damage: number): void {
  if (part !== undefined && part >= 0 && part < d.wounds.length) d.wounds[part] = d.wounds[part]! + damage;
  d.bleed = Math.min(BLEED_MAX, d.bleed + BLEED_PER_WOUND[zone]);
}

/** A cheap fixed scatter so the drops do not fall in a ruled line. */
const scatter = (n: number, salt: number): number =>
  (((Math.imul(n + 1, 2654435761) ^ Math.imul(salt, 40503)) >>> 8) % 1000) / 1000 - 0.5;

export function updateBleed(world: World): void {
  allSuspects(world).forEach((d, si) => {
    if (d.bleed <= 0 || d.escaped || d.drips >= DRIP_LIMIT) return;
    if (!d.dripAt) {
      d.dripAt = { x: d.pos.x, z: d.pos.z };
      return;
    }
    const moved = Math.hypot(d.pos.x - d.dripAt.x, d.pos.z - d.dripAt.z);
    if (moved < dripSpacing(d.bleed)) return;
    d.dripAt = { x: d.pos.x, z: d.pos.z };
    d.drips += 1;
    world.events.push({
      t: world.t,
      type: 'drip',
      pos: { x: d.pos.x + scatter(d.drips, 1) * 0.3, y: 0, z: d.pos.z + scatter(d.drips, 2) * 0.3 },
      size: 0.04 + 0.02 * Math.min(3, d.bleed) + (scatter(d.drips, 3) + 0.5) * 0.03,
      n: d.drips,
      ...(si ? { si } : {}),
    });
  });
}
