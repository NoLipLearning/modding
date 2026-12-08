import { dist2d } from '@ci/shared';
import { createRng } from '../rng';
import type { World } from '../types';
import { driverSay, setState } from './actions';
import { bump } from './mood';

/**
 * Plan 13 step 6: wildcards, a rare surprise on top of the twists. At most one per call, never on
 * the ride-along or a pinned/replayed run, and always telegraphed: a tell starts at least 3 s
 * before it can fire and stays visible, so a careful officer can read it and counter it.
 *
 * - fakeQuit: hands up or kneeling on order, but one hand stays low and his head keeps turning
 *   away. Fires when you walk up within 2 m with nothing drawn, or look away for 1.5 s.
 * - secondGun: after dropping the first weapon on order, a bulge shows at his ankle. Left unwatched
 *   (or unsearched) he goes for it; a search finds it and the review credits you.
 * - tough: shirtless type, shouting. Body hits do 1/2.5 the harm and he shrugs off the first taser
 *   cycle half the time. Head hits unchanged. Unarmed: the fight is about space and tools.
 */
export type WildcardId = 'fakeQuit' | 'secondGun' | 'tough';
export type Wildcard = {
  id: WildcardId;
  /** When the tell started (-1: not yet). */
  tellAt: number;
  /** When it fired (-1: not yet). */
  firedAt: number;
  /** Seconds the officer has been looking away from him. */
  away: number;
  /** secondGun: found in a search. */
  found?: boolean;
  /** tough: the free taser shrug has been decided. */
  shrugRolled?: boolean;
};

export const WILD = {
  chance: 0.3,
  tell: 3,
  near: 2,
  away: 1.5,
  /** Further than this counts as unwatched too (secondGun). */
  far: 9,
  toughArmor: 2.5,
  shrug: 0.5,
};

export const WILDCARD_TEXT: Record<WildcardId, string> = {
  fakeQuit: 'He looked like he gave up, but one hand never came all the way up.',
  secondGun: 'He had a second gun in an ankle holster.',
  tough: 'He shrugged off hits that would drop most people.',
};

/** Rolls this call's wildcard (own dice: other rolls are unchanged). */
export function rollWildcard(world: World): void {
  const o = world.opts;
  if (o.twists !== 'random' || o.rideAlong || o.horde) return;
  const rng = createRng((world.seed ^ 0x27d4eb2f) >>> 0);
  if (rng.next() >= WILD.chance) return;
  const intent = world.driver.intent;
  const pool: WildcardId[] =
    intent === 'fight'
      ? ['tough', 'fakeQuit', 'secondGun']
      : intent === 'flee'
        ? ['fakeQuit', 'secondGun']
        : [];
  if (!pool.length) return;
  setWildcard(world, pool[Math.floor(rng.next() * pool.length)]!);
}

/** Sets a wildcard up (tests and the dev menu pin one). */
export function setWildcard(world: World, id: WildcardId): void {
  world.wildcard = { id, tellAt: -1, firedAt: -1, away: 0 };
}

const tag = (w: World, phase: 'tell' | 'fire' | 'countered') => ({
  t: w.t,
  type: 'wildcard' as const,
  id: w.wildcard!.id,
  phase,
});

function startTell(world: World, line: string): void {
  const wc = world.wildcard!;
  wc.tellAt = world.t;
  world.events.push(tag(world, 'tell'));
  driverSay(world, line, true);
}

/** True once the tell has run long enough that the wildcard may fire. */
const ripe = (w: World) => w.wildcard!.tellAt >= 0 && w.t - w.wildcard!.tellAt >= WILD.tell;

/** Per tick, for the main suspect (after the twists). */
export function updateWildcard(world: World, dt: number): void {
  const wc = world.wildcard;
  if (!wc || wc.firedAt >= 0 || world.si) return;
  const d = world.driver;
  const o = world.officer;
  if (d.ragdolled || d.state === 'down') return;
  // Is the officer watching him? (inside about 50 degrees of where he looks)
  const ang = Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z));
  const off = Math.abs(Math.atan2(Math.sin(ang - o.yaw), Math.cos(ang - o.yaw)));
  const dist = dist2d(o.pos, d.pos);
  wc.away = off > 0.9 || dist > WILD.far ? wc.away + dt : 0;

  if (wc.id === 'fakeQuit') {
    const giving = d.state === 'hands_up' || d.state === 'kneeling';
    if (wc.tellAt < 0) {
      if (giving) startTell(world, world.rng.pick(['Okay, okay...', 'Fine. You got me.', 'Easy, easy...']));
      return;
    }
    if (!giving) return;
    // The tell, held the whole time: the left hand stays low at his waist, and he keeps glancing away.
    const p = d.pose.slice();
    p[6] = 0.1;
    p[7] = 0.25;
    p[8] = -0.6;
    p[5] = (p[5] ?? 0) + Math.sin(world.t * 1.7) * 0.7;
    d.pose = p;
    if (ripe(world) && ((dist < WILD.near && o.weapon === 0) || wc.away > WILD.away)) {
      fire(world);
      d.reachGun = true;
      d.beatDone = true;
      setState(world, 'reaching');
      world.events.push({ t: world.t, type: 'reach' });
      driverSay(world, 'Psych!', true);
    }
    return;
  }

  if (wc.id === 'secondGun') {
    if (wc.tellAt < 0) {
      // The tell starts once he has dropped his first weapon on order.
      if (world.events.some((e) => e.type === 'drop' && !e.si))
        startTell(world, world.rng.pick(["That's all I got!", "See? I'm unarmed!"]));
      return;
    }
    if (world.proc.searchedAt > wc.tellAt) {
      wc.found = true;
      wc.firedAt = world.t;
      world.events.push(tag(world, 'countered'));
      return;
    }
    const can = d.state === 'kneeling' || d.state === 'standing' || d.state === 'prone';
    if (can && ripe(world) && wc.away > WILD.away) {
      fire(world);
      d.reachGun = true;
      d.beatDone = true;
      setState(world, 'reaching');
      world.events.push({ t: world.t, type: 'reach' });
      driverSay(world, 'Backup piece, baby!', true);
    }
    return;
  }

  // tough: the tell is the first time he squares up out of the car.
  if (wc.tellAt < 0 && d.state === 'standing') {
    startTell(
      world,
      world.rng.pick(["I don't feel pain!", 'Hit me! I dare you!', 'I eat tasers for breakfast!']),
    );
    bump(world, 'anger', 20);
  }
}

function fire(world: World): void {
  world.wildcard!.firedAt = world.t;
  world.events.push(tag(world, 'fire'));
}

/** Body-hit damage after the tough guy's shrug (head hits pass through unchanged). */
export function wildDamage(world: World, zone: string, dmg: number): number {
  const wc = world.wildcard;
  if (!wc || wc.id !== 'tough' || world.si || zone === 'head') return dmg;
  return dmg / WILD.toughArmor;
}

/** True when the tough guy shrugs off this taser cycle (only ever the first, half the time). */
export function shrugsTaser(world: World): boolean {
  const wc = world.wildcard;
  if (!wc || wc.id !== 'tough' || world.si || wc.shrugRolled) return false;
  wc.shrugRolled = true;
  if (world.driver.tasedCount > 0 || world.rng.next() >= WILD.shrug) return false;
  if (wc.firedAt < 0) fire(world);
  driverSay(world, 'Is that all you got?!', true);
  return true;
}
