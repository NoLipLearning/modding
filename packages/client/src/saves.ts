import { desktop } from './desktop';
import {
  baseXp,
  cleanMods,
  computeReview,
  DAILY_BONUS_XP,
  modCallXp,
  personnelEntries,
  rankIndex,
  RANKS,
  reviewXp,
  type CaseStamp,
  type Grade,
  type ModId,
  type PersonnelEntry,
  type Review,
  type Shift,
} from '@ci/sim';

/** One finished call, as kept in the save. */
export type RunRecord = { incidentId: string; score: number; grade: Grade; outcome: string; at: number };
/** One finished Patrol Shift. */
export type ShiftRecord = {
  at: number;
  /** Shift length in seconds. */
  duration: number;
  /** Calls run to the end. */
  calls: number;
  grades: Grade[];
  /** Average score of its calls (0 when none were run). */
  score: number;
  /** The rookie floor's extra XP, when it paid (see `rookieBonus`). */
  rookie?: number;
  /** Free roam: no shift served, so a new player still gets their first one. */
  roam?: true;
};
/**
 * One day's Daily Shift. The first attempt of the UTC day is the official one and the only one
 * that sets the day's score; `done` is false while it is under way or if the player walked off.
 * Later attempts are practice: counted, with their best, never replacing the official result.
 */
export type DailyRecord = {
  /** "YYYY-MM-DD" in UTC. */
  date: string;
  mods: ModId[];
  /** Average call score of the official attempt (0 when it ran no calls). */
  score: number;
  grades: Grade[];
  calls: number;
  done: boolean;
  at: number;
  practice: number;
  practiceBest: number;
};
/** Totals over every call and shift played. */
export type Career = {
  calls: number;
  shifts: number;
  arrests: number;
  shotsFired: number;
  hits: number;
  /** Shots fired without a deadly threat. */
  unjustifiedShots: number;
  suspectsKilled: number;
  officersDown: number;
  /** Experience points: they buy ranks (see `RANKS` in @ci/sim). */
  xp: number;
  /** Best run per call. */
  best: Record<string, RunRecord>;
  /** Days on the job: different days with a call or shift played (plan W7). No penalty for gaps. */
  days: number;
  /** The last of those days, as YYYY-MM-DD in local time ('' before the first). */
  lastDay: string;
};
/** One line in the personnel file. */
export type PersonnelRecord = PersonnelEntry & { at: number; incidentId: string };
/** What the department has on file: counts, and the latest entries (newest first). */
export type Personnel = { commendations: number; complaints: number; log: PersonnelRecord[] };
/** Chosen cosmetics, by id (see `cosmetics.ts`). Kept on this computer only. */
export type Cosmetics = { uniform: string; livery: string };
export const PERSONNEL_LOG = 30;

/** Room for the campaign: free-form so it can grow without a new save version. */
export type Campaign = {
  progress: Record<string, unknown>;
  unlocked: string[];
  flags: Record<string, boolean | number | string>;
};
/** Player progress. Versioned so later builds can upgrade old saves instead of wiping them. */
export type SaveData = {
  version: 3;
  /** Created 0 = not known yet (set on the first finished call). Play time in seconds. */
  profile: { name: string; created: number; playTime: number };
  career: Career;
  /** Newest first, at most HISTORY entries. */
  history: RunRecord[];
  /** Newest first, at most HISTORY entries. */
  shifts: ShiftRecord[];
  /** Daily Shifts, newest date first, at most DAILY_KEPT. */
  daily: DailyRecord[];
  campaign: Campaign;
  personnel: Personnel;
  cosmetics: Cosmetics;
  /** Tutorial progress by id: `rideAlong` is true once the ride-along is done or skipped; `hint.<id>` counts uses of a key hint. */
  tutorials: Record<string, boolean | number>;
};

export const HISTORY = 20;
export const DAILY_KEPT = 90;
const KEY = 'ci-save-v3';
const V2_KEY = 'ci-save-v2';
const V1_KEY = 'ci-save-v1';

