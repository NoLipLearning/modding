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

export type Scene = 'stop' | 'domestic' | 'armed' | 'welfare' | 'slumped';

/** What kind of call the narration is for, from the incident id. */
export function sceneOf(incidentId: string): Scene {
  if (incidentId === 'welfare-check') return 'welfare';
  if (incidentId === 'slumped-driver') return 'slumped';
  if (incidentId === 'domestic-3b') return 'domestic';
  if (incidentId === 'gas-station-armed') return 'armed';
  return 'stop';
}

/** A deterministic pick: the same recording always gets the same wording, other runs differ. */
export function pick<T>(seed: number, key: string, options: readonly T[], avoid?: ReadonlySet<T>): T {
  let h = Math.imul(Math.floor(seed) | 0, 2654435761) >>> 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  // No repeats (plan V4): from the seeded choice, the first option not said lately. All said: the seeded one.
  if (avoid?.size)
    for (let k = 0; k < options.length; k++) {
      const o = options[(h + k) % options.length]!;
      if (!avoid.has(o)) return o;
    }
  return options[h % options.length]!;
}
