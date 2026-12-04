import type { LevelEnv } from './schemas';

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

/** The bodycam clock's hour for each time (the night keeps the calls' own clock). */
export const CLOCK_HOURS: Record<TimeOfDay, number> = { day: 14, dusk: 19, night: 2 };

/** Sky, haze and light for the town by day (about 2 p.m.) and at dusk (about 7 p.m.). */
export const TOWN_ENVS: Record<Exclude<TimeOfDay, 'night'>, LevelEnv> = {
  day: {
    background: '#9fc2e0',
    fog: { color: '#bcd2e2', density: 0.0055 },
    hemi: { sky: '#cfe0f0', ground: '#5a5246', intensity: 2.1 },
    moon: { color: '#fff1dc', intensity: 3.1, pos: { x: -40, y: 70, z: -25 } },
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