const emptyCareer = (): Career => ({
  calls: 0,
  shifts: 0,
  arrests: 0,
  shotsFired: 0,
  hits: 0,
  unjustifiedShots: 0,
  suspectsKilled: 0,
  officersDown: 0,
  xp: 0,
  best: {},
  days: 0,
  lastDay: '',
});
export const emptySave = (): SaveData => ({
  version: 3,
  profile: { name: '', created: 0, playTime: 0 },
  career: emptyCareer(),
  history: [],
  shifts: [],
  daily: [],
  campaign: { progress: {}, unlocked: [], flags: {} },
  personnel: { commendations: 0, complaints: 0, log: [] },
  cosmetics: { uniform: 'navy', livery: 'classic' },
  tutorials: {},
});

const GRADES = ['S', 'A', 'B', 'C', 'D', 'F'];
const isGrade = (g: unknown): g is Grade => GRADES.includes(g as string);
const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
/** A count: whole and not negative, else 0. */
const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
const amount = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0);
const isRun = (r: unknown): r is RunRecord => {
  const o = r as Partial<RunRecord> | null;
  return (
    !!o &&
    typeof o.incidentId === 'string' &&
    typeof o.score === 'number' &&
    isGrade(o.grade) &&
    typeof o.outcome === 'string' &&
    typeof o.at === 'number'
  );
};
const isRecord = (r: unknown): r is PersonnelRecord => {
  const o = r as Partial<PersonnelRecord> | null;
  return (
    !!o &&
    (o.kind === 'commendation' || o.kind === 'complaint') &&
    typeof o.text === 'string' &&
    typeof o.at === 'number' &&
    typeof o.incidentId === 'string'
  );
};
const isShift = (r: unknown): r is ShiftRecord => {
  const o = r as Partial<ShiftRecord> | null;
  return (
    !!o &&
    typeof o.at === 'number' &&
    typeof o.duration === 'number' &&
    typeof o.calls === 'number' &&
    typeof o.score === 'number' &&
    Array.isArray(o.grades) &&
    o.grades.every(isGrade)
  );
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDaily = (r: unknown): r is DailyRecord => {
  const o = r as Partial<DailyRecord> | null;
  return (
    !!o &&
    typeof o.date === 'string' &&
    DATE.test(o.date) &&
    typeof o.score === 'number' &&
    typeof o.calls === 'number' &&
    typeof o.done === 'boolean' &&
    typeof o.at === 'number' &&
    typeof o.practice === 'number' &&
    typeof o.practiceBest === 'number' &&
    Array.isArray(o.mods) &&
    Array.isArray(o.grades) &&
    o.grades.every(isGrade)
  );
};
/** Daily records as stored: valid ones only, one per date, newest date first. */
const dailyOf = (d: unknown): DailyRecord[] => {
  const seen = new Set<string>();
  const out: DailyRecord[] = [];
  for (const r of Array.isArray(d) ? d : [])
    if (isDaily(r) && !seen.has(r.date)) {
      seen.add(r.date);
      out.push({
        ...r,
        mods: cleanMods(r.mods),
        score: amount(r.score),
        calls: count(r.calls),
        practice: count(r.practice),
        practiceBest: amount(r.practiceBest),
      });
    }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, DAILY_KEPT);
};
const bestOf = (b: unknown): Record<string, RunRecord> => {
  const best: Record<string, RunRecord> = {};
  for (const [k, v] of Object.entries(isObj(b) ? b : {})) if (isRun(v)) best[k] = v;
  return best;
};
const runsOf = (h: unknown) => (Array.isArray(h) ? h : []).filter(isRun).slice(0, HISTORY);

/**
 * Starting XP for a save from before ranks: what its recent runs would have earned, and the calls
 * older than the history at their average. Everyone starts with the progress they already made.
 */
export function startingXp(s: SaveData): number {
  const runs = s.history.map((r) => baseXp(r.score, r.grade));
  const sum = runs.reduce((a, b) => a + b, 0);
  const older = Math.max(0, s.career.calls - runs.length);
  return sum + (runs.length ? Math.round((sum / runs.length) * older) : 0);
}

/** A v1 save kept only run count, best per call and recent runs: carry those over. */
function fromV1(o: Record<string, unknown>): SaveData {
  const s = emptySave();
  s.career.calls = count(o.runs);
  s.career.best = bestOf(o.best);
  s.history = runsOf(o.history);
  const times = [...s.history, ...Object.values(s.career.best)].map((r) => r.at).filter((t) => t > 0);
  s.profile.created = times.length ? Math.min(...times) : 0;
  s.career.xp = startingXp(s);
  return s;
}

