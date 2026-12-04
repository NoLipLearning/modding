import type { SimEvent } from '@ci/shared';
import type { Frame, Recording } from '@ci/sim';

/**
 * Partner cameras (video plan, step V5). On a co-op call the director's cut does not stay on one
 * officer: around each thing that happens it cuts to whoever had the best view of it, then comes
 * back. A solo call has no cuts, so its video is exactly what it was.
 */

/** A stretch of footage shown from officer `cam`'s bodycam. Outside every cut: the viewer's own. */
export type CamCut = { from: number; to: number; cam: number };

/** Moments worth cutting for, and whether the one doing it is better seen from outside. */
const MOMENTS: Partial<Record<SimEvent['type'], 'doer' | 'watcher'>> = {
  shot: 'doer',
  taser: 'doer',
  reveal: 'doer',
  reach: 'doer',
  flee: 'doer',
  takedown: 'watcher',
  cuffed: 'watcher',
  officerFell: 'watcher',
  officerUp: 'watcher',
};
const LEAD_S = 2;
const TAIL_S = 3;
/** A view has to beat the viewer's own by this much to be worth the cut. */
const MARGIN = 0.2;

type OfficerFrame = Frame['officer'];
const officersOf = (f: Frame): OfficerFrame[] => [f.officer, ...(f.others ?? [])];

function frameNear(frames: readonly Frame[], t: number): Frame | undefined {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (frames[m]!.t <= t) lo = m;
    else hi = m - 1;
  }
  return frames[lo];
}

/**
 * How good officer `o`'s bodycam view of the point is, 0 to 1: looking at it, from a few metres
 * away. Nothing for a camera lying on the ground or pointed the other way.
 */
export function viewScore(o: OfficerFrame, at: { x: number; z: number }): number {
  if (o.lying) return 0;
  const dx = at.x - o.pos.x;
  const dz = at.z - o.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.6) return 0.3;
  // The camera looks along (-sin yaw, -cos yaw).
  const facing = (dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw)) / d;
  if (facing < 0.55) return 0;
  // Best from 2 to 8 metres; too close fills the frame with a shirt, too far shows a dot.
  const range = d < 2 ? d / 2 : d <= 8 ? 1 : Math.max(0, 1 - (d - 8) / 14);
  return facing * range;
}

/** The best camera for one event, per officer scores included (tests read them). */
function bestFor(e: SimEvent, f: Frame): { cam: number; scores: number[] } | null {
  const kind = MOMENTS[e.type];
  if (!kind) return null;
  const all = officersOf(f);
  const doer = e.oi ?? 0;
  const fellOrUp = e.type === 'officerFell' || e.type === 'officerUp';
  // An officer going down or getting up is the subject; everything else is about the suspect.
  const subject = fellOrUp ? (all[doer]?.pos ?? f.driver.pos) : f.driver.pos;
  const scores = all.map((o, i) => {
    if (fellOrUp && i === doer) return 0;
    let s = viewScore(o, subject);
    if (s > 0 && 'by' in e && e.by === 'officer' && kind === 'doer' && i === doer) s += 0.25;
    if (s > 0 && kind === 'watcher' && i !== doer) s += 0.25;
    return s;
  });
  let cam = 0;
  scores.forEach((s, i) => {
    if (s > scores[cam]!) cam = i;
  });
  return scores[cam]! > 0 ? { cam, scores } : null;
}

/**
 * Every moment's best camera with the scores behind it, in time order. `partnerCuts` turns these
 * into stretches; the player compares each against the viewer's own camera.
 */
export function partnerCuts(rec: Pick<Recording, 'events' | 'frames' | 'officers' | 'duration'>): CamCut[] {
  if (!rec.officers || rec.officers.length < 2 || !rec.frames.length) return [];
  const out: (CamCut & { score: number })[] = [];
  for (const e of rec.events) {
    const f = frameNear(rec.frames, e.t);
    const best = f && bestFor(e, f);
    if (!best) continue;
    const cut = {
      from: Math.max(0, e.t - LEAD_S),
      to: Math.min(rec.duration, e.t + TAIL_S),
      cam: best.cam,
      score: best.scores[best.cam]!,
    };
    const last = out[out.length - 1];
    if (last && cut.from <= last.to) {
      // Two moments run into each other: one shot, from whichever camera saw its moment better.
      if (cut.cam !== last.cam && cut.score > last.score) {
        last.cam = cut.cam;
        last.score = cut.score;
      }
      last.to = Math.max(last.to, cut.to);
    } else out.push(cut);
  }
  return out.map(({ from, to, cam }) => ({ from, to, cam }));
}

/**
 * Whose bodycam the director's cut shows at `t` for the viewer whose own officer is `own`. A cut to
 * a partner only happens when their view beats the viewer's own by a clear margin at that moment.
 */
export function camAt(
  cuts: readonly CamCut[] | undefined,
  rec: Pick<Recording, 'frames'>,
  t: number,
  own: number,
): number {
  const cut = cuts?.find((c) => t >= c.from && t < c.to);
  if (!cut || cut.cam === own) return own;
  const f = frameNear(rec.frames, (cut.from + cut.to) / 2);
  if (!f) return own;
  const all = officersOf(f);
  const mine = all[own];
  const theirs = all[cut.cam];
  if (!mine || !theirs) return own;
  // The viewer's own camera on the ground always loses; otherwise the partner must see it clearly better.
  const at = f.driver.pos;
  return mine.lying || viewScore(theirs, at) + 0.25 > viewScore(mine, at) + MARGIN ? cut.cam : own;
}
