import type { VideoPlan } from '@ci/director';

/**
 * The narration lines this player heard in recent videos of each call, so the next video of the
 * same call picks others (plan V4). Kept in this browser only; losing it just allows a repeat.
 */
const KEY = 'ci.heardLines';
/** Lines kept per call: enough for five videos of the same call. */
export const KEEP_LINES = 60;
/** Calls remembered (oldest forgotten first). */
const KEEP_CALLS = 30;

type Store = Record<string, string[]>;

function read(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {};
  }
}

export function heardFor(callId: string): string[] {
  return read()[callId] ?? [];
}

/** Every narrated line in a plan. */
export function planLines(plan: VideoPlan): string[] {
  return [
    ...plan.freezes.map((f) => f.text),
    ...plan.voiceovers.map((v) => v.text),
    ...plan.summary,
    ...(plan.press ?? []),
    plan.outro.text,
  ];
}

export function rememberHeard(callId: string, plan: VideoPlan): void {
  try {
    const all = read();
    const prev = all[callId] ?? [];
    delete all[callId];
    all[callId] = [...prev, ...planLines(plan)].slice(-KEEP_LINES);
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - KEEP_CALLS))) delete all[id];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Private window or full storage: the next video may repeat a line.
  }
}
