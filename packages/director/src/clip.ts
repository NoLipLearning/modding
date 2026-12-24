import type { SimEvent } from '@ci/shared';
import type { Recording } from '@ci/sim';

/** A stretch of footage worth sharing: `start` to `end` seconds of call time, built around the `peak` event. */
export type Moment = { start: number; end: number; peak: number; score: number; label: string };

/** The shortest and longest clip the one-key share makes (TikTok and Shorts like 15-30 s). */
export const CLIP_MIN_S = 10;
export const CLIP_MAX_S = 30;
/** Seconds of lead-up before the peak, and of reaction after it: about 17 s around the moment. */
const LEAD_S = 7;
const TAIL_S = 10;

/** What each kind of event is worth. Action first, then the funny and the aftermath. */
function weight(e: SimEvent): number {
  switch (e.type) {
    case 'shot':
      return e.hit && e.hit.kind !== 'world' ? 8 : 5;
    case 'officerDown':
      return 9;
    case 'officerHit':
      // A partner shot by mistake is the clip everyone wants (plan V2).
      return e.ff !== undefined ? 9 : 7;
    case 'civilianHit':
      return e.dead ? 9 : 7;
    case 'down':
      return e.dead ? 9 : 7;
    case 'taser':
      return e.hit ? 6 : 4;
    case 'beanbag':
      return e.down ? 7 : e.hit ? 5 : 3;
    case 'spray':
      return e.hit ? 5 : 3;
    case 'takedown':
      return e.ok ? 6 : 3;
    case 'stab':
      return e.hit ? 7 : 3;
    case 'carHit':
      // A tyre, the roof gun, foam: funny, but there are a lot of them.
      if (/^(tyre|cannon|foam|blanket)$/.test(e.car)) return 3;
      return e.kind === 'hit' ? 9 : 5;
    case 'carCrash':
      return 6;
    case 'cuffed':
      return 5;
    case 'escaped':
      return 4;
    case 'flee':
      return 4;
    case 'caught':
      return 5;
    case 'revived':
      return 5;
    case 'twist':
      return e.id === 'gag' ? 5 : 4;
    case 'reveal':
      return 4;
    case 'reach':
      return 2.5;
    case 'brawlHit':
      return 2;
    case 'aggression':
      return 2;
    case 'secured':
      return 2;
    case 'aid':
      return 2;
    case 'emsArrived':
      return 1;
    case 'tell':
      return 1;
    default:
      return 0;
  }
}

const isTalk = (e: SimEvent) => e.type === 'speak' && e.who !== 'dispatch';
/** The event the clip is named after. */
function label(e: SimEvent): string {
  switch (e.type) {
    case 'shot':
      return e.by === 'officer' ? 'Shots fired' : 'Suspect fires';
    case 'officerDown':
      return 'Officer down';
    case 'officerHit':
      return e.ff !== undefined ? 'Friendly fire' : 'Officer hit';
    case 'down':
      return e.dead ? 'Suspect down' : 'Suspect down';
    case 'taser':
      return 'Taser';
    case 'beanbag':
      return 'Beanbag';
    case 'takedown':
      return 'Takedown';
    case 'cuffed':
      return 'Cuffed';
    case 'escaped':
    case 'flee':
      return 'Pursuit';
    case 'twist':
      return 'Plot twist';
    case 'caught':
      return 'Caught lying';
    case 'revived':
      return 'Narcan';
    default:
      return 'Highlight';
  }
}

/**
 * The single best 10-30 second moment of a call, found from the recorded events alone (so every peer
 * and every replay picks the same one). Each weighted event is tried as the peak; a window scores
 * what happens in it (action, a reaction line afterwards, a mix of different things) and the best
 * window wins, the earlier one on a tie. A call with nothing in it gets the stretch around its first
 * talk or, failing that, its middle.
 */
export function pickBestMoment(rec: Pick<Recording, 'events' | 'duration'>): Moment {
  return pickMoments(rec, 1)[0]!;
}

/** A runner-up card needs at least this share of the best one's score: no forced, empty cards. */
const RUNNER_UP = 0.25;
/** Two cards' peaks at least this far apart, so they show different things. */
const APART_S = 8;

/**
 * The best few moments for the review's "Best moments" cards (plan V2), best first, each a
 * different stretch of the call. A quiet call gets one card, never filler.
 */
