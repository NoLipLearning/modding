const BASE_CLOCK = 2 * 3600 + 14 * 60 + 7; // 02:14:07, the in-game time at mission start
const pad = (n: number) => String(n).padStart(2, '0');

/** Estimated time to read a caption: ~2.3 words per second plus 0.8 s, clamped so no freeze can stall. */
export function speechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.min(16, words / 2.3 + 0.8));
}

/** Un-clamped estimate, for title and summary cards. */
export function speechSecondsLong(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.6, words / 2.6);
}

/** Seconds after midnight for a call's "HH:MM:SS" start time (the default when missing or malformed). */
export function clockBase(clock?: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clock ?? '');
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : BASE_CLOCK;
}

export function clockStr(t: number, full = false, clock?: string): string {
  const s = Math.floor(clockBase(clock) + t);
  const hh = Math.floor(s / 3600) % 24;
  const mm = Math.floor(s / 60) % 60;
  const ss = s % 60;
  return full ? `2026-11-25 T${pad(hh)}:${pad(mm)}:${pad(ss)}Z` : `${hh}:${pad(mm)}:${pad(ss)}`;
}

export function spokenClock(t: number, clock?: string): string {
  const s = Math.floor(clockBase(clock) + t);
  return `${Math.floor(s / 3600) % 24}:${pad(Math.floor(s / 60) % 60)} and ${s % 60} seconds`;
}

export const feet = (m: number): number => Math.round(m * 3.281);
