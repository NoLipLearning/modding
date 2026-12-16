import type { CivilianBehavior, Temper } from '@ci/shared';
import type { TraitHint } from './traits';

/**
 * Where each kind of person's traits should sit, so a brain agrees with what the person already is
 * (docs/traffic-stop.md personalities, `driver/temper.ts`). The dice only add a little variety.
 */

const TEMPER: Record<Temper, TraitHint> = {
  calm: { nervous: 0.2, rude: 0.25, bold: 0.45 },
  nervous: { nervous: 0.85, bold: 0.2 },
  drunk: { chatty: 0.8, rude: 0.6, dumb: 0.7, bold: 0.6 },
  hostile: { rude: 0.85, bold: 0.85, nervous: 0.2 },
};

/** Personalities (content/dialogue/personalities.json). These win over the temper where both speak. */
const PERSONALITY: Record<string, TraitHint> = {
  nervous: { nervous: 0.85, bold: 0.2 },
  chief: { bold: 0.8, rude: 0.7 },
  traveler: { chatty: 0.7, dumb: 0.55 },
  stoner: { dumb: 0.7, weird: 0.7, nervous: 0.2 },
  streamer: { chatty: 0.85, weird: 0.6, bold: 0.6 },
  hurry: { rude: 0.65, chatty: 0.3 },
  over: { chatty: 0.85, nervous: 0.6 },
  bored: { chatty: 0.15, rude: 0.4 },
  theater: { weird: 0.75, chatty: 0.7 },
};

/** A suspect or driver: the personality (if the call has one) first, then the temper they started with. */
export function driverHint(personality: string | undefined, temper: Temper): TraitHint {
  return { ...TEMPER[temper], ...(personality ? PERSONALITY[personality] : undefined) };
}

const CIVILIAN: Record<CivilianBehavior, TraitHint> = {
  calm: { nervous: 0.25 },
  panic: { nervous: 0.85, bold: 0.15 },
  freeze: { nervous: 0.75, bold: 0.2 },
  film: { chatty: 0.6, weird: 0.55, bold: 0.55 },
  refuse: { rude: 0.75, bold: 0.6 },
};
export const civilianHint = (behavior: CivilianBehavior): TraitHint => CIVILIAN[behavior];

/** Unit 14 is a steady, chatty rookie-ish partner; the dog is bold and not clever. */
export const BACKUP_HINT: TraitHint = { bold: 0.65, chatty: 0.6, nervous: 0.3, rude: 0.3 };
export const K9_HINT: TraitHint = { bold: 0.7, dumb: 0.6, chatty: 0.1, rude: 0.1 };
