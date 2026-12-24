import { dist2d } from '@ci/shared';
import { officerSay } from './mission';
import { hashSeed } from './modifiers';
import { REMARK_KEEP } from './dialogue/floor';
import { NO_JOKE } from './dialogue/takes';
import type { BackupBrain } from './backup';
import type { Officer, World } from './types';

/**
 * What the officer from Unit 14 says besides orders: he is a man with a bad knee, a lunch going cold and
 * a divorce, and none of it waits for the call to be over (Eric, Dec 24: funny cops). Our own lines.
 * All of them are remarks: if anybody is talking, they are dropped. Nothing here on calls played straight.
 */
export type CopCue = 'chase' | 'taser' | 'shots' | 'takedown' | 'cuffed' | 'down' | 'idle';

export const COP_LINES: Record<CopCue, readonly string[]> = {
  chase: [
    'Come on, man! I just ate!',
    "I've got a knee! Stop! I've got a knee!",
    'Why do they always run? Why is it always when I have the good shoes on?',
    "You're under arrest! Are you listening? Slow down!",
    'I am right behind you! I am sort of behind you!',
    'You go left! No, my left!',
    'I swear to God, if I throw up again!',
  ],
  taser: [
    'Oh! Right in the wallet!',
    'Okay! Okay, he felt that one.',
    'Stay down, sir. Trust me. They did me at the academy.',
    'Do not make it go twice. I had it go twice.',
    'Jeez. Is mine that loud?',
  ],
  shots: [
    'Shots fired! Who fired? Did I fire?',
    'Oh, God. Okay. Okay. Which one of us was that?',
    "That's two weeks off! Get behind something!",
    'I had a dentist appointment! I almost went!',
  ],
  takedown: [
    'I got him! I got him! Ow! I got him!',
    "I'm on him! That's my elbow! That's my own elbow!",
    'Got him! Did your camera get that?',
  ],
  cuffed: [
    "There you go. That wasn't so bad. Was that bad?",
    'Cuffs are on. Whose are those? Are those mine? I want them back.',
    'Okay. So I drove here, so you do the report.',
    'You have the right to remain silent. Nobody ever does it.',
    'Watch your head when you get in. I have to say that. Last guy sued.',
  ],
  down: [
    'Okay. Nobody write anything down yet.',
    'Is he... Okay. Is your camera on? Is mine?',
    'Call the union. Then call the ambulance. No, ambulance. Ambulance first.',
  ],
  idle: [
    "You need me to do anything? I'm okay just standing here.",
    "Is this gonna be long? I've got a sandwich in the car.",
    "My wife's lawyer called. During lunch. Who calls during lunch?",
    'Do you have gum? No, after. After.',
    "I'm not supposed to stand on this leg. Take your time, though.",
    'I thought you said this was the other guy.',
    'There has got to be a bathroom around here.',
  ],
};

const CUE_OF = new Map(
  Object.entries(COP_LINES).flatMap(([c, ls]) => ls.map((l) => [l, c as CopCue] as const)),
);

export type CopBarks = {
  /** How many of `world.events` he has seen, when he last remarked on something, and how often so far. */
  at: number;
  last: number;
  n: number;
  /** When he may try again: a remark that found no gap is dropped. */
  next: number;
  /** Cues he has already answered on this call. */
  done: CopCue[];
  /** When the suspect began running, or when he began standing about. */
  since?: { what: 'chase' | 'idle'; t: number };
};

/** Seconds between two remarks, and the most he makes on one call. */
export const BARK_GAP = 10;
export const BARK_MAX = 5;
/** He has to have been running this long to complain about it, or standing about this long to get bored. */
const RUN_S = 1.5;
const BORED_S = 25;

/** One tick, while acting as him. */
export function copBarks(world: World, o: Officer, brain: BackupBrain): void {
  if (world.incident.real || NO_JOKE.includes(world.incident.id) || brain.onSceneAt < 0) return;
  const b = (brain.barks ??= { at: world.events.length, last: brain.onSceneAt, n: 0, next: 0, done: [] });
  const d = world.driver;
  const me = world.officers.indexOf(o);
  let cue: CopCue | undefined;
  for (; b.at < world.events.length; b.at++) {
    const e = world.events[b.at]!;
    // It is only said once it is heard: a remark waiting for a gap can be dropped.
    const mine = e.type === 'speak' && e.oi === me ? CUE_OF.get(e.text) : undefined;
    if (mine) {
      b.done.push(mine);
      b.last = world.t;
      b.n++;
    }
    if (e.type === 'shot') cue = 'shots';
    else if (e.type === 'taser' && e.hit && cue !== 'shots') cue = 'taser';
    else if (e.type === 'takedown' && e.ok && e.oi === me) cue = 'takedown';
    else if (e.type === 'cuffed') cue = 'cuffed';
  }
  const what = d.state === 'flee' ? 'chase' : 'idle';
  if (b.since?.what !== what) b.since = { what, t: world.t };
  const waited = world.t - b.since.t;
  const near = dist2d(o.pos, d.pos) < 20;
  const armed = d.gunOut || d.knifeOut;
  if (!cue && d.hp <= 0) cue = 'down';
  if (!cue && what === 'chase' && waited > RUN_S && !armed) cue = 'chase';
  if (!cue && what === 'idle' && waited > BORED_S && !armed) cue = 'idle';
  if (!cue || !near || b.done.includes(cue) || b.n >= BARK_MAX) return;
  // Somebody hurt or a gun going off comes quickly; the rest waits its turn.
  if (world.t - b.last < (cue === 'shots' || cue === 'down' ? 3 : BARK_GAP)) return;
  if (world.t < b.next) return;
  b.next = world.t + REMARK_KEEP + 0.5;
  const lines = COP_LINES[cue];
  officerSay(world, lines[hashSeed(`cop:${world.seed}:${cue}`) % lines.length]!);
}
