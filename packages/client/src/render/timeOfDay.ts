import type { TimeOfDay } from '@ci/shared';
import { clockAt } from '@ci/shared';

/**
 * The time of day the town is drawn at, for the shift on show (null: the level's own look, which
 * for every level today is night, or the story calls' own skies). Set before the level view is
 * built; the builders read it once, the flicker updates every frame.
 */
let current: TimeOfDay | null = null;
/** A call played on its own already says its real time; a shift's calls all share the shift's hour. */
let callsOwnClock = false;

export function setRenderTime(t: TimeOfDay | null, ownClock = false): void {
  current = t;
  callsOwnClock = ownClock;
}

export function renderTime(): TimeOfDay | null {
  return current;
}

/** How brightly lamps, signs and windows glow: off by day, coming on at dusk, full at night. */
export function litLevel(): number {
  return current === 'day' ? 0 : current === 'dusk' ? 0.6 : 1;
}

/** The bodycam clock for the time on show (a night shift, or a call on its own, keeps the call's clock). */
export function shownClock(clock: string | undefined): string | undefined {
  return current && current !== 'night' && !callsOwnClock ? clockAt(current, clock) : clock;
}

/** In full daylight a police car's white lamps keep this much: any brighter burns faces out to plain white. */
const DAY_LAMP = 0.15;
/** The share of their strength those lamps shine with now: all of it at night. */
export const lampLevel = () => DAY_LAMP + (1 - DAY_LAMP) * litLevel();
