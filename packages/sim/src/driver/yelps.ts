import type { PainKind, Zone } from '@ci/shared';
import type { World } from '../types';

/**
 * Yelps and screams, by what just happened to the person. Mostly raw noise and plain panic, the
 * way people sound on real footage; a funny one only now and then. Kept short: they cut across
 * whatever was being said.
 */

/** A bullet that didn't kill, by where it landed. */
export const SHOT_YELPS: Record<Zone, string[]> = {
  leg: [
    'Aah! My leg!',
    'AAGH! My leg! My leg!',
    'OW! You shot me! You actually shot me!',
    'Ahh, God! God!',
    "AAH! Why?! Why'd you do that?!",
    'My knee! Oh God, my knee!',
  ],
  arm: [
    'Aah!',
    'OW! My arm! Jesus!',
    'AAGH! You shot me!',
    'Ow! Ow! Okay! Okay!',
    "GAH! That's my hand! That's my hand!",
  ],
  torso: [
    'Aah!',
    'Hhh... oh God. Oh God.',
    "AAGH! I'm shot! I'm shot!",
    "Ow. Ow. Oh, that's bad.",
    "I'm bleeding! I'm bleeding, man!",
    'Hurk... wait. Wait. Wait.',
  ],
  head: [
    'Aah!',
    'AAH! My ear!',
    'GAH! My face! My face!',
    'Ow! What the hell?!',
    "AAGH! I can't hear! I can't hear!",
  ],
};

/** Punched by the officer. */
export const HIT_LINES = [
  'Ow! My face!',
  'Okay! Okay!',
  "You hit me! That's on camera!",
  'Ugh...',
  'OW! My nose!',
  'Agh! What the hell, man?!',
  'Ow! Stop! Stop!',
  'You broke my tooth! You broke my damn tooth!',
  'Okay, okay, okay!',
  "Hey! I wasn't even doing anything!",
  'Ow! Is that legal?!',
];

/** The short grunt when a second punch lands before he can find words. */
export const GRUNTS = ['Ugh!', 'Oof!', 'My teeth!', 'Hurk!', 'Gah!', 'Nnngh!', 'My ribs!', 'Not the face!'];

/** Fifty thousand volts. In order, so no dice are spent. Every other one is just a scream. */
export const TASE_SCREAMS = [
  'AAAAAGH! TURN IT OFF! TURN IT OFF!',
  'AAAAAAAAAGH!',
  'HNNNNGGGG! I CAN TASTE BATTERIES!',
  'NNNNNGGGGHHH! STOP! STOP!',
  'MOMMAAAA!',
  'OKAY! OKAY! OKAAAAY!',
  "GAAAAH! I'M BEING GOOD! I'M BEING GOOD!",
  "AAAH! I'M DONE! I'M DONE!",
  'NOT THE NIPPLES! NOT THE NIPPLES!',
  'GAAAAH! PLEASE! PLEASE!',
  'AAAGH! I SEE GRANDMA! SHE LOOKS MAD!',
  'OW OW OW OW OW!',
  "YEEEOOOW! I'LL PAY THE TICKET! I'LL PAY IT!",
  'AAAAH! NOT AGAIN! NOT AGAIN!',
  'AAAAGH! I PEED! I PEED!',
  'HHHHNNNG! MY FILLINGS!',
];

/** Pepper spray. */
export const SPRAY_LINES = [
  'AAAH! My eyes! My EYES!',
  '*coughing* Okay! Okay! Stop! I give up!',
  "*gagging* What is that?! I can't see!",
  'AAAGH! It burns! It burns!',
  "*coughing* I can't breathe! I can't breathe!",
  'Ahh! Water! I need water!',
  "*gagging* It's in my mouth!",
  'GAAAH! Why?! I was leaving!',
  "*wheezing* Okay. Okay. I'm done.",
];

/** Fighting to get back up. */
export const STRUGGLE_LINES = [
  'Get off me!',
  "I didn't do nothing!",
  "Nah! Nah! I'm not going!",
  "You can't do this to me!",
  'Get your hands off me!',
  "I'm getting up! I'm getting up!",
  "I'm not resisting! I'm not resisting!",
  'Let go! Let go of me!',
  'What did I do?! What did I do?!',
  'I know my rights!',
  'Get off! I got kids, man!',
];

/** An officer is on his back with the cuffs out. */
export const PINNED_LINES = [
  "You're hurting me!",
  "I can't breathe, man!",
  'Get off my back!',
  'Ow! My arm!',
  'Ow! My shoulder! My shoulder!',
  'Your knee! Get your knee off!',
  "I'm not resisting!",
  'Ow ow ow ow!',
  "They're too tight! They're too tight!",
  "Okay! I'm not moving! I'm not moving!",
];

export const GIVE_UP_LINES = [
  "Okay! Okay! I'm done!",
  'Alright! Alright! I give up!',
  'Okay! You win! You win!',
  "I'm done. I'm done. I'm tired, man.",
  'Stop! I quit! I quit!',
];

/** A gunman who took a round in a shootout. */
export const SHOOTER_HIT = [
  "I'm hit!",
  'Agh! He got me!',
  "Ahh! I'm shot! I'm shot!",
  "He hit me! I'm bleeding!",
  'Agh! My side!',
];

/** Everything here that only happens when the player uses force, for the voice tool. */
export const YELP_LINES = [
  ...Object.values(SHOT_YELPS).flat(),
  ...HIT_LINES,
  ...GRUNTS,
  ...TASE_SCREAMS,
  ...SPRAY_LINES,
  ...STRUGGLE_LINES,
  ...PINNED_LINES,
  ...GIVE_UP_LINES,
  ...SHOOTER_HIT,
];

/**
 * What this person yells in this call (`pain` in the incident), or the shared lines. Picking from
 * either costs the same dice. `who` is a bystander's id; without it, the suspect whose turn it is.
 */
export function painOf(world: World, kind: PainKind, shared: readonly string[], who?: string) {
  const id = who ?? (world.si ? `extra${world.si}` : 'driver');
  return world.incident.pain?.[id]?.[kind] ?? shared;
}

/** One from a list with no dice spent: the same tick gives the same yelp on every machine. */
export function yelp(world: World, list: readonly string[], salt = 0): string {
  return list[(world.tick * 7 + salt) % list.length]!;
}
