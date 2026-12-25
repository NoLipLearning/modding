import { estimateLineSeconds } from '@ci/shared';

/**
 * How soon the next line of a scene comes when the script doesn't say (Eric, Dec 24: the talk "flows"
 * like a machine). Every reply used to start a third of a second after the last one; in a real police video
 * 6 in 100 do, and 44 in 100 start before the other person has finished. So quick answers come quickly,
 * awkward ones hang, and people who are worked up talk over each other. Worked out from the words alone
 * (no luck used up), so everyone in co-op hears the same pauses.
 */
export type PaceLine = { who: string; text: string; acting?: string | undefined };

/** Every ordinary call. The Real Calls keep the timing measured from their own video. */
export const isPaced = (call: { real?: unknown }): boolean => !call.real;

/** Nobody talks over a man who is thinking of killing himself. */
export const GENTLE = ['person-in-crisis'];

/** The most two lines may be heard at once: enough to sound like a row, short enough to follow. */
export const MOST_OVER = 0.55;
/** The longest anybody hangs before a line without the script asking for it. */
export const LONGEST_HANG = 1.5;

const AWKWARD =
  /caught|sheepish|embarrass|guilty|asham|confus|evasive|regret|remember|thinking|nervous|resigned/i;
/** Making it up as he goes: the slowest answers of all, so a slow one is a clue (Eric, Dec 25). */
const MAKING_IT_UP = /evasive|\blying\b/i;
const HEDGE = /^(uh|um|well|i mean|i guess|like,|so,|okay, so)\b/i;
const RADIO = new Set(['dispatch', 'unit14']);

/** 0 to 1, always the same for the same two lines. */
function luck(a: string, b: string): number {
  let h = 2166136261;
  for (const c of a + '|' + b) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  return ((Math.imul(h, 2246822507) >>> 0) % 1000) / 1000;
}

/** Seconds of quiet between two lines; below zero, the next one starts before this one has ended. */
export function paceGap(last: PaceLine, next: PaceLine, lastSecs: number): number {
  if (RADIO.has(last.who) || RADIO.has(next.who)) return 0.35;
  const r = luck(last.text, next.text);
  const words = next.text.split(/\s+/).length;
  const loud = (t: string) => /!["')]?$/.test(t);
  // Never over more than a third of either line, or a short one would be lost under the other.
  const over = (s: number) => -Math.min(s, MOST_OVER, lastSecs * 0.3, estimateLineSeconds(next.text) * 0.35);
  // His own next thought: he takes a breath first.
  if (last.who === next.who) return 0.4 + r * 0.6;
  if (/-["')]?$/.test(last.text)) return 0.02;
  const asked = /\?["')]?$/.test(last.text);
  if (loud(next.text) && next.who !== 'officer') {
    // A row between two people: they don't wait for each other. To the officer they wait a little more.
    if (last.who !== 'officer') return over(0.25 + r * 0.3);
    return asked ? 0.02 + r * 0.15 : over(0.12 + r * 0.2);
  }
  if (asked) {
    if (MAKING_IT_UP.test(next.acting?.split(',')[0] ?? '')) return LONGEST_HANG - r * 0.3;
    if (AWKWARD.test(next.acting?.split(',')[0] ?? '') || HEDGE.test(next.text))
      return Math.min(LONGEST_HANG, 0.75 + r * 0.7);
    if (words <= 2) return r < 0.3 ? over(0.1 + r * 0.3) : 0.03 + r * 0.2;
    return 0.08 + r * r * 0.8;
  }
  // The flat answer to somebody shouting lands after a beat.
  if (loud(last.text) && !loud(next.text)) return next.who === 'officer' ? 0.1 + r * 0.4 : 0.5 + r * 0.5;
  // Everybody else: mostly right on the end of the last line, now and then before it or well after.
  if (r < 0.22) return over(0.1 + r);
  return r > 0.88 ? 0.7 + r * 0.4 : (r - 0.22) * 0.75;
}
