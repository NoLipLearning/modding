import { aboutPerson, type SimEvent } from '@ci/shared';
import type { Driver, World } from './types';

/** Events that are about the suspect themself; only these get the suspect's `si` tag. */
const ABOUT_SUSPECT = new Set<SimEvent['type']>([
  'exit',
  'shooter',
  'reach',
  'reveal',
  'beatSkipped',
  'tased',
  'getUp',
  'dropItem',
  'drop',
  'kneel',
  'fall',
  'down',
  'settled',
  'bledOut',
  'flee',
  'hide',
  'escaped',
  'takedown',
  'cuffed',
  'secured',
  'search',
  'aid',
  'stab',
]);
const aboutSuspect = (e: SimEvent): boolean =>
  ABOUT_SUSPECT.has(e.type) || (e.type === 'speak' && e.who === 'driver');

/**
 * Calls with more than one suspect. The suspect code (AI, orders, cuffing, shots) is written for
 * `world.driver`; `asSuspect` runs a piece of it for an extra suspect by swapping that extra into
 * `world.driver` for the duration, and tags the events about that suspect with their index (`si`).
 */

/** Every suspect on the call, main one first, even during an extra's turn. */
export function allSuspects(world: World): Driver[] {
  return [mainSuspect(world), ...extraSuspects(world)];
}

/** The call's main suspect, even during an extra's turn (when `world.driver` is that extra). */
export function mainSuspect(world: World): Driver {
  return world.si ? world.extras[world.si - 1]! : world.driver;
}

/** A shared line about the suspect whose turn it is, reworded when the call wrote her as a woman. */
export function aboutSuspectText(world: World, text: string): string {
  const { driver, extras } = world.incident.roles;
  return aboutPerson(text, (world.si ? extras?.[world.si - 1] : driver)?.look?.sex);
}

/** The extra suspects in content order, even during one of their turns. */
export function extraSuspects(world: World): Driver[] {
  if (!world.si) return world.extras;
  return world.extras.map((x, k) => (k === world.si - 1 ? world.driver : x));
}

/** The suspect with index `i` (0 = main, n = `extras[n - 1]`), outside any `asSuspect` turn. */
export function suspectAt(world: World, i: number): Driver | undefined {
  return i === 0 ? world.driver : world.extras[i - 1];
}

/** Runs `fn` as suspect `i`. Index 0, or a call with no extras, just runs it. */
export function asSuspect<T>(world: World, i: number, fn: () => T): T {
  if (i <= 0 || world.si !== 0) return fn();
  const k = i - 1;
  const main = world.driver;
  const extra = world.extras[k];
  if (!extra) return fn();
  const from = world.events.length;
  world.driver = extra;
  world.extras[k] = main;
  world.si = i;
  try {
    return fn();
  } finally {
    world.driver = main;
    world.extras[k] = extra;
    world.si = 0;
    for (let n = from; n < world.events.length; n++) {
      const e = world.events[n]!;
      // One that already names somebody (two men drawing at once) is about him.
      if (aboutSuspect(e) && !('si' in e && e.si !== undefined)) e.si = i;
    }
  }
}

/**
 * Still someone to deal with: not cuffed, down, escaped, helped or dead. Dead counts whatever his pose:
 * an untreated overdose dies sitting at the wheel, and used to hold the call (and the shift) open forever.
 */
export const unresolved = (d: Driver): boolean =>
  d.state !== 'cuffed' && d.state !== 'down' && !d.escaped && !d.aided && !d.bledOut;

/**
 * Which suspect an order from the current officer is for: the one most nearly in front of the
 * officer's view, counting distance a little, among those within shouting range. Falls back to the
 * main suspect.
 */
export function targetSuspect(world: World): number {
  if (!world.extras.length) return 0;
  const o = world.officer;
  // The officer looks along -z rotated by yaw (see the player controller).
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  let best = 0;
  let bestScore = Infinity;
  allSuspects(world).forEach((d, i) => {
    if (d.escaped || d.hide?.phase === 'down') return;
    const dx = d.pos.x - o.pos.x;
    const dz = d.pos.z - o.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 25) return;
    const cos = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
    const angle = Math.acos(Math.max(-1, Math.min(1, cos)));
    // Resolved suspects only get orders when they are right in front of you.
    const score = angle + dist * 0.02 + (unresolved(d) ? 0 : 0.6);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** The suspect nearest the current officer (for hands-on things: cuffing, searching, first aid). */
export function nearestSuspect(world: World): number {
  if (!world.extras.length) return 0;
  const o = world.officer;
  let best = 0;
  let bestD = Infinity;
  allSuspects(world).forEach((d, i) => {
    const dist = Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  });
  return best;
}
