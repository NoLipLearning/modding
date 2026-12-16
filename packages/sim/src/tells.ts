import type { DangerKind } from '@ci/shared';
import { DT, type Driver, type World } from './types';

/**
 * Plan 16, step N3: danger tells. Before any dangerous act (a shot, a knife swing, a fist, a charge,
 * a grab for the officer's gun, a bolt) the person winds up where the officer can see it, and the
 * act only happens when the wind-up ends. A `tell` event marks the start, so the incident video and
 * the QA checks can see it.
 *
 * How long: from who he is, never from dice (the shared random stream must not move). Bold or
 * hostile: 0.5 s. Nervous: 1.0 s. Everyone else: 0.75 s.
 *
 * Interrupting it needs no special code: the caller asks again every tick it still wants to act. A
 * taser, a takedown, a shove or an order that changes his state or flinches him means it stops
 * asking, the wind-up goes stale and is dropped, and the next attempt winds up from the start.
 */

export const WINDUP = { bold: 0.5, normal: 0.75, nervous: 1.0 } as const;

/** A wind-up in progress. Plain data, so a co-op snapshot carries it. */
export type Windup = {
  kind: DangerKind;
  at: number;
  until: number;
  /** The last tick someone asked about it (a gap means it was interrupted). */
  seen: number;
};

/** Anger at or above this reads as bold even in a calm face. */
const BOLD_ANGER = 75;

/** Seconds of wind-up for this person, from his temper and personality. */
export function windupSeconds(d: Driver): number {
  if (d.temper?.kind === 'hostile' || d.mood.anger >= BOLD_ANGER) return WINDUP.bold;
  if (d.temper?.kind === 'nervous' || d.personality?.id === 'nervous') return WINDUP.nervous;
  return WINDUP.normal;
}

const suspectTag = (world: World) => (world.si ? { si: world.si } : {});

/** Records that the suspect `d` (the current one) has started a wind-up that lasts `dur` seconds. */
export function tellNow(world: World, kind: DangerKind, dur: number): void {
  world.events.push({ t: world.t, type: 'tell', who: 'driver', kind, dur, ...suspectTag(world) });
}

/**
 * Ask whether the suspect `d` (the current one) may act now. Call it every tick he wants to. The first
 * call starts the wind-up (and records the `tell`) and answers false; it answers true once, on the tick
 * the wind-up ends, and the act should happen on that tick.
 *
 * `cd` is how long his own cooldown still has to run. The wind-up does not start before the cooldown is
 * within `len` of ending (so a gun that was going to fire in 0.4 s is not held back to 1.0 s), and the
 * act never comes before the cooldown is over.
 */
export function windupReady(
  world: World,
  d: Driver,
  kind: DangerKind,
  len = windupSeconds(d),
  cd = 0,
): boolean {
  if (cd > len) return false;
  const w = d.windup;
  if (!w || w.kind !== kind || world.t - w.seen > DT * 1.5) {
    d.windup = { kind, at: world.t, until: world.t + len, seen: world.t };
    tellNow(world, kind, len);
    return false;
  }
  w.seen = world.t;
  if (world.t < w.until - 1e-6 || cd > 1e-6) return false;
  delete d.windup;
  return true;
}

/** Like `windupReady`, but only once per spell in a state (a charge): after it, it stays true. */
export function windupOnce(world: World, d: Driver, kind: DangerKind, len = windupSeconds(d)): boolean {
  if (d.windupDone === kind) return true;
  if (!windupReady(world, d, kind, len)) return false;
  d.windupDone = kind;
  return true;
}

/** True while this suspect is in a wind-up of this kind (for the pose). */
export const windingUp = (d: Driver, kind?: DangerKind): boolean =>
  !!d.windup && (!kind || d.windup.kind === kind);

/** Records a tell by a rioter or a bystander who is about to hit someone. */
export function civilianTell(world: World, id: string, kind: DangerKind, dur: number): void {
  world.events.push({ t: world.t, type: 'tell', who: 'civilian', civ: id, kind, dur });
}
