import { matchVoiceAll, normalize, type VoiceAction } from '../voiceCommands';

/**
 * Mic mode: what a heard phrase means, and what to do when it is not clear (the "miss ladder").
 * Pure code with no browser parts, so it is easy to test.
 *
 * Exact phrases ("show me your hands") win at once. A near miss never wins on a guess alone for a
 * scary order (arrest, cuff, search, drop...): it goes to a menu so a mumble can't arrest someone.
 */

/** Orders that must be matched by their real words, never by a close guess. */
export const SCARY: ReadonlySet<VoiceAction> = new Set<VoiceAction>([
  'arrest',
  'cuff',
  'search',
  'drop',
  'ground',
  'knees',
  'shotsFired',
  'ask:chat:insult',
]);

/** Example phrases for the near-miss guesser (a few per order the traffic stop uses). */
const EXAMPLES: readonly [VoiceAction, string][] = [
  ['hands', 'show me your hands'],
  ['hands', 'hands up where i can see them'],
  ['wheel', 'hands on the wheel'],
  ['license', 'license and registration please'],
  ['license', 'let me see your license'],
  ['out', 'step out of the car'],
  ['out', 'get out of the vehicle'],
  ['engine', 'turn off the engine'],
  ['stop', 'stop right there'],
  ['stop', 'do not move'],
  ['calm', 'calm down sir'],
  ['calm', 'take it easy'],
  ['explain', 'i just want to talk'],
  ['sobriety', 'have you been drinking'],
  ['weapons', 'do you have any weapons'],
  ['whose', 'whose car is this'],
  ['warn', 'i will let you off with a warning'],
  ['ticket', 'i am writing you a ticket'],
  ['comeHere', 'come here'],
  ['turn', 'turn around'],
  ['ammo', 'i am low on ammo'],
  ['repair', 'my car needs fixing'],
];

/** Close enough that a word counts as said: equal, or one slip in a longer word. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  // One letter off, added or dropped.
  let i = 0;
  let j = 0;
  let slips = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++slips > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  return slips + (a.length - i) + (b.length - j) <= 1;
}

const STOP = new Set([
  'the',
  'a',
  'an',
  'you',
  'your',
  'i',
  'to',
  'of',
  'me',
  'please',
  'sir',
  'ma',
  'am',
  'it',
  'is',
  'and',
]);
const words = (s: string): string[] =>
  normalize(s)
    .split(' ')
    .filter((w) => w && !STOP.has(w));

/** 0..1: how many of an example's words were heard (Dice score, so extra chatter costs a little). */
export function phraseScore(heard: string, example: string): number {
  const h = words(heard);
  const e = words(example);
  if (!h.length || !e.length) return 0;
  const hit = e.filter((w) => h.some((x) => near(x, w))).length;
  return (2 * hit) / (h.length + e.length);
}

export type Guess = { action: VoiceAction; score: number };

/** The best guesses among the orders the game allows right now, best first (at most `n`). */
export function guesses(heard: string, allowed: (a: VoiceAction) => boolean, n = 3): Guess[] {
  const best = new Map<VoiceAction, number>();
  for (const [a, ex] of EXAMPLES) {
    if (!allowed(a)) continue;
    best.set(a, Math.max(best.get(a) ?? 0, phraseScore(heard, ex)));
  }
  return [...best]
    .map(([action, score]) => ({ action, score }))
    .filter((g) => g.score >= 0.34)
    .sort((x, y) => y.score - x.score)
    .slice(0, n);
}

export type Verdict =
  /** Understood: say it. `guess` marks a near miss that was safe to accept. */
  | { kind: 'match'; action: VoiceAction; guess: boolean }
  /** Not understood: the suspect says "...what?" */
  | { kind: 'what' }
  /** Still not understood: pick one of these (the first is highlighted and plays by itself soon). */
  | { kind: 'menu'; options: VoiceAction[] };

/**
 * Decides what a heard phrase does. `misses` is how many times in a row nothing was understood
 * (the ladder: "...what?", then the menu). `allowed` says which orders make sense now.
 */
export function interpret(text: string, allowed: (a: VoiceAction) => boolean, misses: number): Verdict {
  const exact = matchVoiceAll(text).find(allowed);
  if (exact) return { kind: 'match', action: exact, guess: false };
  const g = guesses(text, allowed);
  const top = g[0];
  const second = g[1];
  if (top && !SCARY.has(top.action) && top.score >= 0.75 && (!second || top.score - second.score >= 0.15))
    return { kind: 'match', action: top.action, guess: true };
  if (misses >= 1 && g.length) return { kind: 'menu', options: g.map((x) => x.action) };
  return { kind: 'what' };
}
