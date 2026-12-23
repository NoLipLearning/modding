import type { SimEvent } from './events';

const BASE_CLOCK = 2 * 3600 + 14 * 60 + 7; // 02:14:07, the in-game time at mission start
const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds after midnight for a call's "HH:MM:SS" start time (the default when missing or malformed). */
export function clockBase(clock?: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clock ?? '');
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : BASE_CLOCK;
}

/**
 * The start time a call's clock counts from at `t`: its own, or, once a scene has moved everyone to later
 * in the day (`place` with a `clock`), the one that makes the clock right from there on.
 */
export function callClock(
  jumps: readonly { t: number; clock: string }[],
  t: number,
  clock?: string,
): string | undefined {
  let last: { t: number; clock: string } | undefined;
  for (const j of jumps) if (j.t <= t) last = j;
  if (!last) return clock;
  const s = (clockBase(last.clock) - Math.round(last.t) + 86400) % 86400;
  return [s / 3600, (s / 60) % 60, s % 60].map((n) => pad(Math.floor(n))).join(':');
}
/** The moments a scene set the clock. */
export const clockJumps = (events: readonly SimEvent[]): { t: number; clock: string }[] =>
  events.flatMap((e) => (e.type === 'scene' && e.clock ? [{ t: e.t, clock: e.clock }] : []));
