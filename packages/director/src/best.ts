import type { Vec3 } from '@ci/shared';
import type { Frame, Recording } from '@ci/sim';
import { pickMoments } from './clip';
import { HIPS, limpBodies, NECK } from './limpBodies';
import { viewScore } from './partnerCams';

/**
 * How a shift ends (Eric, Dec 25): your three best moments, the best one last, and the best fall of the
 * night in slow motion. Worked out from the recordings alone, so every peer finds the same three.
 */
export const BEST_N = 3;
/** Seconds of the short card before each moment, and of the awards card that ends the saved file. */
export const REEL_CARD_S = 1.2;
export const REEL_AWARDS_S = 4;
/** Seconds of footage before a moment's peak and after it. */
const LEAD_S = 4;
const TAIL_S = 4;
/** The fall's slow part: how slow, and from when to when around the moment they drop fastest. */
export const FALL_SPEED = 0.3;
const SLOW_LEAD_S = 0.5;
const SLOW_TAIL_S = 0.9;
/** How long after the first limp moment a fall is still going on (a tased man stands stiff first). */
const FALL_S = 4;
/** Two frames further apart than this: the recording was thinned out there, and slow motion would stutter. */
const GAP_S = 0.12;
/** A flop on the spot is worth about 1; under this nobody would call it a fall. */
const WORTH = 0.7;
/** Another moment needs this share of the best one's score, and a call already in the list counts for less. */
const SHARE = 0.25;
const SAME_CALL = 0.6;
const APART_S = 8;
/** After the button is pressed the picture is still there for this long (client/src/render/camOff.ts). */
const CAM_OFF_CUT_S = 0.12;

export type BestPart = {
  /** Which of the recordings. */
  index: number;
  start: number;
  end: number;
  label: string;
  /** Shown at `FALL_SPEED`. */
  slow?: [number, number];
  /** Whose bodycam shows it (the fall). */
  cam?: number;
};
export type Fall = { index: number; t: number; score: number; cam: number; id: string };
/** Whether nothing solid stands between two points of a recorded moment. */
export type Clear = (index: number, f: Frame, from: Vec3, to: Vec3) => boolean;

const at = (b: readonly number[], i: number): Vec3 => ({ x: b[i]!, y: b[i + 1]!, z: b[i + 2]! });

/** The best fall that somebody's bodycam really saw: how far they flew, how high and how far down they came. */
export function bestFall(
  recs: readonly Pick<Recording, 'frames' | 'duration'>[],
  clear: Clear = () => true,
): Fall | null {
  let best: Fall | null = null;
  for (const [index, rec] of recs.entries()) {
    let before = new Set<string>();
    for (const [i, f0] of rec.frames.entries()) {
      const now = new Set<string>();
      for (const [id, body] of limpBodies(f0)) {
        now.add(id);
        if (before.has(id) || i === 0 || f0.t - rec.frames[i - 1]!.t > GAP_S) continue;
        const from = at(body, HIPS);
        const neck = body[NECK + 1]!;
        let far = 0;
        let up = 0;
        let drop = 0;
        let last = f0;
        let t = f0.t;
        let fastest = 0;
        let high = neck;
        let end = from;
        for (let k = i + 1; k < rec.frames.length; k++) {
          const f = rec.frames[k]!;
          if (f.t > f0.t + FALL_S || f.t - last.t > GAP_S) break;
          const b = new Map(limpBodies(f)).get(id);
          if (!b) break;
          const y = b[NECK + 1]!;
          const speed = (high - y) / Math.max(1e-3, f.t - last.t);
          if (speed > fastest) [t, fastest] = [f.t, speed];
          high = y;
          last = f;
          end = at(b, HIPS);
          far = Math.max(far, Math.hypot(end.x - from.x, end.z - from.z));
          up = Math.max(up, end.y - from.y);
          drop = Math.max(drop, neck - y);
        }
        const size = drop * 0.8 + far * 0.6 + up * 1.5;
        if (drop < 0.4 || size < WORTH || size <= (best?.score ?? 0)) continue;
        // Somebody has to be looking: at them as they go, and still when they land.
        let cam = -1;
        let view = 0.25;
        [f0.officer, ...(f0.others ?? [])].forEach((o, oi) => {
          if (id === `officer:${oi}`) return;
          const later = oi ? last.others?.[oi - 1] : last.officer;
          if (!later) return;
          const v = Math.min(viewScore(o, from), viewScore(later, end));
          const eye = { ...o.pos, y: o.pos.y + 1.4 };
          if (v > view && clear(index, f0, eye, at(body, NECK))) [cam, view] = [oi, v];
        });
        if (cam >= 0 && size * (0.5 + view / 2) > (best?.score ?? 0))
          best = { index, t, score: size * (0.5 + view / 2), cam, id };
      }
      before = now;
    }
  }
  return best;
}