export function pickMoments(rec: Pick<Recording, 'events' | 'duration'>, max = 3): Moment[] {
  const dur = Math.max(0, rec.duration);
  const ev = rec.events;
  const frame = (peak: number, score: number, lab: string): Moment => {
    let start = peak - LEAD_S;
    let end = peak + TAIL_S;
    if (start < 0) {
      end -= start;
      start = 0;
    }
    if (end > dur) {
      start = Math.max(0, start - (end - dur));
      end = dur;
    }
    // Stay inside 10..30 s whenever the call is long enough.
    if (end - start < CLIP_MIN_S && dur >= CLIP_MIN_S) {
      start = Math.max(0, Math.min(start, dur - CLIP_MIN_S));
      end = start + CLIP_MIN_S;
    }
    if (end - start > CLIP_MAX_S) end = start + CLIP_MAX_S;
    return { start, end, peak: Math.min(Math.max(peak, start), end), score, label: lab };
  };
  const all: Moment[] = [];
  for (const e of ev) {
    const w = weight(e);
    if (w <= 0 || e.t > dur) continue;
    let score = w * 1.4;
    const kinds = new Set<string>();
    let reaction = 0;
    for (const o of ev) {
      if (o === e || o.t < e.t - LEAD_S || o.t > e.t + TAIL_S) continue;
      const ow = weight(o);
      // Closer to the peak counts for more.
      const near = 1 - Math.min(1, Math.abs(o.t - e.t) / (LEAD_S + TAIL_S)) * 0.5;
      score += ow * 0.6 * near;
      if (ow > 0) kinds.add(o.type);
      // Someone reacting (a line or a command) in the seconds after the action.
      if (o.t > e.t && o.t <= e.t + 4 && (isTalk(o) || o.type === 'cmd')) reaction += 1;
    }
    score += Math.min(reaction, 3) * 1.2 + Math.min(kinds.size, 4) * 0.8;
    all.push(frame(e.t, score, label(e)));
  }
  // Best first; on a tie the earlier one (the sort is stable and events are in time order).
  all.sort((a, b) => b.score - a.score);
  const out: Moment[] = [];
  for (const m of all) {
    if (out.length >= max) break;
    if (out.length && m.score < out[0]!.score * RUNNER_UP) break;
    if (out.some((o) => Math.abs(o.peak - m.peak) < APART_S || overlap(o, m) > 0.5)) continue;
    out.push(m);
  }
  if (out.length) return out;
  const talk = ev.find(isTalk);
  return [frame(talk?.t ?? dur / 2, 0, 'Highlight')];
}

/** How much of the shorter of two moments the other covers (0..1). */
function overlap(a: Moment, b: Moment): number {
  const o = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  return o <= 0 ? 0 : o / Math.max(1e-9, Math.min(a.end - a.start, b.end - b.start));
}

/** The shift recap reel (plan V7): one best moment per call, cut to fit about 45 seconds. */
export const REEL_S = 45;
/** Seconds of the short "Call 2" card before each moment, and of the awards card at the end. */
export const REEL_CARD_S = 1.2;
export const REEL_AWARDS_S = 4;
/** No moment shorter than this, however many calls: below it a moment is just noise. */
const REEL_MIN_S = 4;

export type ReelPart = { index: number; start: number; end: number; label: string };

/**
 * Which stretch of each call goes in the reel: its best moment, trimmed around the peak so that
 * the cards and every moment together fit in `total` seconds. Calls with no recording are left out
 * by the caller; `index` is the position in `recs`. A shift of many calls keeps the best ones.
 */
export function planReel(
  recs: readonly Pick<Recording, 'events' | 'duration'>[],
  total = REEL_S,
): ReelPart[] {
  const best = recs
    .map((r, index) => ({ index, m: pickBestMoment(r), dur: r.duration }))
    .filter((x) => x.dur > 0.5);
  const room = (n: number) => (total - REEL_AWARDS_S) / n - REEL_CARD_S;
  // Too many calls for a watchable reel: keep the best moments, in shift order.
  let keep = best;
  while (keep.length > 1 && room(keep.length) < REEL_MIN_S)
    keep = [...keep].sort((a, b) => b.m.score - a.m.score).slice(0, keep.length - 1);
  keep = [...keep].sort((a, b) => a.index - b.index);
  const each = room(Math.max(1, keep.length));
  return keep.map(({ index, m, dur }) => {
    const len = Math.min(m.end - m.start, each);
    // Centre the cut a little before the peak: the lead-up matters, the long aftermath less.
    let start = Math.max(m.start, m.peak - len * 0.4);
    let end = start + len;
    if (end > Math.min(m.end, dur)) {
      end = Math.min(m.end, dur);
      start = Math.max(0, end - len);
    }
    return { index, start, end, label: m.label };
  });
}
