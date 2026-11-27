import type { Grade, Shift } from '@ci/sim';

/** One finished call, as kept in the save. */
export type RunRecord = { incidentId: string; score: number; grade: Grade; outcome: string; at: number };
/** Player progress. Versioned so later builds can upgrade old saves instead of wiping them. */
export type SaveData = {
  version: 1;
  runs: number;
  best: Record<string, RunRecord>;
  /** Newest first, at most HISTORY entries. */
  history: RunRecord[];
};

export const HISTORY = 20;
const KEY = 'ci-save-v1';
export const emptySave = (): SaveData => ({ version: 1, runs: 0, best: {}, history: [] });

const GRADES = ['S', 'A', 'B', 'C', 'D', 'F'];
const isRun = (r: unknown): r is RunRecord => {
  const o = r as Partial<RunRecord> | null;
  return (
    !!o &&
    typeof o.incidentId === 'string' &&
    typeof o.score === 'number' &&
    GRADES.includes(o.grade as string) &&
    typeof o.outcome === 'string' &&
    typeof o.at === 'number'
  );
};

/** Reads a save of any known version; anything unreadable starts fresh rather than crashing. */
export function parseSave(raw: unknown): SaveData {
  const o = raw as Partial<SaveData> | null;
  if (!o || o.version !== 1) return emptySave();
  const best: Record<string, RunRecord> = {};
  for (const [k, v] of Object.entries(o.best ?? {})) if (isRun(v)) best[k] = v;
  return {
    version: 1,
    runs: typeof o.runs === 'number' && o.runs >= 0 ? Math.floor(o.runs) : 0,
    best,
    history: (Array.isArray(o.history) ? o.history : []).filter(isRun).slice(0, HISTORY),
  };
}

/** Adds a finished call. Returns the new save and whether it beat the previous best. Pure. */
export function recordRun(save: SaveData, run: RunRecord): { save: SaveData; newBest: boolean } {
  const prev = save.best[run.incidentId];
  const newBest = !prev || run.score > prev.score;
  return {
    newBest,
    save: {
      version: 1,
      runs: save.runs + 1,
      best: newBest ? { ...save.best, [run.incidentId]: run } : save.best,
      history: [run, ...save.history].slice(0, HISTORY),
    },
  };
}

/** Storage can be missing or throw (private windows, blocked storage), so every access is guarded. */
export function loadSave(): SaveData {
  try {
    return parseSave(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return emptySave();
  }
}

export function writeSave(s: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: progress just won't persist */
  }
}

/** Adds every call a Patrol Shift ran. Pure. */
export function recordShift(save: SaveData, shift: Shift, at: number): SaveData {
  for (const c of shift.calls)
    if (c.result) save = recordRun(save, { incidentId: c.incidentId, ...c.result, at }).save;
  return save;
}

/** The menu's career line: calls run, and the best grade on the selected call. */
export function careerText(save: SaveData, incidentId: string): string {
  const b = save.best[incidentId];
  return b
    ? `Calls run: ${save.runs} · Best on this call: ${b.grade} (${b.score})`
    : `Calls run: ${save.runs}`;
}
