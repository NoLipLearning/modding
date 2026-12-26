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
  | 'crashed'
  | 'hider1'
  | 'hider2'
  | 'rammer1'
  | 'rammer2'
  | 'polite1'
  | 'polite2'
  | 'lawn1'
  | 'lawn2'
  | 'lot1'
  | 'lot2'
  | 'wrong1'
  | 'wrong2';
/** What each unit says at each point of the chase ({street}, {way}, {what} are filled in). */
export const PURSUIT_LINES: Record<Cue, Record<string, string[]>> = {
  coming: {
    'Unit 14': ["All units, we're still behind {what}. He's coming into town on {street}."],
    'Unit 7': ["Seven, he's coming into town on {street}! He is flying! Oh my God!"],
    'Unit 9': ["Unit 9, sorry, we're still on him. He's coming in on {street}. Sorry."],
    'Unit 22': ['Twenty-two, still with him. Coming in on {street}. Hang on, I got something in my mouth.'],
  },
  wait: {
    'Unit 14': ["He's all over the road. Somebody get in front of him or something."],
    'Unit 7': ['He just took out a trash can! He took out two trash cans!'],
    'Unit 9': ["He ran another red light. I stopped for it. I'm catching up."],
    'Unit 22': ["He's not stopping. No, I'm good, I'm behind him."],
  },
  enter: {
    'Unit 14': ["{way} on {street}, he's coming to you!"],
    'Unit 7': ["He's in town! {way} on {street}! Go, go!"],
    'Unit 9': ["We're {way} on {street} now. Is that right? Yeah."],
    'Unit 22': ['{way} on {street}.'],
  },
  turn: {
    'Unit 14': ["He's turning! {way} on {street}!"],
    'Unit 7': ['He turned, he turned! {way} on {street}!'],
    'Unit 9': ["He turned. {way} on {street}. He didn't signal."],
    'Unit 22': ['{way} on {street} now. Shit, my drink.'],
  },
  ten: {
    'Unit 14': ["Ten seconds. He's not slowing down."],
  },
  seven: {
    'Unit 7': ["Seven, who's braking? Quit braking in front of me!"],
    'Unit 9': ['Unit 9, was that me? I think that was me braking.'],
    'Unit 22': ["Who's braking? Quit braking."],
  },
  three: {
    'Unit 14': ['Three!'],
  },
  spiked: {
    'Unit 14': ["He hit it! He hit it, he's on the rims!"],
    'Unit 7': ["His tires are gone! You got him! You got all of 'em!"],
  },
  missed: {
    'Unit 14': ["He's past you. He's, oh. Oh no."],
  },
  crashed: {
    'Unit 14': [
      "He's hit {name}. He's inside {name}.",
      "He stopped. He's in {name}. The car's in {name}.",
      "Okay, he's hit {name}. Can we get fire over here?",
    ],
  },
  hider1: {
    'Unit 14': ["Where'd he go? Did anybody see him turn?", "I lost him. How'd I lose him? It's one road."],
  },
  hider2: {
    'Unit 14': ['He was parked! He was just parked there!', "He's behind us. He's been behind us."],
  },
  rammer1: {
    'Unit 14': ["He's stopping. Okay. Good. He's giving up.", 'He stopped. Finally. I got this one.'],
  },
  rammer2: {
    'Unit 14': ['He hit me! He backed up and hit me!', 'Ow. That was my knee. He got my knee.'],
  },
  polite1: {
    'Unit 14': [
      "He's stopped at the intersection. He's got his blinker on.",
      "Hang on. He's letting somebody go.",
    ],
  },
  polite2: {
    'Unit 14': ['He signaled left and went straight.', "Okay, he's going again. Nice stop, though."],
  },
  lawn1: {
    'Unit 14': ["He's on the grass! He's on somebody's grass!", "He's on the lawn. I'm going on the lawn."],
  },
  lawn2: {
    'Unit 14': ["Somebody's gonna be pissed about that lawn.", "That wasn't us. Put down that was him."],
  },
  lot1: {
    'Unit 14': [
      "He's cutting through! That's not a road!",
      "He's pulled in. Is he parking? He's not parking.",
    ],
  },
  lot2: {
    'Unit 14': [
      "He's back on the road. That didn't even save him any time.",
      'There was a sign. He did not read the sign.',
    ],
  },
  wrong1: {
    'Unit 14': [
      "Wrong side! He's on the wrong side!",
      "He's in the other lane. I'm not going in the other lane.",
    ],
  },
  wrong2: {
    'Unit 14': ["Okay, he's back on our side.", 'Did you see that? I closed my eyes.'],
  },
  stopped: {
    'Unit 14': ["He's stopped. We got him. Put down that Fourteen got him."],
    'Unit 7': ["He's stopped! Seven's got him! No, that was us, that was Seven!"],
    'Unit 9': ["He stopped. Was that us? I don't think that was us."],
    'Unit 22': ["He's stopped. Give me a second, I'm coming."],
  },
};
