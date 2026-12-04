import type { Incident } from '@ci/shared';
import { hashSeed } from './modifiers';

/**
 * A laugh in every shift (plan W6). Each call is tagged dry, wry or loud; the shift picker makes
 * sure a loud one comes among the first two calls and never puts two dry ones back to back. And
 * between calls, when the radio has been quiet a while, it fills the silence with other units'
 * ridiculous calls and department notices.
 */
export type Tone = 'dry' | 'wry' | 'loud';

/** Calls not listed are wry. Story cases are all loud. */
const TONES: Record<string, Tone> = {
  'park-streaker': 'loud',
  'gamer-welfare': 'loud',
  'drunk-disorderly': 'loud',
  'hedge-feud': 'loud',
  'noise-complaint': 'loud',
  'pump-dispute': 'loud',
  'motel-noise': 'loud',
  'report-an-officer': 'loud',
  'grill-incident': 'loud',
  'bake-sale': 'loud',
  'flamingo-violation': 'loud',
  'end-of-the-pier': 'dry',
  'domestic-3b': 'dry',
  'person-in-crisis': 'dry',
  'barricaded-man': 'dry',
  'gas-station-armed': 'dry',
};

export function toneOf(inc: Pick<Incident, 'id'> & { case?: unknown }): Tone {
  return TONES[inc.id] ?? (inc.case ? 'loud' : 'wry');
}

/**
 * Narrows the options for the next call by tone: the second call is loud when the first was not,
 * and never dry after dry. Leaves the options alone when nothing would be left.
 */
export function toneOptions<T extends { inc: Incident }>(earlier: readonly Tone[], options: T[]): T[] {
  let pool = options;
  if (earlier.length === 1 && earlier[0] !== 'loud') {
    const loud = pool.filter((o) => toneOf(o.inc) === 'loud');
    if (loud.length) pool = loud;
  }
  if (earlier.at(-1) === 'dry') {
    const notDry = pool.filter((o) => toneOf(o.inc) !== 'dry');
    if (notDry.length) pool = notDry;
  }
  return pool;
}

/** Seconds of radio silence on patrol before a filler line plays. */
export const FILL_AFTER = 25;

/** Other units' calls and department notices, for the quiet drives. Each heard once per shift. */
export const FILL_LINES: readonly string[] = [
  'Unit 7, man reports his neighbor is "looking at him too normally." Handle with sensitivity.',
  'Unit 3, a goose is directing traffic at Fifth and Main. Do not engage the goose.',
  'Unit 9, caller says someone stole his identity. He would like it returned, but only the good parts.',
  'Unit 5, a man is selling "police-grade" sunglasses outside the station. They are ours. Get them back.',
  'Unit 2, the ice cream truck is playing its song backwards. Caller is scared. So are we.',
  'Unit 11, a woman reports her husband has been "in the garage for six years." Welfare check, low priority.',
  'Unit 6, caller wants to report that he is fine. He wanted someone to know.',
  'Unit 4, a man is dressed as a police officer at the mall. Determine if he is better at it than you.',
  'Unit 8, a child has sold lemonade without a permit. Please, for the love of God, do nothing.',
  'Unit 3, update on the goose. The goose has a partner now.',
  'Unit 7, caller says the moon is "too close tonight." Please confirm the moon is where we left it.',
  'Unit 10, the mayor locked his keys in his car. Again. Bring the long stick.',
  "Unit 5, a man at the laundromat is folding other people's laundry. Very well. Caller is torn.",
  'Unit 2, reports of a suspicious man in a trench coat. It is three kids. Bring juice boxes.',
  'Unit 9, a raccoon has stolen a phone and is, quote, "posting." Retrieve the phone. Ignore the posts.',
  'Unit 6, a jogger reports being followed by a slower jogger. Stand by.',
  'Unit 4, the bowling alley says a man has been on lane three since Tuesday. He is winning.',
  'Unit 11, a caller asks if it is illegal to be this tired. It is not. Advise him to hydrate.',
  "Unit 8, a lawn gnome has been placed on the chief's lawn. A threat assessment is under way.",
  'Unit 3, a wedding party is blocking the road. The bride says she has right of way. She does not. Good luck.',
  'Unit 7, a man insists the parking meter "started it." Take a statement from the meter.',
  'Unit 10, the library reports a book returned forty years late. The fine is now a house.',
  'Unit 2, a mime is refusing to answer questions. Note it as cooperative.',
  'Unit 5, caller says her cat called 911. Please speak to the cat. Gently.',
  'All units, Unit 14 is requesting a snack run. Unit 14 is denied. Unit 14 is going anyway.',
  'All units, the department softball team lost again. Morale has been reassigned.',
  'All units, the evidence room scale is broken. All weights are now "a lot."',
  'All units, someone set the station microwave to "lieutenant." Nobody knows what it does.',
  'All units, the K-9 is off duty. He has asked not to be called a good boy until Monday.',
  'All units, the new radios arrive tomorrow. This radio would like you to know it heard that.',
  'All units, the chief has gone viral again. Do not watch it. Everyone has watched it.',
  'All units, if you took the patrol car with the cup holder, bring it back. It has the cup holder.',
  'Unit 12, Sergeant Dozer asks if you are lost. He says he is asking for a friend. He has no friends.',
  'Unit 12, reminder that the speed limit applies to you. Spiritually.',
  'Unit 12, the lights are not a horn. Please stop honking with the lights.',
  'Unit 12, your mom called the non-emergency line. She says you looked thin on the news.',
];

/** The k-th filler line of a shift: every line once before any repeats, in a seeded order. */
export function fillLine(seed: number, k: number): string {
  const n = FILL_LINES.length;
  const start = hashSeed(`fill:${seed}`) % n;
  // A step that shares no factor with n visits every line once per round.
  let step = 1 + (hashSeed(`fill-step:${seed}`) % (n - 1));
  while (gcd(step, n) !== 1) step = (step % (n - 1)) + 1;
  return FILL_LINES[(start + k * step) % n]!;
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
