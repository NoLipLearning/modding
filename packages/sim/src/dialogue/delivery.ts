import { clamp } from '@ci/shared';
import type { Officer, World } from '../types';

/**
 * How lines are delivered (plans/10-dialogue-flow.md, step 8): a panicking person talks a little
 * faster and higher and a drunk one slower; the radio waits for a gap in the conversation; the
 * person looks at the officer who spoke; and two officers asking at once get "One at a time!".
 * Nothing here rolls dice.
 */

/** Panic above this starts to speed a person up, to at most `RATE_PANIC` at full panic. */
export const RATE_PANIC_FROM = 40;
export const RATE_PANIC = 1.08;
/** A drunk person's lines are this much slower. */
export const RATE_DRUNK = 0.92;

/** How fast the main suspect says a line right now (1 = as recorded). The sound side plays it at this rate. */
export function deliveryRate(world: World): number {
  const d = world.driver;
  if (d.temper.kind === 'drunk') return RATE_DRUNK;
  const over = clamp((d.mood.panic - RATE_PANIC_FROM) / (100 - RATE_PANIC_FROM), 0, 1);
  return Math.round((1 + over * (RATE_PANIC - 1)) * 100) / 100;
}

/** How much quicker (and so a touch higher) a shouted line is played, and a yelled one in capitals. */
export const RATE_SHOUT = 1.05;
export const RATE_YELL = 1.1;
/** How much slower a line with a stumble in it is played. */
export const RATE_HESITANT = 0.95;

/**
 * How the words themselves ask to be said, whoever says them: a shout is quicker and brighter, a
 * line with "uh" or a trailing-off in it drags. Worked out from the text alone, so every player
 * hears the same delivery and it costs no new recordings.
 */
export function inflection(text: string): number {
  const letters = text.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 6 && letters === letters.toUpperCase()) return RATE_YELL;
  if (/\b(uh+|um+|er+m?)\b|\.\.\.|…/i.test(text)) return RATE_HESITANT;
  const shouts = (text.match(/!/g) ?? []).length;
  if (shouts >= 2 || (shouts === 1 && text.length <= 40)) return RATE_SHOUT;
  return 1;
}

/** The longest a routine radio line waits for the people at the scene to stop talking. */
export const RADIO_WAIT_MAX = 6;

/**
 * Whether a routine radio line that has waited since `asked` should keep waiting: someone at the
 * scene is mid-line or mid-exchange. Urgent traffic ("shots fired") never asks.
 */
export function radioHeld(world: World, asked: number): boolean {
  const f = world.floor;
  const n = f.now.talk;
  const waited = world.t - asked;
  // Past the wait it still lets the person who is mid-sentence finish, for a few seconds more.
  if (waited >= RADIO_WAIT_MAX)
    return (
      waited < RADIO_WAIT_MAX + RADIO_WAIT_LINE && !!n && n.until > world.t && !n.who.startsWith('officer:')
    );
  // An officer's own radio call or shouted order is not a conversation: dispatch answers it.
  const talking = !!n && n.until > world.t && (!!n.conv || !n.who.startsWith('officer:'));
  return talking || world.t < f.convUntil;
}

/** After the wait, how much longer a radio line holds for the sentence being said at the scene. */
export const RADIO_WAIT_LINE = 4;
/** How long dispatch's colour (a joke, a word about the neighbourhood) waits for a quiet moment. */
export const RADIO_ASIDE_KEEP = 25;
/** The quiet a colour line needs after the last word at the scene. */
export const RADIO_ASIDE_QUIET = 1.5;
/** States where nobody wants a joke in their ear. */
const TENSE: readonly string[] = ['armed', 'reaching', 'flee', 'tased', 'struggling', 'rising'];

/**
 * Whether the scene has no room for dispatch's colour right now: someone is talking or just was,
 * an exchange is going on, or things are tense.
 */
export function sceneBusy(world: World): boolean {
  const f = world.floor;
  const n = f.now.talk;
  if (n && n.until > world.t) return true;
  if (world.t < f.convUntil || world.t < f.endedAt.talk + RADIO_ASIDE_QUIET) return true;
  if (f.waiting.some((w) => w.lane === 'talk')) return true;
  const d = world.driver;
  return TENSE.includes(d.state) || d.gunOut || d.knifeOut;
}

/** Two officers asking within this many seconds of each other confuse the person. */
export const ONE_AT_A_TIME_S = 1;

/**
 * Officer `i` is about to ask or say something to the person. If another officer did the same a
 * moment ago, the person gets confused out loud and answers this one: the answer the first officer
 * was about to get is dropped, and the next reply starts with "One at a time!".
 */
export function twoAtOnce(world: World, i: number): void {
  const f = world.floor;
  const last = f.lastAsk;
  if (last.by !== i && world.t - last.at < ONE_AT_A_TIME_S) {
    const before = f.waiting.length;
    f.waiting = f.waiting.filter((w) => !(w.lane === 'talk' && w.e.type === 'speak' && w.e.who === 'driver'));
    f.dropped += before - f.waiting.length;
    f.confused = true;
    // The usual one-line-at-a-time pause is between an officer's own lines, not between officers.
    world.mission.cmdReadyAt = world.t;
    world.events.push({ t: world.t, type: 'oneAtATime', by: i });
  }
  f.lastAsk = { by: i, at: world.t };
}

/** How many firm and plain lines it takes before the person notices the act. */
export const GOOD_COP_LINES = 2;

/**
 * Counts how each officer talks. One officer always firm and another always plain is good cop,
 * bad cop: the person remarks on it once, when there is quiet (see unasked.ts).
 */
export function noteTone(world: World, i: number, firm: boolean): void {
  const f = world.floor;
  const mine = (f.tone[i] ??= { firm: 0, plain: 0 });
  if (firm) mine.firm++;
  else mine.plain++;
  if (f.unasked.comments.includes('goodCop') || f.unasked.due) return;
  const all = Object.values(f.tone);
  const bad = all.some((t) => t.firm >= GOOD_COP_LINES && t.plain === 0);
  const good = all.some((t) => t.plain >= GOOD_COP_LINES && t.firm === 0);
  if (bad && good) f.unasked.due = 'goodCop';
}

/** For this long after an officer speaks to them, the person looks at that officer. */
export const LOOK_S = 5;

/** The officer the person is looking at: whoever spoke to them last, else the usual one. */
export function lookedAt(world: World): Officer {
  const r = world.floor.react;
  const speaker = world.officers[r.askedBy];
  return speaker && speaker.alive && world.t - r.askedAt < LOOK_S ? speaker : world.officer;
}
