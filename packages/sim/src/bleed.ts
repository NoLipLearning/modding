import type { Zone } from '@ci/shared';
import { allSuspects } from './suspects';
import type { Blow, Weapon } from './bodies';
import { onFoot } from './carHit';
import { K9_TAG } from './k9Hurt';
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
/** Everybody else leaves a shorter one. */
const OTHER_DRIPS = 120;

/** Metres between drops at this bleed rate. */
export const dripSpacing = (bleed: number): number => Math.max(DRIP_MIN, DRIP_EVERY / Math.max(0.4, bleed));

/** Records a wound on `d`. `part` is the hit area (see `HIT_PARTS`); a hit with none still bleeds. */
export function noteWound(d: Driver, zone: Zone, part: number | undefined, damage: number): void {
  if (part !== undefined && part >= 0 && part < d.wounds.length) d.wounds[part] = d.wounds[part]! + damage;
  d.bleed = Math.min(BLEED_MAX, d.bleed + BLEED_PER_WOUND[zone]);
}

/** Somebody who is not a suspect, losing blood: how fast, where the last drop fell, and how many so far. */
export type Bleeding = { rate: number; n: number; at?: { x: number; z: number } };

/**
 * Does somebody who is not a suspect get to their feet again after this? From everything but a round, always.
 * From a first pistol round in an arm or a leg too: they lie there a moment, then limp off, bleeding.
 */
export function getsUp(
  world: World,
  id: string,
  zone: Zone,
  weapon: Weapon,
  dead: boolean,
  blow?: Blow,
): boolean {
  if (dead) return false;
  if (weapon !== 'pistol') return true;
  if (world.horde || world.bleeds?.[id]) return false;
  return (zone === 'leg' || zone === 'arm') && (blow?.weapon ?? 'pistol') === 'pistol';
}

/** Records a round in somebody who is not a suspect: they bleed, limp on a hit leg, and a hit arm hangs. */
export function noteRound(world: World, id: string, zone: Zone, part?: number): void {
  const b = ((world.bleeds ??= {})[id] ??= { rate: 0, n: 0 });
  b.rate = Math.min(BLEED_MAX, b.rate + BLEED_PER_WOUND[zone]);
  if (zone === 'arm') {
    const arm = part !== undefined && part >= 5 ? 'R' : 'L';
    const was = world.arms?.[id];
    (world.arms ??= {})[id] = was && was !== arm ? 'LR' : arm;
  }
  if (zone !== 'leg') return;
  const leg = part !== undefined && part >= 9 ? 'R' : 'L';
  const c = world.civilians.find((x) => x.id === id);
  if (c) c.sore = leg;
  else (world.limps ??= {})[id] = { leg, until: world.t + 1e6 };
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
    drip(world, d.pos, d.bleed, d.drips, si ? { si } : {});
  });
  bleedOthers(world);
}

function drip(world: World, pos: { x: number; z: number }, bleed: number, n: number, tag: object): void {
  world.events.push({
    t: world.t,
    type: 'drip',
    pos: { x: pos.x + scatter(n, 1) * 0.3, y: 0, z: pos.z + scatter(n, 2) * 0.3 },
    size: 0.04 + 0.02 * Math.min(3, bleed) + (scatter(n, 3) + 0.5) * 0.03,
    n,
    ...tag,
  });
}

/** The same trail behind everybody else who is hurt and on their feet: officers and the dog included. */
function bleedOthers(world: World): void {
  const officers = world.officers.some((o) => (o.wound?.bleed ?? 0) > 0);
  const lame = world.k9?.lame ?? 0;
  if (!world.bleeds && !officers && !lame) return;
  const step = (id: string, pos: { x: number; z: number }, rate: number): void => {
    const b = ((world.bleeds ??= {})[id] ??= { rate, n: 0 });
    b.rate = rate;
    if (rate <= 0 || b.n >= OTHER_DRIPS) return;
    // The first one falls where they stand; after that, as far apart as they bleed slowly.
    const moved = b.at ? Math.hypot(pos.x - b.at.x, pos.z - b.at.z) : dripSpacing(rate);
    if (moved < dripSpacing(rate)) return;
    b.at = { x: pos.x, z: pos.z };
    // Not a jump from one place to another.
    if (moved > 3) return;
    b.n += 1;
    drip(world, pos, rate, b.n, {});
  };
  for (const p of onFoot(world))
    if (p.kind === 'officer') {
      const bleed = world.officers[p.i]!.wound?.bleed ?? 0;
      if (bleed > 0) step(p.id, p.pos, bleed);
    } else if (p.kind !== 'suspect' && world.bleeds?.[p.id]) step(p.id, p.pos, world.bleeds[p.id]!.rate);
  const k = world.k9;
  if (k && lame && !k.down) step(K9_TAG, k.dog.pos, 0.6 * lame);
}
