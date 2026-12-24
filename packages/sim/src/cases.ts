import type { CaseDef, CaseWhen, Ending, Incident } from '@ci/shared';
import { rankIndex } from './career';
import type { Grade, Review } from './review';

/**
 * The case board's rules, as pure functions: which story calls a rank has opened, which ending a
 * finished call earned, and how a case is stamped. Nothing here touches a world, and nothing carries
 * from one call into the next: a case is one call, and the stamp is only the player's own save.
 */

const GRADE_RANK: Record<Grade, number> = { S: 5, A: 4, B: 3, C: 2, D: 1, F: 0 };

/** True when a case is open at this much XP (or when the developer opened them all). */
export const caseUnlocked = (c: CaseDef, xp: number, all = false): boolean => all || rankIndex(xp) >= c.rank;

const sameAs = (value: string, wanted: string[]) => wanted.includes(value);

/** Does a finished call fit what an ending asks for? Every key given must hold. */
export function matchesWhen(w: CaseWhen, r: Review): boolean {
  if (w.cuffed !== undefined && r.cuffed !== w.cuffed) return false;
  if (w.dead !== undefined && r.dead !== w.dead) return false;
  if (w.fled !== undefined && r.fled !== w.fled) return false;
  if (w.officerDown !== undefined && r.officerDown !== w.officerDown) return false;
  if (w.injured !== undefined && r.injured !== w.injured) return false;
  // Rounds at people: a raccoon shot on the way in doesn't spoil a call that was talked down.
  const shots = r.shots - (r.pestShots ?? 0);
  if (w.shotsMax !== undefined && shots > w.shotsMax) return false;
  if (w.shotsMin !== undefined && shots < w.shotsMin) return false;
  if (w.outcome && !w.outcome.some((o) => r.outcome.startsWith(o))) return false;
  if (w.gradeAtLeast && GRADE_RANK[r.grade] < GRADE_RANK[w.gradeAtLeast]) return false;
  if (w.gradeAtMost && GRADE_RANK[r.grade] > GRADE_RANK[w.gradeAtMost]) return false;
  if (w.flag !== undefined && !r.flags?.includes(w.flag)) return false;
  for (const c of w.civilians ?? []) {
    const got = r.civilians.find((x) => x.id === c.id);
    if (!got || !sameAs(got.outcome, c.is)) return false;
  }
  for (const e of w.extras ?? []) {
    const got = r.extras?.find((x) => x.label === e.label);
    if (!got || !sameAs(got.outcome, e.is)) return false;
  }
  for (const o of w.objectives ?? []) {
    const got = r.objectives.find((x) => x.id === o.id);
    if (!got || got.status !== o.is) return false;
  }
  return true;
}

/** The ending a finished call earned: the first one in the case's list that fits (null for a call with no case). */
export function caseEnding(c: CaseDef | undefined, r: Review): CaseDef['endings'][number] | null {
  if (!c) return null;
  return c.endings.find((e) => matchesWhen(e.when, r)) ?? null;
}

/** The named ending any call earned: its case's, or the everyday call's own (null when it has none). */
export function callEnding(inc: Pick<Incident, 'case' | 'endings'>, r: Review): Ending | null {
  const list = inc.case?.endings ?? inc.endings;
  return list?.find((e) => matchesWhen(e.when, r)) ?? null;
}

/** "2 of 4 endings found" for any call with named endings. */
export const endingsFound = (list: readonly Ending[], stamp: CaseStamp | undefined): string =>
  `${stamp ? list.filter((e) => stamp.endings.includes(e.id)).length : 0} of ${list.length} endings found`;

/** What the player has kept for one case. */
export type CaseStamp = { grade: Grade; score: number; endings: string[]; plays: number };

/** Adds a finished run to a case's stamp: the best grade and score so far, and every ending found. Pure. */
export function stampCase(prev: CaseStamp | undefined, r: Review, endingId: string | null): CaseStamp {
  const better = !prev || r.score > prev.score;
  const endings = prev?.endings ?? [];
  return {
    grade: better ? r.grade : prev!.grade,
    score: better ? r.score : prev!.score,
    endings: endingId && !endings.includes(endingId) ? [...endings, endingId] : endings,
    plays: (prev?.plays ?? 0) + 1,
  };
}

/** "2 of 3 endings found" for the board. */
export const endingsText = (c: CaseDef, stamp: CaseStamp | undefined): string => {
  const found = stamp ? c.endings.filter((e) => stamp.endings.includes(e.id)).length : 0;
  return `${found} of ${c.endings.length} endings found`;
};

/** Every case, with its incident, in board order. */
export const casesOf = (incidents: readonly Incident[]): (Incident & { case: CaseDef })[] =>
  incidents
    .filter((i): i is Incident & { case: CaseDef } => !!i.case)
    .sort((a, b) => a.case.slot - b.case.slot);
