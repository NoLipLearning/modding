import type { Incident, Level, LevelEnv } from './schemas';

/**
 * The three times a patrol shift can be set at. One is fixed for a whole shift: the sun or moon
 * never moves while you play, so shadows stay cheap and co-op has nothing to drift.
 */
export const TIMES_OF_DAY = ['day', 'dusk', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

/** What the radio calls each shift. */
export const SHIFT_NAMES: Record<TimeOfDay, string> = {
  day: 'Day shift',
  dusk: 'Swing shift',
  night: 'Graveyard',
};

/**
 * The time a shift is set at, rolled from its seed: about half graveyard, a quarter swing, a quarter
 * day. Night-only modifiers (Full Moon) keep it at night, and so does a new player's first shift.
 * Both co-op players and every Daily player get the same answer from the same seed.
 */
export function shiftTime(
  seed: number,
  o: { mods?: readonly string[]; firstShift?: boolean } = {},
): TimeOfDay {
  if (o.firstShift || o.mods?.includes('fullMoon')) return 'night';
  // A mix of its own so it never follows any other draw from the seed.
  let h = (seed ^ 0x7f4a7c15) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  const r = h % 4;
  return r < 2 ? 'night' : r === 2 ? 'dusk' : 'day';
}

/** Whether a piece marked `when` (a call, a walk, a route) runs at `time`; unmarked runs any time. */
export function runsAt(when: readonly TimeOfDay[] | undefined, time: TimeOfDay): boolean {
  return !when || when.includes(time);
}

/** Places drawn in whatever light the call happens in; the rest have a sky of their own. */
const DRAWN_BY_CALL: readonly string[] = ['neighborhood', 'church-road', 'last-chance', 'half-acre'];

/**
 * The light a call played on its own (not in a shift) is drawn in: a call that only happens by day
 * or at dusk isn't played under the stars. Null keeps the level's own
 * sky: night, or the call's own.
 */
export function callTime(
  incident: Pick<Incident, 'when' | 'env'>,
  level: Pick<Level, 'id'>,
): TimeOfDay | null {
  if (incident.env || !DRAWN_BY_CALL.includes(level.id) || runsAt(incident.when, 'night')) return null;
  return incident.when![0] ?? null;
}

/** The shift card's one-liner for a day or swing shift (the graveyard needs no introduction). */
export const SHIFT_TAGLINES: Record<TimeOfDay, string> = {
  day: 'Broad daylight. Everyone can see you. Everyone is filming.',
  dusk: 'Swing shift. The sun is going down, and so is morale.',
  night: 'Graveyard. Nothing good happens after midnight.',
};

/** The bodycam clock's hour for each time (the night keeps the calls' own clock). */
export const CLOCK_HOURS: Record<TimeOfDay, number> = { day: 14, dusk: 19, night: 2 };

/** Sky, haze and light for the town by day (about 2 p.m.) and at dusk (about 7 p.m.). */
export const TOWN_ENVS: Record<Exclude<TimeOfDay, 'night'>, LevelEnv> = {
  day: {
    background: '#9fc2e0',
    // A strong warm sun over a cooler, weaker sky light: shadows read clearly and lean blue.
    fog: { color: '#b4d6f0', density: 0.004 },
    hemi: { sky: '#b9d4f6', ground: '#62574a', intensity: 1.65 },
    moon: { color: '#fff0d6', intensity: 3.7, pos: { x: -40, y: 70, z: -25 } },
  },
  dusk: {
    background: '#c27a62',
    fog: { color: '#b0786a', density: 0.009 },
    hemi: { sky: '#9a94c4', ground: '#3a2e30', intensity: 1.55 },
    moon: { color: '#ffb47e', intensity: 1.6, pos: { x: 70, y: 16, z: 30 } },
  },
};

/** The bodycam clock for a time of day, keeping the minutes and seconds of the call's own clock. */
export function clockAt(time: TimeOfDay, clock = '02:14:07'): string {
  const rest = clock.split(':').slice(1).join(':') || '14:07';
  return `${String(CLOCK_HOURS[time]).padStart(2, '0')}:${rest}`;
}

/** The line on a video's title card, with the time the bodycam showed instead of the call's own (`own`). */
export const captionAt = (caption: string, clock?: string, own?: string): string =>
  clock && clock !== own ? caption.replace(/\b\d{2}:\d{2}$/, clock.slice(0, 5)) : caption;