/** Reads a save of any known version; anything unreadable starts fresh rather than crashing. */
export function parseSave(raw: unknown): SaveData {
  if (!isObj(raw)) return emptySave();
  if (raw.version === 1) return fromV1(raw);
  if (raw.version !== 2 && raw.version !== 3) return emptySave();
  const p = isObj(raw.profile) ? raw.profile : {};
  const c = isObj(raw.career) ? raw.career : {};
  const camp = isObj(raw.campaign) ? raw.campaign : {};
  const flags: Campaign['flags'] = {};
  for (const [k, v] of Object.entries(isObj(camp.flags) ? camp.flags : {}))
    if (typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))
      flags[k] = v;
  const tutorials: Record<string, boolean | number> = {};
  for (const [k, v] of Object.entries(isObj(raw.tutorials) ? raw.tutorials : {}))
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && v >= 0)) tutorials[k] = v;
  const per = isObj(raw.personnel) ? raw.personnel : {};
  const cos = isObj(raw.cosmetics) ? raw.cosmetics : {};
  const save: SaveData = {
    version: 3,
    profile: {
      name: typeof p.name === 'string' ? p.name.slice(0, 40) : '',
      created: amount(p.created),
      playTime: amount(p.playTime),
    },
    career: {
      calls: count(c.calls),
      shifts: count(c.shifts),
      arrests: count(c.arrests),
      shotsFired: count(c.shotsFired),
      hits: count(c.hits),
      unjustifiedShots: count(c.unjustifiedShots),
      suspectsKilled: count(c.suspectsKilled),
      officersDown: count(c.officersDown),
      xp: count(c.xp),
      best: bestOf(c.best),
      days: count(c.days),
      lastDay: typeof c.lastDay === 'string' ? c.lastDay.slice(0, 10) : '',
    },
    history: runsOf(raw.history),
    shifts: (Array.isArray(raw.shifts) ? raw.shifts : []).filter(isShift).slice(0, HISTORY),
    daily: dailyOf(raw.daily),
    campaign: {
      progress: isObj(camp.progress) ? camp.progress : {},
      unlocked: (Array.isArray(camp.unlocked) ? camp.unlocked : []).filter(
        (u): u is string => typeof u === 'string',
      ),
      flags,
    },
    personnel: {
      commendations: count(per.commendations),
      complaints: count(per.complaints),
      log: (Array.isArray(per.log) ? per.log : []).filter(isRecord).slice(0, PERSONNEL_LOG),
    },
    cosmetics: {
      uniform: typeof cos.uniform === 'string' ? cos.uniform.slice(0, 24) : 'navy',
      livery: typeof cos.livery === 'string' ? cos.livery.slice(0, 24) : 'classic',
    },
    tutorials,
  };
  // A v2 save has no XP yet: start from the history it has.
  if (raw.version === 2) save.career.xp = startingXp(save);
  return save;
}

/** What a call earned: XP, the lines it came from, and the rank change (if any). */
export type Gain = { xp: number; parts: [string, number][]; from: number; to: number; total: number };
export function xpGain(before: number, r: Review): Gain {
  const { total, parts } = reviewXp(r);
  return { xp: total, parts, from: rankIndex(before), to: rankIndex(before + total), total: before + total };
}

/**
 * Adds a finished call. With its review the career totals (arrests, shots, officers down) and
 * play time count it too. Returns the new save and whether it beat the previous best. Pure.
 */
