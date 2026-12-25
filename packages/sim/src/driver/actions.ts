import { apply } from '../skeleton';
import { stopCarMoving } from '../stopCar';
import { temperTag } from './temper';
import { driverSkeleton } from '../raycast';
import { eyeOf } from '../player';
import { heightAt, type Vec3 } from '@ci/shared';
import { findPath } from '../nav';
import { walkStep } from '../walk';
import { modStamina } from '../modifiers';
import type { DriverState, World } from '../types';
import { chance, replyBeat } from '../dialogue/beats';
import { LOST_PLACE_ODDS } from '../dialogue/interrupt';
import { COMMON } from '../dialogue/story';
import { say } from '../dialogue/floor';
import { endDoing, tied } from '../stage';

/** "Walk back" brings him this close to the officer (metres), then he stops. */
export const WALKBACK_STOP = 2.4;
/** How wide he is, walking around walls. */
const BODY_RADIUS = 0.3;

/** Getting out, he has left the seat after this long (s); hit before that, he slumps this long and falls out. */
export const OUT_OF_SEAT_S = 0.6;
const SLUMP_S = 0.45;

/** On his feet with his back to the officer and his hands behind him: he can be cuffed as he stands. */
export function turnForCuffs(d: World['driver']): void {
  d.handsBehind = true;
  d.facingAway = true;
  d.walkBack = false;
}

export function setState(world: World, s: DriverState): void {
  const d = world.driver;
  if (tied(d) && (s === 'flee' || s === 'kneeling' || s === 'prone')) s = 'hands_up';
  if (d.state === s) return;
  if (d.state === 'cuffed' && s === 'down') d.inCuffs = true;
  else if (s !== 'down') delete d.inCuffs;
  // Knocked flat while still reeling from a shot: that is the fall it was going to end in. (Left on, it
  // dropped him a second time, out of nowhere, once he had fought his way back up.)
  if (s === 'down' || s === 'prone' || s === 'tased') delete d.fight?.hurt;
  // Hit at the wheel he slumps for a moment first; halfway out of the door he drops right there.
  delete d.fallOut;
  if (s === 'down' || s === 'prone' || s === 'tased')
    if (d.state === 'in_car' || (d.state === 'exiting' && d.t < OUT_OF_SEAT_S)) d.fallOut = world.t + SLUMP_S;
    else if (d.state === 'exiting') d.fallOut = world.t;
  if (d.state === 'hands_up' && !['cuffed', 'kneeling', 'prone'].includes(s)) d.handsBehind = false;
  if (s !== 'standing') endDoing(world, d, s !== 'flee');
  d.state = s;
  d.t = 0;
  delete d.grab;
  // A wind-up belongs to the state he was in.
  delete d.windup;
  delete d.windupDone;
}

/**
 * The suspect says something. `force` is an answer or anything else that must be heard: it takes
 * its turn, after the pause this person takes before speaking (longer for a lie, plus `pause`).
 * Without it the line is a passing remark.
 */
export function driverSay(
  world: World,
  text: string,
  force = false,
  reply: { lying?: boolean; pause?: number } = {},
): void {
  const d = world.driver;
  if (!force && world.t < d.speakAt) return;
  if (force && world.floor.lostPlace) {
    // Flustered by being cut off: they have to find their place first.
    world.floor.lostPlace = false;
    const lost = COMMON.lostPlace[Math.floor(chance(world, 16) * COMMON.lostPlace.length)];
    if (lost && chance(world, 12) < LOST_PLACE_ODDS) text = `${lost} ${text}`;
  }
  if (force && world.floor.confused) {
    // Two officers asked at once: they say so, then answer the second.
    world.floor.confused = false;
    const lines = COMMON.oneAtATime[d.temper.kind];
    text = `${lines[Math.floor(chance(world, 51) * lines.length)]!} ${text}`;
  }
  // Don't queue talk faster than it can be heard: spoken length plus a pause.
  const words = text.split(/\s+/).filter(Boolean).length;
  d.speakAt = world.t + words / 2.6 + world.rng.range(6, 10);
  const tag = temperTag(world, d);
  const line = { type: 'speak' as const, who: 'driver' as const, text, ...(tag ? { tag } : {}) };
  if (!force) say(world, line, { how: 'remark' });
  else say(world, line, { beat: replyBeat(world, reply.lying) + (reply.pause ?? 0) });
}

