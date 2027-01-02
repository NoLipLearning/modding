import { fillText, type Action, type Condition, type SimEvent } from '@ci/shared';
import { mainSuspect, unresolved } from './suspects';
import { DT, type World } from './types';
import { pointAt } from './points';
import { hasMod } from './modifiers';
import { say } from './dialogue/floor';
import { sceneBegun } from './scene';
import { liftDoor, unlockDoor } from './doors';
import { placeOf, runAct } from './stage';

/** Seconds the officer takes to switch the bodycam off when a call is cleared or the suspect gets away. */
export const CAM_OFF_SECONDS = 2.4;
/** How far into that sequence the button is pressed (the picture cuts out just after). */
export const CAM_OFF_PRESS = 1.6;

/** Cleared and escaped calls end with the officer switching the bodycam off; a downed officer's camera keeps rolling. */
export function hasCamOff(reason: string): boolean {
  return reason === 'cleared' || reason === 'escaped' || reason === 'warned' || reason === 'ticketed';
}

/** Ends the call after `delay` seconds and logs why. Only the first call counts. */
export function endMission(world: World, delay: number, reason = 'ended'): void {
  if (world.mission.ended) return;
  // The horde arena ends only when the officer goes down.
  if (world.opts.horde && reason !== 'hordeOver') return;
  // Between calls there is no call to end: the camera went off and the picture stayed black until the next one.
  if (world.opts.patrol && hasCamOff(reason)) return;
  world.mission.ended = true;
  world.mission.endAt = world.t + (hasCamOff(reason) ? Math.max(delay, CAM_OFF_SECONDS) : delay);
  world.mission.endReason = reason;
  world.events.push({ t: world.t, type: 'end', reason });
}

/** Logs the moment the officer's thumb presses the bodycam button, once, on the tick it passes. */
export function updateCamOff(world: World): void {
  const m = world.mission;
  if (!m.ended || !hasCamOff(m.endReason)) return;
  const at = m.endAt - CAM_OFF_SECONDS + CAM_OFF_PRESS;
  if (world.t >= at && world.t - DT < at) world.events.push({ t: world.t, type: 'camOff' });
}

/** `{address}` in a script line becomes the street address of the call's site. */
export const fillLine = (world: World, text: string) =>
  fillText(
    text.replace('{address}', world.site?.address ?? 'your location'),
    mainSuspect(world).story?.vars ?? {},
  );

/**
 * The current officer says what he is doing out loud ("I'm putting you in handcuffs."). It is a
 * remark: said if there is room for it in the next few seconds, and let go if the scene has moved
 * on. `must` is for news the player needs (a gun found, a record back): that waits its turn.
 */
export const officerSay = (w: World, text: string, must = false) =>
  say(w, { type: 'speak', who: 'officer', text }, { how: must ? 'wait' : 'remark' });

export function radio(world: World, text: string, aside = false): void {
  say(world, { type: 'radio', text: fillLine(world, text) }, aside ? { aside } : {});
}

/** A scripted dispatch line that is news the officer needs, not colour: it is never let go. */
const NEWS = /Unit 14|E\.T\.A\.|caution|weapon|armed|gun|knife|violent/i;

/** On a shift call dispatch has already said where you are going: the briefing starts at once. */
const SHIFT_BRIEFING_AT = 0.5;

/** Plays the incident's scheduled dispatch lines. */
export function updateDispatch(world: World): void {
  const next = world.incident.dispatch[world.mission.dispatchIdx];
  const at =
    next && world.opts.inShift && world.mission.dispatchIdx === 0
      ? Math.min(next.at, SHIFT_BRIEFING_AT)
      : next?.at;
  if (next && world.t >= at!) {
    world.mission.dispatchIdx += 1;
    // Heard on the drive: it goes on the record (the incident video opens with it), not on the air.
    // Nor is it news to an officer who is already talking to the man, or already done with him.
    if (world.mission.dispatchIdx === 1 && (world.opts.briefed || sceneBegun(world) || world.mission.ended)) {
      world.events.push({ t: world.t, type: 'radio', text: fillLine(world, next.text), heard: true });
      return;
    }
    // Once you've called backup yourself, the script's own "Unit 14 is on the way" line is old news.
    if ((world.backup || hasMod(world.opts.mods, 'budget')) && /Unit 14/.test(next.text)) return;
    // The briefing is news. The later lines are mostly the caller's running jokes: they wait for a
    // quiet moment and are let go if there is none, or once he is cuffed, hurt or gone.
    const aside = world.mission.dispatchIdx > 1 && !NEWS.test(next.text);
    if (aside && !unresolved(mainSuspect(world))) return;
    if (world.mission.dispatchIdx === 1)
      say(world, { type: 'radio', text: fillLine(world, next.text) }, { briefing: true });
    else radio(world, next.text, aside);
  }
}

function eventMatches(e: SimEvent, c: Extract<Condition, { event: string }>): boolean {
  if (e.type !== c.event) return false;
  // Events about an extra suspect count only for conditions that name that suspect (`si`).
  if (e.si && c.where?.si === undefined) return false;
  if (!c.where) return true;
  const rec = e as unknown as Record<string, unknown>;
  return Object.entries(c.where).every(([k, v]) => rec[k] === v);
}