export function recordRun(
  save: SaveData,
  run: RunRecord,
  review?: Review,
  opts: { countTime?: boolean } = {},
): { save: SaveData; newBest: boolean; gain: Gain | null } {
  const prev = save.career.best[run.incidentId];
  const newBest = !prev || run.score > prev.score;
  const c = save.career;
  const r = review;
  const gain = r ? xpGain(c.xp, r) : null;
  const entries = r ? personnelEntries(r) : [];
  const extras = (o: string) => r?.extras?.filter((x) => x.outcome === o).length ?? 0;
  return {
    newBest,
    gain,
    save: {
      ...save,
      profile: {
        ...save.profile,
        created: save.profile.created || run.at,
        playTime: save.profile.playTime + (r && opts.countTime !== false ? r.duration : 0),
      },
      career: {
        ...c,
        calls: c.calls + 1,
        arrests: c.arrests + (r?.cuffed ? 1 : 0) + extras('custody'),
        shotsFired: c.shotsFired + (r?.shots ?? 0),
        hits: c.hits + (r?.hits ?? 0),
        unjustifiedShots: c.unjustifiedShots + (r?.unjustified ?? 0),
        suspectsKilled: c.suspectsKilled + (r?.dead ? 1 : 0) + extras('dead'),
        officersDown: c.officersDown + (r?.officerDown ? 1 : 0),
        xp: c.xp + (gain?.xp ?? 0),
        best: newBest ? { ...c.best, [run.incidentId]: run } : c.best,
        ...dayOf(c, run.at),
      },
      history: [run, ...save.history].slice(0, HISTORY),
      personnel: {
        commendations: save.personnel.commendations + entries.filter((e) => e.kind === 'commendation').length,
        complaints: save.personnel.complaints + entries.filter((e) => e.kind === 'complaint').length,
        log: [
          ...entries
            .map((e): PersonnelRecord => ({ ...e, at: run.at, incidentId: run.incidentId }))
            .reverse(),
          ...save.personnel.log,
        ].slice(0, PERSONNEL_LOG),
      },
    },
  };
}

/** What a shift's calls were worth before modifiers (from the footage when it is kept). */
const callBase = (c: Shift['calls'][number]): number =>
  c.recording
    ? reviewXp(computeReview(c.recording)).total
    : baseXp(c.result?.score ?? 0, c.result?.grade ?? 'F');

/** The Daily Shift being played: its date, and whether this attempt is the day's official one. */
export type DailyRun = { date: string; official: boolean };

/**
 * The XP lines a finished shift pays beyond its calls' own: each modifier's bonus (Donut Run's quick
 * clears, the manual's +50%) summed over the calls, and the Daily Shift's filing bonus on the
 * official attempt (once it has run a call).
 */
export function shiftBonuses(shift: Shift, daily?: DailyRun): [string, number][] {
  const sums = new Map<string, number>();
  for (const c of shift.calls) {
    if (!c.result) continue;
    const seconds = c.endedAt !== undefined ? c.endedAt - (c.acceptedAt ?? c.offeredAt) : null;
    for (const [label, xp] of modCallXp(shift.opts?.mods, callBase(c), seconds, c.result.grade))
      sums.set(label, (sums.get(label) ?? 0) + xp);
  }
  const parts = [...sums];
  if (daily?.official && shift.calls.some((c) => c.result)) parts.push(['Daily Shift filed', DAILY_BONUS_XP]);
  return parts;
}

/** The save with today's Daily Shift marked as started: the first start of a date is the official attempt. */
export function beginDaily(
  save: SaveData,
  date: string,
  mods: ModId[],
  at: number,
): { save: SaveData; official: boolean } {
  if (save.daily.some((d) => d.date === date)) return { save, official: false };
  const rec: DailyRecord = {
    date,
    mods,
    score: 0,
    grades: [],
    calls: 0,
    done: false,
    at,
    practice: 0,
    practiceBest: 0,
  };
  const daily = [rec, ...save.daily].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, DAILY_KEPT);
  return { save: { ...save, daily }, official: true };
}

/** The local date of a moment, YYYY-MM-DD. */
export const localDay = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** The days-on-the-job count after playing at `at`. */
const dayOf = (c: Career, at: number): Pick<Career, 'days' | 'lastDay'> => {
  const day = localDay(at);
  return day === c.lastDay ? { days: c.days, lastDay: day } : { days: c.days + 1, lastDay: day };
};

/**
 * The rookie floor (plan W7): each of a new player's first three shifts ends on a rank-up, however
 * badly it went. Returns the extra XP that takes them to the next rank (0 when they made it anyway).
 */
export function rookieBonus(shiftsBefore: number, xpNow: number, daily: boolean): number {
  if (daily || shiftsBefore >= 3) return 0;
  const target = RANKS[shiftsBefore + 1]?.xp ?? 0;
  return Math.max(0, target - xpNow);
}

