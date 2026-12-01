import { hashSeed } from './modifiers';

/**
 * Idle dispatch chatter for the quiet minutes of a Patrol Shift. Pure: which line, and when, is a
 * function of the shift's seed and its clock alone, so it needs no saved state and every peer
 * hears the same thing. It never touches the shift's random stream.
 */
const LINES: readonly string[] = [
  'Units be advised, the vending machine at headquarters is accepting coins again. Repeat, coins.',
  'All units, whoever took the good stapler, the good stapler has been reported missing. Again.',
  'Reminder: the mandatory fun seminar is mandatory. The fun is optional.',
  'Dispatch to all units. The break room microwave has been declared a crime scene. Please stop heating fish.',
  'Be advised, the parking lot is full of parking. Plan accordingly.',
  'Unit 14 reports a squirrel in the evidence room. Evidence is, quote, "mostly fine."',
  'All units, new policy: the new policy memo will be summarized in a follow-up memo.',
  'Dispatch is out of the good pens. Dispatch is now using the other pens.',
  'Please be advised, the department wellness hour has been moved to the same hour as everything else.',
  'Attention all units. Someone left a casserole in the briefing room. It is no longer a casserole.',
  'Unit 9, your report is due. Your report was also due yesterday. Your report is not a thing you can outrun.',
  'The captain wishes to remind everyone that "It is what it is" is not an incident category.',
  'Headquarters reminds all units to hydrate. Headquarters is currently drinking coffee.',
  'All units, someone is asking for the officer who handled "the thing last week." Please advise which thing.',
  'Dispatch notes it is very quiet. Dispatch is not saying that out loud. Dispatch just said it out loud.',
  'Be advised, the station cat has been promoted to Sergeant. Salary unchanged.',
  'All units, lost and found has a single glove. If you are missing one glove, come get your glove.',
  'Reminder: the department values you. The department also values the printer. The printer is down.',
  'Unit 12, no, the siren does not have a volume knob. Please stop asking.',
  'All units, the supply closet is out of everything except the supply closet.',
  'Be advised, there is a pigeon on the dispatch window. The pigeon is not a unit.',
  'Attention: the break room fridge purge is at noon. Your yogurt is in the purge. It was always in the purge.',
  'Please stop using the word "quiet." We have talked about this.',
  'Unit 6 reports a very loud noise at the donut shop. It is the donut shop. It is always the donut shop.',
  'Headquarters reminds all units that the suggestion box is a box, not a policy.',
  'All units, the vending machine is not accepting coins. Repeat, not accepting coins. Previous message withdrawn.',
  'Reminder from HR: you are allowed to feel your feelings between the hours of two and two-fifteen.',
  'Dispatch has a lovely new chair. The chair squeaks. Please enjoy this broadcast.',
  'All units be advised, mandatory team building tonight. Bring a friend. Do not bring a friend.',
  'The department wishes to remind you that the slogan is "To Protect and Pause." Please pause responsibly.',
  'Unit 3, please stop asking dispatch for a raise over the radio. Raise requests go through the form.',
  'All units, reminder: shift change is when the shift changes. We are not offering clarification.',
  'Be advised, the new guidelines document is the old guidelines document, with a nicer cover.',
  'Dispatch to all units: today\'s password is "password." Please change it. Please do not change it.',
  'Units, there is a charity bake sale. There is also a charity bake sale scandal. Details at noon.',
  'Headquarters confirms the building is not haunted. The building is, however, very old.',
  'All units, the lieutenant would like to remind you he is available for questions. He is not.',
  'Unit 5, your plant is dying. Please advise.',
];

/** The seconds between banter lines: a window each, with the line landing somewhere inside it. */
export const BANTER_EVERY = 95;

/**
 * Banter for a clock reading, or null. A line is due once per window, at a seeded moment inside
 * it (never in the first 25 seconds); `t` and `dt` are the shift clock and the tick length.
 */
export function banterLine(seed: number, t: number, dt: number): string | null {
  const n = Math.floor(t / BANTER_EVERY);
  const at = n * BANTER_EVERY + 25 + (hashSeed(`banter-at:${seed}:${n}`) % (BANTER_EVERY - 40));
  if (t < at || t - dt >= at) return null;
  return LINES[hashSeed(`banter:${seed}:${n}`) % LINES.length]!;
}
