/** Who is in a pursuit and what they say on the radio (see `pursuit.ts`). */

/** A whole number from a seed and a salt, the same every time (the pursuit's own dice). */
export function pick(seed: number, salt: number, n: number): number {
  let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

/** What is being chased, and its paint. */
export const RUNNERS: readonly { what: string; color: number }[] = [
  { what: 'a stolen ice cream van', color: 0xf4e9d2 },
  { what: 'a stolen hearse', color: 0x1c1c22 },
  { what: 'a driving school car', color: 0xf2c230 },
  { what: 'a stolen mobility shop van', color: 0x4fa3d8 },
  { what: 'a pizza delivery car with no pizza in it', color: 0xd8402e },
  { what: "the mayor's car", color: 0x23324a },
];

/** What a pursuit with this seed is chasing. */
export const runnerFor = (seed: number) => RUNNERS[pick(seed, 1, RUNNERS.length)]!;

/** The units in the chase. Unit 14 always leads; one or two of the others tag along. */
export const CHASE_CAST = ['Unit 14', 'Unit 7', 'Unit 9', 'Unit 22'] as const;
export type Cue =
  | 'coming'
  | 'wait'
  | 'enter'
  | 'turn'
  | 'ten'
  | 'seven'
  | 'three'
  | 'spiked'
  | 'missed'
  | 'stopped'
  | 'crashed';
/** What each unit says at each point of the chase ({street}, {way}, {what} are filled in). */
export const PURSUIT_LINES: Record<Cue, Record<string, string[]>> = {
  coming: {
    'Unit 14': ['All units, we are still behind {what}. He is coming into town on {street}.'],
    'Unit 7': ['And they are heading into town on {street}! What a pace from {what}!'],
    'Unit 9': ['Sorry, Unit 9, we are still behind him. He is coming in on {street}. Sorry.'],
    'Unit 22': ['Unit 22, still with him. Coming in on {street}. Hold on, I am eating.'],
  },
  wait: {
    'Unit 14': ['He is all over the road. Somebody stop this man before I have to do paperwork.'],
    'Unit 7': ['He takes the bend wide, oh, and the bin goes flying! Tremendous scenes.'],
    'Unit 9': ['He ran another red light. I stopped for it. Sorry. I am catching up.'],
    'Unit 22': ['He is not stopping. Neither am I. These are very good fries.'],
  },
  enter: {
    'Unit 14': ['{way} on {street}, coming to you!'],
    'Unit 7': ['And they are into town! {way} on {street}!'],
    'Unit 9': ['We are {way} on {street} now. Sorry about the noise.'],
    'Unit 22': ['{way} on {street}.'],
  },
  turn: {
    'Unit 14': ['He is turning! {way} on {street}!'],
    'Unit 7': ['A hard turn, and now it is {way} on {street}!'],
    'Unit 9': ['He turned. {way} on {street}. I indicated.'],
    'Unit 22': ['{way} on {street} now. Dropped my drink.'],
  },
  ten: { 'Unit 14': ['Ten seconds. He is not slowing down.'] },
  seven: {
    'Unit 7': ['Seven, stop braking, you are in my way.'],
    'Unit 9': ['Seven. Sorry, was that me braking?'],
    'Unit 22': ['Seven. Who is braking? Stop braking.'],
  },
  three: { 'Unit 14': ['Three!'] },
  spiked: {
    'Unit 14': ['He hit it! He is on the rims!'],
    'Unit 7': ['Oh, the tyres are gone! The tyres are gone!'],
  },
  missed: { 'Unit 14': ["He's past you. He's, oh. Oh no."] },
  crashed: {
    'Unit 14': [
      "He's hit {name}. Repeat, he is inside {name}.",
      'Vehicle has stopped. {name} stopped it.',
      'And he has parked. In {name}.',
    ],
  },
  stopped: {
    'Unit 14': ['Vehicle is stopped. Unit 14 stopped him. Put that in the log.'],
    'Unit 7': ['And it is all over! What a finish from Unit 7.'],
    'Unit 9': ['He has stopped. I think that was us. Sorry, was that us?'],
    'Unit 22': ['He is stopped. I am going to finish this first.'],
  },
};