/** Adds a finished Patrol Shift: each call it ran, the shift itself, and its length. Pure. */
export function recordShift(save: SaveData, shift: Shift, at: number, daily?: DailyRun): SaveData {
  const shiftsBefore = save.career.shifts;
  const bonus = shiftBonuses(shift, daily).reduce((a, [, xp]) => a + xp, 0);
  const done = shift.calls.filter((c) => c.result);
  for (const c of done) {
    const review = c.recording ? computeReview(c.recording) : undefined;
    // The shift's own length covers the time on its calls.
    save = recordRun(save, { incidentId: c.incidentId, ...c.result!, at }, review, { countTime: false }).save;
  }
  const scores = done.map((c) => c.result!.score);
  const roam = !!shift.opts?.freeRoam;
  const rookie = roam ? 0 : rookieBonus(shiftsBefore, save.career.xp + bonus, !!daily);
  const rec: ShiftRecord = {
    at,
    duration: shift.t,
    calls: done.length,
    grades: done.map((c) => c.result!.grade),
    score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    ...(rookie ? { rookie } : {}),
    ...(roam ? { roam } : {}),
  };
  return {
    ...save,
    profile: {
      ...save.profile,
      created: save.profile.created || at,
      playTime: save.profile.playTime + shift.t,
    },
    career: {
      ...save.career,
      shifts: save.career.shifts + (roam ? 0 : 1),
      xp: save.career.xp + bonus + rookie,
      ...dayOf(save.career, at),
    },
    shifts: [rec, ...save.shifts].slice(0, HISTORY),
    daily: daily ? withDailyResult(save.daily, daily, rec, shift.opts?.mods ?? []) : save.daily,
  };
}

/** Files a finished Daily Shift: the official attempt sets the day's result, any other counts as practice. */
function withDailyResult(list: DailyRecord[], run: DailyRun, rec: ShiftRecord, mods: ModId[]): DailyRecord[] {
  const cur = list.find((d) => d.date === run.date);
  const next: DailyRecord =
    run.official || !cur
      ? {
          date: run.date,
          mods: cur?.mods ?? mods,
          score: rec.score,
          grades: rec.grades,
          calls: rec.calls,
          done: true,
          at: rec.at,
          practice: cur?.practice ?? 0,
          practiceBest: cur?.practiceBest ?? 0,
        }
      : { ...cur, practice: cur.practice + 1, practiceBest: Math.max(cur.practiceBest, rec.score) };
  return [next, ...list.filter((d) => d.date !== run.date)]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, DAILY_KEPT);
}

/** The save as a file's text. */
export const exportSave = (s: SaveData): string => JSON.stringify(s, null, 2);

/** Reads an exported save file; null when it isn't one (so an import never wipes progress). */
export function importSave(text: string): SaveData | null {
  try {
    const raw: unknown = JSON.parse(text);
    return isObj(raw) && (raw.version === 1 || raw.version === 2 || raw.version === 3)
      ? parseSave(raw)
      : null;
  } catch {
    return null;
  }
}

/** Storage can be missing or throw (private windows, blocked storage), so every access is guarded. */
export function loadSave(): SaveData {
  // In the desktop app the save is a file on disk (plan D3); the first time, whatever the app's
  // browser storage held moves into it.
  const app = desktop();
  if (app?.readSave) {
    try {
      const text = app.readSave();
      if (text) return parseSave(JSON.parse(text));
    } catch {
      app.log?.('the save file could not be read; starting from browser storage');
    }
  }
  try {
    const now = localStorage.getItem(KEY);
    return parseSave(
      JSON.parse(now ?? localStorage.getItem(V2_KEY) ?? localStorage.getItem(V1_KEY) ?? 'null'),
    );
  } catch {
    return emptySave();
  }
}

export function writeSave(s: SaveData): void {
  desktop()?.writeSave?.(JSON.stringify(s));
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: progress just won't persist */
  }
}

/** Wipes all progress, old-format save included. */
export function resetSave(): SaveData {
  try {
    localStorage.removeItem(V1_KEY);
    localStorage.removeItem(V2_KEY);
  } catch {
    /* storage blocked */
  }
  const s = emptySave();
  writeSave(s);
  return s;
}