type Tally = { events: SimEvent[]; seen: number; n: number };
const TALKED: Condition = { event: 'speak', where: { who: 'officer', to: 'driver' } };

/** The call's own talk was had to the end and nobody was hurt, armed or running when it closed. */
function settledByTalk(world: World): boolean {
  const d = mainSuspect(world);
  return (
    !!world.scene?.done.some((x) => x.how === 'over') &&
    d.hp > 0 &&
    !d.escaped &&
    !d.gunOut &&
    !d.knifeOut &&
    !['armed', 'flee', 'struggling', 'down'].includes(d.state) &&
    !world.scene.rough
  );
}

/** Per world, per condition: how far through `world.events` we have counted, and the matches so far. */
const tallies = new WeakMap<World, Map<object, Tally>>();

function eventCount(world: World, c: Extract<Condition, { event: string }>): number {
  let byCond = tallies.get(world);
  if (!byCond) tallies.set(world, (byCond = new Map()));
  let t = byCond.get(c);
  // A new events list (a restored or reset world) or a shorter one: count again from the start.
  if (!t || t.events !== world.events || t.seen > world.events.length)
    byCond.set(c, (t = { events: world.events, seen: 0, n: 0 }));
  const ev = world.events;
  for (; t.seen < ev.length; t.seen++) if (eventMatches(ev[t.seen]!, c)) t.n++;
  return t.n;
}

/** Evaluates a scenario condition against the current world. Pure: never changes the world. */
export function checkCondition(world: World, c: Condition): boolean {
  if ('event' in c) {
    // Counted as events arrive, not from the start each tick: a long run (the horde, an hour-long
    // shift) piles up thousands of events, and rescanning them all for every trigger every tick made
    // the game slower minute by minute.
    const need = c.count ?? 1;
    return eventCount(world, c) >= need;
  }
  if ('after' in c) return world.t >= c.after;
  if ('state' in c) return c.state.includes(world.driver.state);
  if ('near' in c) {
    const p = pointAt(world, c.near) ?? placeOf(world, c.near);
    if (!p) return false;
    if (c.who) return Math.hypot(world.driver.pos.x - p.x, world.driver.pos.z - p.z) <= c.radius;
    // Any officer on the call counts (a solo call has just the one).
    // Any player on the call counts (a solo call has just the one); the AI backup doesn't.
    return (world.officers.length ? world.officers.filter((o) => !o.ai && !o.away) : [world.officer]).some(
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
  else if ('send' in a) {
    const c = world.civilians.find((x) => x.id === a.send);
    if (c) c.sent = true;
  } else if ('say' in a) say(world, { type: 'speak', who: a.say.who, text: a.say.text });
  else if ('flag' in a) {
    if (!world.mission.flags.includes(a.flag)) world.mission.flags.push(a.flag);
    world.events.push({ t: world.t, type: 'flag', name: a.flag });
  } else if ('unlock' in a) unlockDoor(world, a.unlock);
  else if ('lift' in a) liftDoor(world, a.lift);
  else if ('act' in a) runAct(world, a.act);
  else endMission(world, a.end, a.reason);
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
/** Puts a flag up, once, and says so. */
export function raiseFlag(world: World, flag: string): void {
  if (!world.mission.flags.includes(flag)) world.mission.flags.push(flag);
  world.events.push({ t: world.t, type: 'flag', name: flag });
}

export function updateMission(world: World): void {
  const m = world.mission;
  if (m.finalized) return;
  if (m.due?.some((x) => world.t >= x.at)) {
    for (const x of m.due) if (world.t >= x.at) raiseFlag(world, x.flag);
    m.due = m.due.filter((x) => world.t < x.at);
  }
  (world.incident.triggers ?? []).forEach((tr, i) => {
    if (m.triggersFired[i] || !checkCondition(world, tr.when)) return;
    m.triggersFired[i] = true;
    world.events.push({ t: world.t, type: 'trigger', id: tr.id });
    for (const a of tr.do) runAction(world, a);
  });
  const obs = world.incident.objectives ?? [];
  obs.forEach((ob, i) => {
    if (m.objectives[i] !== 'active') return;
    // Talking to him in a scene is making contact, however the call's own condition words it.
    if ((ob.id === 'contact' || ob.id === 'talk') && checkCondition(world, TALKED))
      return setObjective(world, i, 'done');
    if (ob.failed && checkCondition(world, ob.failed)) setObjective(world, i, 'failed');
    else if (checkCondition(world, ob.done)) setObjective(world, i, 'done');
  });
  if (m.ended) {
    m.finalized = true;
    // Settled by talking: whoever was not sent home or taken in did not need to be. That is no failure.
    if (settledByTalk(world)) return;
    // Somebody who had to be got away from him is away from him once he is in handcuffs and nobody was hit.
    const unneeded = (ob: (typeof obs)[number]): boolean =>
      'event' in ob.done &&
      ob.done.event === 'civilianLeft' &&
      !unresolved(mainSuspect(world)) &&
      !world.events.some((e) => e.type === 'civilianHit');
    obs.forEach((ob, i) => {
      if (m.objectives[i] === 'active' && !ob.optional)
        setObjective(world, i, unneeded(ob) ? 'done' : 'failed');
    });
  }
}