/** Until when a recording has a picture: a moment late in a call ended on black once the bodycam was switched off. */
function litUntil(rec: Pick<Recording, 'events' | 'duration'>): number {
  const off = rec.events.find((e) => e.type === 'camOff');
  return off ? Math.min(rec.duration, off.t + CAM_OFF_CUT_S) : rec.duration;
}

/** The moments to show, in the order to show them: up to three, the best one last. */
export function planBest(
  recs: readonly Pick<Recording, 'events' | 'duration' | 'frames'>[],
  clear?: Clear,
): BestPart[] {
  const fall = bestFall(recs, clear);
  const all = recs
    .flatMap((r, index) => pickMoments(r, BEST_N).map((m) => ({ index, ...m })))
    .filter((m) => m.score > 0);
  const top = Math.max(0, ...all.map((m) => m.score));
  const got: { index: number; peak: number; score: number; label: string; fall?: Fall }[] = [];
  if (fall) {
    // It takes the place of the moment it happened in, and is worth at least a runner-up.
    const near = all.filter((m) => m.index === fall.index && Math.abs(m.peak - fall.t) < APART_S);
    const score = Math.max(top * SHARE, ...near.map((m) => m.score));
    got.push({ index: fall.index, peak: fall.t, score, label: 'Best fall', fall });
  }
  while (got.length < BEST_N) {
    let next: (typeof all)[number] | undefined;
    let worth = top * SHARE;
    for (const m of all) {
      if (got.some((g) => g.index === m.index && Math.abs(g.peak - m.peak) < APART_S)) continue;
      const w = m.score * (got.some((g) => g.index === m.index) ? SAME_CALL : 1);
      if (w > worth || (w === worth && !next)) [next, worth] = [m, w];
    }
    if (!next) break;
    got.push({ index: next.index, peak: next.peak, score: next.score, label: next.label });
  }
  got.sort((a, b) => a.score - b.score);
  return got.map((g) => {
    const dur = litUntil(recs[g.index]!);
    const len = Math.min(dur, LEAD_S + TAIL_S);
    const start = Math.max(0, Math.min(g.peak - LEAD_S, dur - len));
    const part: BestPart = { index: g.index, start, end: start + len, label: g.label };
    if (!g.fall) return part;
    const slow: [number, number] = [
      Math.max(start, g.fall.t - SLOW_LEAD_S),
      Math.min(part.end, g.fall.t + SLOW_TAIL_S),
    ];
    return { ...part, slow, cam: g.fall.cam };
  });
}

/** How fast a moment plays at footage time `t`. */
export const bestSpeed = (p: Pick<BestPart, 'slow'>, t: number): number =>
  p.slow && t >= p.slow[0] && t < p.slow[1] ? FALL_SPEED : 1;

/** How long a moment takes to watch, slow part included (s). */
export const bestSeconds = (p: Pick<BestPart, 'start' | 'end' | 'slow'>): number =>
  p.end - p.start + (p.slow ? (p.slow[1] - p.slow[0]) * (1 / FALL_SPEED - 1) : 0);
