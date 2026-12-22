import type { TimeOfDay } from '@ci/shared';
import { hashSeed } from './modifiers';

/**
 * Idle dispatch chatter for the quiet minutes of a Patrol Shift. Pure: which line, and when, is a
 * function of the shift's seed and its clock alone, so it needs no saved state and every peer
 * hears the same thing. It never touches the shift's random stream.
 */
export const BANTER_LINES: readonly string[] = [
  'All units, Paid Leave PD reminds you that paid leave is a benefit, not a goal. It is a very nice benefit.',
  'Be advised, the paid leave waitlist is now three weeks. Please schedule your incidents accordingly.',
  'Attention all units: the chief will hold a press conference this afternoon to announce a press conference.',
  "Be advised, last week's body camera footage has been lost. Not lost lost. Department lost.",
  'Unit 4 reports the radar gun is reading "lol." Please return it to the evidence locker, where it was found.',
  'Dispatch to all units: the K-9 has bitten his handler again. Both are now on paid leave.',
  'Reminder: the new cruisers have arrived. They are the old cruisers. We washed them.',
  'All units, the department has purchased a tank. Nobody knows why. Please do not ask the tank.',
  'Be advised, city council approved our budget increase. All of it is earmarked for a second tank.',
  'Headquarters reminds all units to switch on your body camera, or at least look like you meant to.',
  'All units, a citizen called in to compliment an officer. We are tracing the call.',
  'Unit 8, the community outreach barbecue is at noon. Bring the good tongs. Not the evidence tongs.',
  'Dispatch notes the coffee machine has been upgraded to "acceptable." Morale is up four percent.',
  'All units, the de-escalation workshop is cancelled due to a fight about the de-escalation workshop.',
  'Be advised, the new slogan "Well, We Showed Up" tested very well with a focus group of us.',
  'Reminder: there is no quota. Please meet the quota that does not exist by Friday.',
  'All units, a man at the front desk would like to report a crime. Please, somebody, take this one.',
  'Headquarters reminds all units that the evidence room is not a snack room. The donuts in bag 114 are evidence.',
  'Unit 2, your cruiser was towed from the no-parking zone in front of the station. By us.',
  'All units, the sergeant would like his chair back. He knows it was you. He does not know which you.',
  'Be advised, the drone program is suspended after the drone was arrested for trespassing.',
  'Dispatch reminds all units: "I smelled something" is not probable cause for the food truck.',
  'All units, the press office asks that you stop calling it "an oopsie" on camera.',
  'The department psychologist is in today. She has asked to be left alone.',
  'Unit 11, a mom called. Not your mom. A mom. She says you were rude.',
  'All units, internal affairs is holding a bake sale. Everything is free. Nobody is going.',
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
  'All units, a caller reports the Earth is flat. Nearest unit, please go and check the edge.',
  'Nine callers say Epstein did not kill himself. Dispatch agrees. Dispatch also needs the line free.',
  'Unit 7, the birds on the wire are birds. We asked. Please come down.',
  'All units, caller says they know who killed Epstein. Caller will only talk to the dog.',
  'Unit 4, that body in the river was a mannequin. The other one was not. Go back.',
  'All units, stop telling prisoners they are going to get Epsteined. We got another letter.',
  'Be advised, somebody wrote "they are coming" in the holding cell. It was empty all week.',
  'Unit 9, caller says her husband was swapped. She wants to keep the new one.',
  'All units, there are lights over the water tower again. Nobody shoot at them this time.',
  'Unit 2, the man on the roof says the Earth is flat. Please talk him down before he checks.',
  'All units, somebody is putting foil on the cruisers. The radios sound great. Leave it for now.',
];

/** Lines that only fit a crew: two or more officers on the shift (plan O9). */
export const CREW_LINES: readonly string[] = [
  'All units, reminder: riding two to a car is a partnership, not a hostage situation. Please stop telling dispatch otherwise.',
  'Be advised, carpooling to calls saves the department eleven dollars a year. Thank you for your sacrifice.',
  'Dispatch reminds partnered units that the passenger does not control the radio. The passenger knows what they did.',
  'All units, the buddy system is back. Please pick a buddy. Please do not pick dispatch.',
  'Units on this shift, HR asks that you settle seating disputes with a coin toss, not a foot pursuit.',
  'Be advised, one of you has been eating in the cruiser. Dispatch can hear it over the radio. Dispatch is hungry.',
  'All units, friendly fire is still on. It was never off. Please stop asking if it is off.',
  'Reminder to partnered units: "I thought you had it" is not a tactic. It is a training video.',
  'Dispatch to the whole crew: whoever keeps keying up just to breathe, we know it is you. All of you.',
  'All units, the department reminds you that blaming your partner is not in the report template. Yet.',
];

/** The seconds between banter lines: a window each, with the line landing somewhere inside it. */
export const BANTER_EVERY = 150;

/**
 * Banter for a clock reading, or null. A line is due once per window, at a seeded moment inside
 * it (never in the first 25 seconds); `t` and `dt` are the shift clock and the tick length.
 */
export function banterLine(
  seed: number,
  t: number,
  dt: number,
  time: TimeOfDay = 'night',
  crew = 1,
): string | null {
  const n = Math.floor(t / BANTER_EVERY);
  const at = n * BANTER_EVERY + 25 + (hashSeed(`banter-at:${seed}:${n}`) % (BANTER_EVERY - 40));
  if (t < at || t - dt >= at) return null;
  // With a crew, about one window in three goes to a line about working together.
  if (crew >= 2 && hashSeed(`banter-crew:${seed}:${n}`) % 3 === 0)
    return CREW_LINES[hashSeed(`banter:${seed}:${n}`) % CREW_LINES.length]!;
  const lines = time === 'night' ? BANTER_LINES : DAYTIME_LINES;
  return lines[hashSeed(`banter:${seed}:${n}`) % lines.length]!;
}

/** A line that names the night ("tonight", "last night") only fits a night shift. */
export const saysNight = (line: string): boolean => /\btonight\b|\blast night\b|\bgood night\b/i.test(line);
const DAYTIME_LINES = BANTER_LINES.filter((l) => !saysNight(l));
