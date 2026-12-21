import type { Grade, Review } from './review';

/**
 * Career progression: XP from finished calls, the ranks it buys, and the personnel file (what
 * the department writes down about you). Pure maths over a Review; nothing here touches a world.
 */

export type Rank = { title: string; xp: number; blurb: string };

/** The department's ladder. `xp` is what it takes to reach the rank. */
export const RANKS: readonly Rank[] = [
  { title: 'Probationary Liability', xp: 0, blurb: 'Issued a badge, a radio and a stern look.' },
  { title: 'Junior Paperwork Associate', xp: 80, blurb: 'Has located the form. Has not filled it in.' },
  { title: 'Patrol Officer (Pending)', xp: 200, blurb: 'Approved, pending approval.' },
  { title: 'Senior Officer of Record', xp: 380, blurb: 'Appears in a lot of records.' },
  { title: 'Sergeant Major Inconvenience', xp: 620, blurb: 'Can order a recruit to fetch the coffee.' },
  { title: 'Lieutenant Colonel Coffee', xp: 950, blurb: 'Runs on it. So does the precinct.' },
  { title: 'Captain Hindsight', xp: 1400, blurb: 'Would have done it differently. Was not there.' },
  { title: 'Deputy Chief of Optics', xp: 2000, blurb: 'It is not what happened. It is how it looks.' },
  { title: 'Assistant Chief of Plausible Deniability', xp: 2800, blurb: 'Knew nothing. Saw nothing.' },
  { title: 'Chief of Not My Problem', xp: 3800, blurb: 'The buck stops somewhere else.' },
  { title: 'Commissioner of Press Conferences', xp: 5000, blurb: 'Has a podium. Will not take questions.' },
  {
    title: 'Paid Leave Emeritus',
    xp: 6500,
    blurb: 'Retired with full pay. Still files a report out of habit.',
  },
];

/** Index into RANKS for a total of XP. */
export function rankIndex(xp: number): number {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i]!.xp) r = i;
  return r;
}

export type XpProgress = {
  rank: number;
  title: string;
  /** XP earned inside this rank, and what the rank takes to climb (0 at the top). */
  into: number;
  span: number;
  /** 0-1 of the way to the next rank (1 at the top). */
  frac: number;
  /** XP still needed for the next rank (0 at the top). */
  toNext: number;
};

export function xpProgress(xp: number): XpProgress {
  const rank = rankIndex(xp);
  const cur = RANKS[rank]!;
  const next = RANKS[rank + 1];
  const into = Math.max(0, Math.floor(xp) - cur.xp);
  const span = next ? next.xp - cur.xp : 0;
  return {
    rank,
    title: cur.title,
    into,
    span,
    frac: next ? Math.min(1, into / span) : 1,
    toNext: next ? next.xp - Math.floor(xp) : 0,
  };
}

const GRADE_XP: Record<Grade, number> = { S: 50, A: 30, B: 15, C: 8, D: 4, F: 0 };
/** Everyone who shows up gets this, even when it goes badly. */
export const SHOWING_UP_XP = 15;

/** XP for a call known only by its score and grade (old saves have nothing more). */
export const baseXp = (score: number, grade: Grade): number =>
  SHOWING_UP_XP + Math.round(Math.max(0, Math.min(100, score)) / 2) + GRADE_XP[grade];

/** A clean arrest: suspect cuffed, alive, nobody shot who shouldn't be. */
const cleanArrest = (r: Review): boolean =>
  r.cuffed && !r.dead && !r.officerDown && r.unjustified === 0 && r.civiliansHitByOfficer === 0;

/** What a finished call is worth, line by line. */
export function reviewXp(r: Review): { total: number; parts: [string, number][] } {
  const score = Number.isFinite(r.score) ? Math.max(0, Math.min(100, r.score)) : 0;
  const gradeXp = GRADE_XP[r.grade] ?? 0;
  const parts: [string, number][] = [
    ['Showing up', SHOWING_UP_XP],
    [`Score ${score}`, Math.round(score / 2)],
  ];
  if (gradeXp) parts.push([`Grade ${r.grade}`, gradeXp]);
  if (cleanArrest(r)) parts.push(['Clean arrest', 20]);
  if (r.unjustified === 0 && r.civiliansHitByOfficer === 0 && !r.officerDown) {
    parts.push(['No unjustified shots', 10]);
  }
  return { total: parts.reduce((a, [, p]) => a + p, 0), parts };
}

export type PersonnelEntry = { kind: 'commendation' | 'complaint'; text: string };

const has = (r: Review, start: string) => (r.items ?? []).some(([t]) => t.startsWith(start));

/** The commendations and complaints a call earns, in the department's own voice. */
export function personnelEntries(r: Review): PersonnelEntry[] {
  const out: PersonnelEntry[] = [];
  const good = (text: string) => out.push({ kind: 'commendation', text });
  const bad = (text: string) => out.push({ kind: 'complaint', text });
  if (r.shots === 0 && !r.officerDown) good("Didn't shoot anyone (again)");
  if (cleanArrest(r)) good('Made an arrest with everyone still breathing');
  if ((r.sprayed ?? 0) > 0 && r.shots === 0 && r.unjustified === 0)
    good('Picked the spicy option over the loud one');
  if (
    (r.civilians?.length ?? 0) > 0 &&
    r.civilians.every((c) => c.outcome === 'safe' || c.outcome === 'left')
  )
    good('Bystanders survived the experience');
  if (r.grade === 'S') good('Flawless procedure. HR is suspicious');
  if (r.unjustified > 0) bad('Fired at a threat the footage cannot find');
  if (has(r, 'Tased a bystander')) bad('Tased somebody holding a burrito');
  if (has(r, 'Shot a bystander')) bad('Shot a bystander who was only "standing nearby"');
  if (has(r, 'Pepper-sprayed a bystander')) bad('Seasoned a bystander without being asked');
  if (has(r, 'Over-aggressive')) bad('Over-aggressive toward somebody already giving up');
  if (has(r, 'No verbal commands')) bad('Communicated entirely through vibes');
  if (r.fled) bad('Suspect left. Officer "tried"');
  // Friendly fire goes in the file of whoever pulled the trigger (`you`: this player's officer).
  if (r.officers?.[r.you ?? 0]?.friendly) bad('Shot a partner. The union rep is "reviewing options"');
  if (r.officerDown) bad('Went down on shift and stayed down. On paid leave, naturally');
  if (r.grade === 'F' && !r.officerDown) bad('Footage selected for the training video (the "don\'t" half)');
  return out;
}
