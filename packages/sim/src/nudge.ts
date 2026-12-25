import { requestBackup } from './backup';
import { radio } from './mission';
import { scenePlaying } from './scene';
import type { PlayerInput, World } from './types';

/**
 * Never stuck (plan W5). On a call, when nothing moves the call forward for a while, the game
 * helps, in three steps, all inside the sim so co-op players see the same thing:
 *  1. at 40 s dispatch names the next step in plain words (the objective's `nudge`, or its text);
 *  2. at 80 s the objective pulses and the marker points at the person (the client draws it);
 *  3. at 150 s dispatch offers a hand, and the answer key sends Unit 14.
 * Anything that counts as doing something starts the clock again.
 */
export const NUDGE_AT = [40, 80, 150] as const;

/** Events that count as moving the call along (things the officer does; not timers). */
const PROGRESS = new Set([
  'objective',
  'cmd',
  'ask',
  'cuffed',
  'search',
  'secured',
  'note',
  'fpvPhase',
  'fpvSwipe',
]);

const OPENERS = [
  (x: string) => `Unit 12, the Sergeant is watching your feed live. He says ${x}.`,
  (x: string) => `Unit 12, friendly reminder from dispatch: ${x}.`,
];

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The open objective the player most likely needs to do next (never the "go home safe" one). */
export function nextObjective(w: World): { id: string; text: string; nudge: string } | null {
  const obs = w.incident.objectives ?? [];
  const open = obs
    .map((ob, i) => ({ ob, i }))
    .filter(({ ob, i }) => w.mission.objectives[i] === 'active' && ob.id !== 'home');
  const pick = open.find(({ ob }) => !ob.optional) ?? open[0];
  if (!pick) return null;
  return { id: pick.ob.id, text: pick.ob.text, nudge: pick.ob.nudge ?? pick.ob.text };
}

export function updateNudge(w: World, inputs: readonly PlayerInput[]): void {
  if (w.opts.patrol || w.mission.ended || w.mission.tut || !w.officer.alive) return;
  const n = (w.mission.nudge ??= { since: 0, level: 0, seen: 0 });
  for (; n.seen < w.events.length; n.seen++)
    if (PROGRESS.has(w.events[n.seen]!.type)) {
      n.since = w.t;
      n.level = 0;
    }
  // People are in the middle of a scripted conversation: dispatch keeps out of it.
  // Left hanging with a choice open, the officer gets the same help as anywhere else.
  if (scenePlaying(w) && (w.incident.real || w.scene!.forkAt < 0)) {
    n.since = w.t;
    n.level = 0;
    return;
  }
  const quiet = w.t - n.since;
  if (n.level < 3 && quiet >= NUDGE_AT[n.level]!) {
    n.level += 1;
    const next = nextObjective(w);
    // Some are written as the whole thing dispatch says; the rest are what to do, and get a way in.
    if (n.level === 1 && next)
      radio(
        w,
        /^(twelve|unit 12)\b/i.test(next.nudge)
          ? next.nudge
          : OPENERS[Math.floor(w.t / 7) % OPENERS.length]!(lower(next.nudge.replace(/\.$/, ''))),
      );
    if (n.level === 3 && !w.backup) radio(w, 'Unit 12, need a hand? Answer and we will send Unit 14.');
    n.seen = w.events.length; // our own radio line is not progress
  }
  if (n.level === 3 && !w.backup && inputs.some((i) => i?.answer)) {
    requestBackup(w, 5);
    n.seen = w.events.length;
  }
}
