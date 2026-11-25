const BASE_CLOCK = 2 * 3600 + 14 * 60 + 7; // 02:14:07, the in-game time at mission start
const pad = (n: number) => String(n).padStart(2, '0');

/** Estimated narration length at ~156 words per minute, clamped so no freeze can stall. */
export function speechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.6, Math.min(12, words / 2.6));
}

/** Un-clamped estimate, for title and summary cards. */
export function speechSecondsLong(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.6, words / 2.6);
}

export function clockStr(t: number, full = false): string {
  const s = Math.floor(BASE_CLOCK + t);
  const hh = Math.floor(s / 3600) % 24;
  const mm = Math.floor(s / 60) % 60;
  const ss = s % 60;
  return full ? `2026-11-25 T${pad(hh)}:${pad(mm)}:${pad(ss)}Z` : `${hh}:${pad(mm)}:${pad(ss)}`;
}

export function spokenClock(t: number): string {
  const s = Math.floor(BASE_CLOCK + t);
  return `${Math.floor(s / 3600) % 24}:${pad(Math.floor(s / 60) % 60)} and ${s % 60} seconds`;
}

export const feet = (m: number): number => Math.round(m * 3.281);
