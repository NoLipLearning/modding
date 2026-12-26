import type { Shift } from './shift';

/**
 * A shift has a shape (Eric, Dec 25): easy, build up, rest, big one, then home. The first call is a
 * light one, the loud and dangerous calls are held back, dispatch goes quiet for a moment, and one of
 * them is the finale. After it nobody waits for a clock to run out: you drive back and sign off.
 */

/** The finales. They do not come earlier in the shift. */
export const BIG_CALLS: ReadonlySet<string> = new Set([
  'bank-heist',
  'cartel-shootout',
  'barricaded-man',
  'gas-station-armed',
  'robbery-in-progress',
  'bar-fight',
  'test-drive',
  'grill-incident',
]);

/** Light calls to open with: somebody to talk to, nobody armed. */
export const EASY_CALLS: ReadonlySet<string> = new Set([
  'traffic-stop',
  'welfare-check',
  'gamer-welfare',
  'slumped-driver',
  'noise-complaint',
  'flamingo-violation',
  'bake-sale',
  'birch-produce',
  'spin-cycle',
  'free-refill',
  'evidence-return',
  'pump-dispute',
  'motel-noise',
  'drunk-disorderly',
  'unit-13',
  'case-karaoke-night',
  'case-chiefs-parking-spot',
  'case-mailbox-bandit',
]);

/** With this much of the shift left (seconds) the next call is the big one. */
const BIG_LEFT = 390;
/** Shorter shifts than this (tests, quick starts) have no room for a shape. */
const SHAPED_FROM = 12 * 60;
/** The quiet before it (seconds). */
export const REST: [number, number] = [35, 45];
/** The drive back: at most this long, and signing off by hand counts after a moment. */
const HOME_S = 75;
const HOME_AT_LEAST = 5;
/** This close to the station (metres) is back. */
const HOME_M = 25;
/** After the last call, a breath before dispatch sends you home. */
const HOME_AFTER = 6;
export const HOME_LINE = "That's it, that's the last one. Bring the car back.";

const shaped = (s: Shift): boolean =>
  !s.opts.tutorial && !s.opts.pursuitRun && !s.opts.firstShift && !s.opts.freeRoam && s.length >= SHAPED_FROM;

/** The big one is out, under way or over (not one that went to another unit). */
const bigOut = (s: Shift): boolean => s.calls.some((c) => c.big && c.state !== 'handedOff');

/** Whether a call put out `ahead` seconds from now is the big one. */
export const bigNext = (s: Shift, ahead = 0): boolean =>
  shaped(s) && !bigOut(s) && s.t + ahead >= s.length - BIG_LEFT;

/** One place for each call, so the opener with the most places does not open half of all shifts. */
function onePerCall<T extends { inc: { id: string } }>(options: T[], seed: number): T[] {
  const by = new Map<string, T[]>();
  for (const o of options) by.set(o.inc.id, [...(by.get(o.inc.id) ?? []), o]);
  return [...by.values()].map((places) => places[seed % places.length]!);
}

/** Narrows the options for the next call to where the shift is. Leaves them alone when nothing fits. */
export function shapeOptions<T extends { inc: { id: string } }>(s: Shift, options: T[]): T[] {
  if (!shaped(s)) return options;
  const big = options.filter((o) => BIG_CALLS.has(o.inc.id));
  if (bigNext(s)) return big.length ? onePerCall(big, s.opts.seed) : options;
  const small = options.filter((o) => !BIG_CALLS.has(o.inc.id));
  const easy = small.filter((o) => EASY_CALLS.has(o.inc.id));
  if (!s.calls.length && easy.length) return onePerCall(easy, s.opts.seed);
  return small.length ? small : options;
}

/** Whether the shift holds its pursuit back for the finale (instead of the old one in three). */
export const isShaped = shaped;

/** The big one is still going (or its aftermath is): the clock does not cut it short. */
export const inFinale = bigOut;

/** Nothing more is coming: the big one is over, or there is no time for another call. */
export function headingHome(s: Shift, lastCallAt: number): boolean {
  if (s.opts.tutorial || s.opts.pursuitRun || s.opts.freeRoam) return false;
  if (s.home) return true;
  const last = s.calls.at(-1);
  if (last && last.state !== 'done' && last.state !== 'handedOff') return false;
  if (!bigOut(s) && s.t < lastCallAt) return false;
  return s.t >= (last?.endedAt ?? 0) + HOME_AFTER;
}

/** Where the car goes back to. */
export const stationAt = (s: Shift) => s.level.points.patrolCarStart ?? s.level.points.playerStart;

/** True once they are back, have signed off by radio, or have had long enough. */
export function isHome(s: Shift, signedOff: boolean): boolean {
  const gone = s.t - s.home!.at;
  if (gone >= HOME_S) return true;
  if (gone < HOME_AT_LEAST) return false;
  const p = stationAt(s);
  return (
    signedOff ||
    s.patrol.officers.some((o) => o.alive && !o.away && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) <= HOME_M)
  );
}
