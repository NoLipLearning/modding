import { dailyMods, dailySeed, modNames, type ModId } from '@ci/sim';
import type { DailyRecord } from './saves';

/**
 * The Daily Shift's date maths and share text. Days are UTC dates ("YYYY-MM-DD"), so everyone
 * gets the same seed and modifiers on the same day wherever they are. Pure apart from `todayUtc`.
 */

const DAY = 86_400_000;

/** A UTC date as "YYYY-MM-DD". */
export const utcDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Today's date. A test page (`?test=1&today=2026-12-01`) can fix it, so a run does not depend on
 * the day it happens to be started.
 */
export function todayUtc(now: number = Date.now()): string {
  try {
    const q = new URLSearchParams(location.search);
    const fixed = q.get('today');
    if (q.get('test') === '1' && fixed && /^\d{4}-\d{2}-\d{2}$/.test(fixed)) return fixed;
  } catch {
    /* no location (unit tests) */
  }
  return utcDate(now);
}

const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY;
/** The date `n` days before (or after, when negative) `date`. */
export const daysAgo = (date: string, n: number): string => utcDate((dayNumber(date) - n) * DAY);

/** What the Daily Shift for a date is: its seed and its two modifiers. */
export const dailyOf = (date: string): { date: string; seed: number; mods: ModId[] } => ({
  date,
  seed: dailySeed(date),
  mods: dailyMods(date),
});

/**
 * Days in a row with a Daily Shift started, counting back from today. A streak still stands if
 * today has no shift yet but yesterday had one (the day is not over).
 */
export function currentStreak(dates: readonly string[], today: string): number {
  const have = new Set(dates);
  let day = have.has(today) ? today : daysAgo(today, 1);
  let n = 0;
  while (have.has(day)) {
    n++;
    day = daysAgo(day, 1);
  }
  return n;
}

/** The longest run of consecutive days among `dates`. */
export function bestStreak(dates: readonly string[]): number {
  const days = [...new Set(dates)].map(dayNumber).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && d - days[i - 1]! === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export type DayRow = { date: string; rec: DailyRecord | null };
/** The last `n` days ending today (newest first), each with its record if there is one. */
export function lastDays(list: readonly DailyRecord[], today: string, n = 7): DayRow[] {
  return Array.from({ length: n }, (_, i) => {
    const date = daysAgo(today, i);
    return { date, rec: list.find((d) => d.date === date) ?? null };
  });
}

/** Grades as the share line shows them: "A A B", at most 8 and then a count of the rest. */
export function gradeText(grades: readonly string[]): string {
  if (!grades.length) return '-';
  const shown = grades.slice(0, 8).join(' ');
  return grades.length > 8 ? `${shown} +${grades.length - 8}` : shown;
}

/**
 * The line a player pastes into a chat, like a daily puzzle's result:
 * "Paid Leave PD Daily 2026-11-30 · Full Moon + Rookie Partner · A A B · 84 pts".
 * Practice runs say so, so nobody passes one off as the day's official result.
 */
export function shareLine(
  date: string,
  mods: readonly ModId[],
  grades: readonly string[],
  score: number,
  practice = false,
): string {
  return `Paid Leave PD Daily ${date}${practice ? ' (practice)' : ''} · ${modNames(mods)} · ${gradeText(grades)} · ${score} pts`;
}

/** Copies text to the clipboard (falls back to a hidden text box); resolves to whether it worked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
