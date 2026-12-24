import { heightAt, type Vec3 } from '@ci/shared';
import { BLEED_MAX } from './bleed';
import { dropGun } from './driver/actions';
import { raycast, type RayHit } from './raycast';
import { BODY_SCALE, HIT_PARTS } from './skeleton';
import type { Driver, Limb, World } from './types';

/**
 * Limbs (plan 08, step L8). A shotgun blast from very close that lands two or more pellets on a
 * forearm or a lower leg takes it off: the hand when the pattern is at the wrist end, else the
 * forearm at the elbow, or the leg at the knee. The rules own it (not the picture), so both co-op
 * players, a late joiner and the incident video all see the same limb gone and lying in the same
 * place. Nothing here rolls dice.
 */

/** Pellets that must land on the one part. */
export const LIMB_PELLETS = 2;
/** Hits past this share of the forearm's length are on the hand. */
const HAND_FROM = 0.62;
/** How far the limb is thrown. */
const THROW_M = 1.5;

type BodyHit = Extract<RayHit, { kind: 'driver' }>;

/** The hit areas a limb can be taken from: forearms (4, 6) and lower legs (8, 10). */
const SIDE: Record<number, 'L' | 'R'> = { 4: 'L', 6: 'R', 8: 'L', 10: 'R' };

/** The limb these pellet hits (all on one suspect) take off, if any. */
export function limbFrom(hits: readonly BodyHit[], maxDist: number): { limb: Limb; part: number } | null {
  for (const part of [8, 10, 4, 6]) {
    const on = hits.filter((h) => h.part === part && h.dist <= maxDist);
    if (on.length < LIMB_PELLETS) continue;
    const side = SIDE[part]!;
    if (part >= 8) return { limb: `leg${side}`, part };
    const len = Math.abs(HIT_PARTS[part]!.b.y) * BODY_SCALE;
    const along = on.reduce((s, h) => s + -h.local.y, 0) / on.length / len;
    return { limb: along >= HAND_FROM ? `hand${side}` : `arm${side}`, part };
  }
  return null;
}

/** Is this hit area gone (so a round passes through where it was)? */
export function partLost(d: Driver, part: number, hand = false): boolean {
  const side = SIDE[part];
  if (!side || !d.lost) return false;
  const want = part >= 8 ? `leg${side}` : `arm${side}`;
  return d.lost.some((l) => l.limb === want || (hand && l.limb === `hand${side}`));
}

export const hasLost = (d: Driver, limb: Limb): boolean => !!d.lost?.some((l) => l.limb === limb);

/**
 * Takes `limb` off `world.driver`. Returns false when it is already gone. The person drops what
 * they hold, bleeds hard and cannot stay on their feet (the caller's damage puts them down).
 */
export function takeLimb(world: World, limb: Limb, part: number, from: Vec3, dir: Vec3): boolean {
  const d = world.driver;
  const side = limb.endsWith('L') ? 'L' : 'R';
  if (hasLost(d, limb) || (limb === `hand${side}` && hasLost(d, `arm${side}`))) return false;
  d.lost ??= [];
  // A forearm takes its hand with it.
  if (limb === `arm${side}`) d.lost = d.lost.filter((l) => l.limb !== `hand${side}`);
  // Where it lands: thrown along the shot, stopped short of a wall.
  const flat = Math.hypot(dir.x, dir.z) || 1;
  const fx = dir.x / flat;
  const fz = dir.z / flat;
  const start = { x: from.x, y: heightAt(world.level, from.x, from.z) + 0.3, z: from.z };
  const wall = raycast(world, start, { x: fx, y: 0, z: fz }, THROW_M + 0.2, {
    driver: false,
    civilians: false,
  });
  const far = Math.max(0.2, (wall ? wall.dist : THROW_M + 0.2) - 0.2);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  d.lost.push({
    limb,
    at: { x: r3(from.x + fx * far), z: r3(from.z + fz * far) },
    ry: r3((world.t * 7.3 + from.x * 3.1) % (Math.PI * 2)),
  });
  dropGun(world);
  d.phoneOut = false;
  d.wounded = true;
  d.wounds[part] = (d.wounds[part] ?? 0) + 100;
  d.bleed = BLEED_MAX;
  if (limb.startsWith('leg')) d.legHits += 2;
  // Nobody stays standing through this.
  d.hp = Math.min(d.hp, 45);
  world.events.push({ t: world.t, type: 'limbOff', limb, pos: { ...from } });
  return true;
}