/** The player has never finished a Patrol Shift (Daily or not): the next one is their first. */
export const isFirstShift = (s: SaveData): boolean => s.career.shifts === 0 && s.shifts.every((x) => x.roam);

/** True once the ride-along has been finished or skipped. */
export const rideAlongDone = (s: SaveData): boolean => s.tutorials.rideAlong === true;
/** How many times the player has used this key hint's action (hints retire after a few). */
export const hintUses = (s: SaveData, id: string): number => {
  const n = s.tutorials[`hint.${id}`];
  return typeof n === 'number' ? n : 0;
};
/** The save with one tutorial entry set. Pure. */
export const withTutorial = (s: SaveData, id: string, v: boolean | number): SaveData => ({
  ...s,
  tutorials: { ...s.tutorials, [id]: v },
});

/** The menu's career line: calls and shifts run, and the best grade on the selected call. */
export function careerText(save: SaveData, incidentId: string): string {
  const c = save.career;
  const parts = [`Calls run: ${c.calls}`];
  if (c.shifts) parts.push(`Shifts: ${c.shifts}`);
  if (c.arrests) parts.push(`Arrests: ${c.arrests}`);
  const b = c.best[incidentId];
  if (b) parts.push(`Best on this call: ${b.grade} (${b.score})`);
  return parts.join(' · ');
}

/**
 * The case board's stamps live in `campaign.progress` (free-form, so no new save version): one entry
 * per case id, the best grade and every ending found. Anything that does not look like a stamp is ignored.
 */
export function caseStamp(s: SaveData, id: string): CaseStamp | undefined {
  const o = s.campaign.progress[id];
  if (!isObj(o) || !isGrade(o.grade)) return undefined;
  return {
    grade: o.grade,
    score: amount(o.score),
    endings: (Array.isArray(o.endings) ? o.endings : []).filter((e): e is string => typeof e === 'string'),
    plays: count(o.plays),
  };
}

/** The save with this case's stamp written. */
export const withCaseStamp = (s: SaveData, id: string, stamp: CaseStamp): SaveData => ({
  ...s,
  campaign: { ...s.campaign, progress: { ...s.campaign.progress, [id]: stamp } },
});

/** Developer switch: every case open whatever the rank. */
export const DEV_CASES_FLAG = 'devAllCases';
export const casesUnlockedByDev = (s: SaveData): boolean => s.campaign.flags[DEV_CASES_FLAG] === true;
export const withDevCases = (s: SaveData, on: boolean): SaveData => ({
  ...s,
  campaign: { ...s.campaign, flags: { ...s.campaign.flags, [DEV_CASES_FLAG]: on } },
});

/** The best official Daily Shift on record (finished runs only), leaving out one date if given. */
export function dailyBest(s: SaveData, except?: string): DailyRecord | null {
  let best: DailyRecord | null = null;
  for (const d of s.daily) if (d.done && d.date !== except && (!best || d.score > best.score)) best = d;
  return best;
}

/** What a finished official Daily means against your record: the old best to beat, and whether this beat it. */
export function dailyVsBest(s: SaveData, date: string): { prev: DailyRecord | null; newBest: boolean } {
  const rec = s.daily.find((d) => d.date === date);
  const prev = dailyBest(s, date);
  return { prev, newBest: !!rec?.done && rec.score > 0 && (!prev || rec.score > prev.score) };
}

/** The town secrets this player has found, by id (kept in `campaign.progress`, like the case stamps). */
const SECRETS_KEY = 'townSecrets';
export function foundSecrets(s: SaveData): string[] {
  const o = s.campaign.progress[SECRETS_KEY];
  return (Array.isArray(o) ? o : []).filter((e): e is string => typeof e === 'string');
}
/** The save with one more town secret found (unchanged if it was already). */
export function withSecret(s: SaveData, id: string): SaveData {
  const have = foundSecrets(s);
  if (have.includes(id)) return s;
  return {
    ...s,
    campaign: { ...s.campaign, progress: { ...s.campaign.progress, [SECRETS_KEY]: [...have, id] } },
  };
}