/** What he says as the cuffs go on, by mood. */
export function cuffWords(world: World): void {
  const lines = COMMON.cuffing[world.driver.temper.kind];
  driverSay(world, lines[Math.floor(chance(world, 63) * lines.length)]!, true);
}

export function startExit(world: World): void {
  // Nobody steps out of a moving car. Standing (somebody is in front of it), he can still be got out.
  if (world.driver.state !== 'in_car' || stopCarMoving(world)) return;
  setState(world, 'exiting');
  world.events.push({ t: world.t, type: 'exit' });
}

/** The officer takes them by the arm and has them out of the seat and on the ground. */
export function pullOut(world: World): boolean {
  if (world.driver.state !== 'in_car') return false;
  world.driver.pulled = true;
  startExit(world);
  return true;
}

/** Drops whatever weapon is in hand (gun or knife) where the officer can pick it up. */
export function dropGun(world: World): void {
  const d = world.driver;
  if (!d.gunOut && !d.knifeOut) return;
  const item = d.gunOut ? 'gun' : 'knife';
  const big = d.gunOut && d.big ? { big: d.big } : {};
  d.gunOut = false;
  d.knifeOut = false;
  delete d.big;
  delete d.burst;
  const hand = driverSkeleton(world).handR.p;
  const pos = { x: hand.x + world.rng.range(-0.3, 0.3), y: 0.02, z: hand.z + world.rng.range(-0.3, 0.3) };
  pos.y += heightAt(world.level, pos.x, pos.z);
  const ry = world.rng.range(0, 6);
  world.groundGun = { visible: true, pos, ry, item, ...big };
  world.events.push({ t: world.t, type: 'drop', pos, ry, item, ...big });
}

export function dropPhone(world: World): void {
  if (!world.driver.phoneOut) return;
  world.driver.phoneOut = false;
  world.events.push({ t: world.t, type: 'dropItem' });
}

/** True when the officer's raised weapon points at the driver's chest (within ~12.6°, under 25 m). */
export function aimedAtDriver(world: World): boolean {
  const o = world.officer;
  // Nobody is aiming at somebody they have not found yet.
  if (o.weapon === 0 || o.aimBlend < 0.6 || world.driver.hide?.phase === 'down') return false;
  const s = driverSkeleton(world);
  const c = apply(s.spine.R, { x: 0, y: 0.3, z: 0 });
  const chest = { x: s.spine.p.x + c.x, y: s.spine.p.y + c.y, z: s.spine.p.z + c.z };
  const eye = eyeOf(o);
  const to = { x: chest.x - eye.x, y: chest.y - eye.y, z: chest.z - eye.z };
  const d = Math.hypot(to.x, to.y, to.z);
  const cp = Math.cos(o.pitch);
  const f = { x: -Math.sin(o.yaw) * cp, y: Math.sin(o.pitch), z: -Math.cos(o.yaw) * cp };
  const cos = (f.x * to.x + f.y * to.y + f.z * to.z) / (d || 1);
  return d < 25 && Math.acos(Math.max(-1, Math.min(1, cos))) < 0.22;
}

/** Walks or runs toward a point around walls (re-planning twice a second). Returns the heading. */
export function chase(world: World, to: Vec3, speed: number): number {
  const d = world.driver;
  if (world.t >= d.pathAt || !d.path.length) {
    d.path = findPath(world.level, d.pos, to) ?? [{ ...to }];
    d.pathAt = world.t + 0.5;
  }
  d.pos = { ...d.pos };
  return walkStep(
    world,
    d.pos,
    d.path,
    speed * modStamina(world.t, world.opts.mods),
    BODY_RADIUS,
    d.state === 'flee',
  ).yaw;
}
