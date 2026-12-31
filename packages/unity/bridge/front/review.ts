/** What the menus in C# (Front/Ui) cannot work out themselves yet: what the paper says about a call, and how a shift went. */
import {
  CHASE_ENDINGS,
  computeReview,
  headlineFor,
  shiftAwards,
  tryNotes,
  type Review,
  type Shift,
} from '@ci/sim';

/** For `ReviewUi.Show`. */
export const reviewFacts = (r: Review) => ({ ...r, headline: headlineFor(r) });

/** For `ShiftReportUi.Show`: without the footage, which is long. */
export const shiftReportFacts = (s: Shift) => ({
  t: s.t,
  endReason: s.endReason,
  opts: {
    daily: s.opts.daily,
    pursuitRun: s.opts.pursuitRun,
    freeRoam: s.opts.freeRoam,
    mods: s.opts.mods,
  },
  calls: s.calls.map((c) => ({
    n: c.n,
    kind: c.kind,
    place: c.place,
    state: c.state,
    result: c.result,
    headline: c.recording ? headlineFor(computeReview(c.recording)) : undefined,
  })),
  chaseEnding: s.chaseEnding,
  chaseEndings: CHASE_ENDINGS.length,
  awards: shiftAwards(
    s.calls.flatMap((c) => (c.recording ? [c.recording] : [])),
    s.patrol.officers.map((o, i) => o.name ?? `Unit ${i + 1}`),
  ),
  notes: tryNotes(s.patrol),
});
