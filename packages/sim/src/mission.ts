import type { Action, Condition, SimEvent } from '@ci/shared';
import type { World } from './types';
import { pointAt } from './points';

/** Ends the call after `delay` seconds and logs why. Only the first call counts. */
export function endMission(world: World, delay: number, reason = 'ended'): void {
  if (world.mission.ended) return;
  world.mission.ended = true;
  world.mission.endAt = world.t + delay;
  world.mission.endReason = reason;
  world.events.push({ t: world.t, type: 'end', reason });
}

export function radio(world: World, text: string): void {
  world.events.push({ t: world.t, type: 'radio', text });
}

/** Plays the incident's scheduled dispatch lines. */
export function updateDispatch(world: World): void {
  const next = world.incident.dispatch[world.mission.dispatchIdx];
  if (next && world.t >= next.at) {
    world.mission.dispatchIdx += 1;
    radio(world, next.text);
  }
}

function eventMatches(e: SimEvent, c: Extract<Condition, { event: string }>): boolean {
  if (e.type !== c.event) return false;
  if (!c.where) return true;
  const rec = e as unknown as Record<string, unknown>;
  return Object.entries(c.where).every(([k, v]) => rec[k] === v);
}

/** Evaluates a scenario condition against the current world. Pure: never changes the world. */
export function checkCondition(world: World, c: Condition): boolean {
  if ('event' in c) {
    let n = 0;
    const need = c.count ?? 1;
    for (const e of world.events) if (eventMatches(e, c) && ++n >= need) return true;
    return false;
  }
  if ('after' in c) return world.t >= c.after;
  if ('state' in c) return c.state.includes(world.driver.state);
  if ('near' in c) {
    const p = pointAt(world, c.near);
    if (!p) return false;
    // Any officer on the call counts (a solo call has just the one).
    return (world.officers.length ? world.officers : [world.officer]).some(
      (o) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) <= c.radius,
    );
  }
  if ('flag' in c) return world.mission.flags.includes(c.flag);
  if ('all' in c) return c.all.every((x) => checkCondition(world, x));
  if ('any' in c) return c.any.some((x) => checkCondition(world, x));
  return !checkCondition(world, c.not);
}

function runAction(world: World, a: Action): void {
  if ('radio' in a) radio(world, a.radio);
  else if ('say' in a) world.events.push({ t: world.t, type: 'speak', who: a.say.who, text: a.say.text });
  else if ('flag' in a) {
    if (!world.mission.flags.includes(a.flag)) world.mission.flags.push(a.flag);
    world.events.push({ t: world.t, type: 'flag', name: a.flag });
  } else endMission(world, a.end, a.reason);
}

function setObjective(world: World, i: number, status: 'done' | 'failed'): void {
  const ob = world.incident.objectives![i]!;
  world.mission.objectives[i] = status;
  world.events.push({ t: world.t, type: 'objective', id: ob.id, status, text: ob.text });
}

/**
 * Runs the scenario's data: fires triggers whose condition first holds, then settles objectives.
 * When the call ends, required objectives still open count as failed.
 */
export function updateMission(world: World): void {
  const m = world.mission;
  if (m.finalized) return;
  (world.incident.triggers ?? []).forEach((tr, i) => {
    if (m.triggersFired[i] || !checkCondition(world, tr.when)) return;
    m.triggersFired[i] = true;
    world.events.push({ t: world.t, type: 'trigger', id: tr.id });
    for (const a of tr.do) runAction(world, a);
  });
  const obs = world.incident.objectives ?? [];
  obs.forEach((ob, i) => {
    if (m.objectives[i] !== 'active') return;
    if (ob.failed && checkCondition(world, ob.failed)) setObjective(world, i, 'failed');
    else if (checkCondition(world, ob.done)) setObjective(world, i, 'done');
  });
  if (m.ended) {
    m.finalized = true;
    obs.forEach((ob, i) => {
      if (m.objectives[i] === 'active' && !ob.optional) setObjective(world, i, 'failed');
    });
  }
}
