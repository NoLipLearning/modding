import type { Zone } from '@ci/shared';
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
    'Ow! You shot me! You shot me in the leg!',
    'Aah, God! Oh, God!',
    "What'd you do that for? What'd you do that for?",
    'My knee! Oh God, my knee!',
  ],
  arm: [
    'Aah! My arm!',
    'Ow! Jesus! Ow!',
    'AAGH! You shot me!',
    'Ow! Ow! Okay! Okay!',
    "My hand! That's my hand!",
  ],
  torso: [
    'Aah! Aah, God!',
    'Oh God. Oh God. Oh God.',
    "AAGH! I'm shot! I'm shot!",
    "Ow. Ow. Oh, that's bad.",
    "I'm bleeding. I'm bleeding, man, I'm bleeding.",
    'Wait. Wait, wait. Wait.',
  ],
  head: [
    'Aah! Aah!',
    'AAH! My ear!',
    'My face! My face!',
    'Ow! What the hell!',
    "I can't hear! I can't hear anything!",
  ],
};

/** Punched by the officer. */
export const HIT_LINES = [
  'Ow! My face!',
  'Okay! Okay!',
  'You hit me! He hit me!',
  'Ow, my nose! Is it bleeding?',
  'What the hell, man!',
  'Ow! Stop! Stop!',
  "My tooth. I think that's my tooth.",
  'Okay, okay, okay!',
  "I wasn't even doing anything!",
  'Ow! Can you do that?',
  "Don't hit me! Don't hit me!",
];

/** The short grunt when a second punch lands before he can find words. */
export const GRUNTS = [
  'Ugh!',
  'Oof!',
  'Ow, my teeth!',
  'Agh!',
  'Gah!',
  'Ow! Ow!',
  'My ribs!',
  'Not the face! Not the face!',
];

/** Fifty thousand volts. In order, so no dice are spent. Every other one is just a scream. */
export const TASE_SCREAMS = [
  'AAAAGH! TURN IT OFF! TURN IT OFF!',
  'AAAAAGH!',
  'GAAAH! MY TEETH! MY TEETH!',
  'AAAGH! STOP! STOP! STOP!',
  'AAAH! MOM! MOM!',
  'OKAY! OKAY! OKAY!',
  "GAAAH! I'M NOT MOVING! I'M NOT MOVING!",
  "AAAH! I'M DONE! I'M DONE!",
  'NOT THE NIPPLES! NOT THE NIPPLES!',
  'AAAGH! PLEASE! PLEASE!',
  'AAAH! TAKE IT OUT! TAKE IT OUT!',
  'OW! OW! OW! OW!',
  "GAAAH! I'LL SIGN IT! I'LL SIGN IT!",
  'AAAH! NOT AGAIN! NOT AGAIN!',
  'AAAGH! I PEED! OH MY GOD, I PEED!',
  'AAAH! WHY? WHY?',
];

/** Pepper spray. */
export const SPRAY_LINES = [
  'Aah! My eyes! My eyes!',
  'Okay! Okay, stop! I give up!',
  "What is that? What is that? I can't see!",
  'Aah, it burns! It burns!',
  "I can't breathe! I can't breathe!",
  'Water! Get me some water!',
  "It's in my mouth! Aah, it's in my mouth!",
  'I was leaving! I was leaving!',
  "Okay. Okay. I'm done.",
];

/** Fighting to get back up. */
export const STRUGGLE_LINES = [
  'Get off me!',
  "I didn't do nothing!",
  "No! No! I'm not going!",
  "You can't do this!",
  'Get your hands off me!',
  "I'm getting up! I'm getting up!",
  "I'm not resisting! I'm not resisting!",
  'Let go! Let go of me!',
  'What did I do? What did I do?',
  'Somebody film this! Somebody film this!',
  'Get off! I got kids, man!',
];

/** An officer is on his back with the cuffs out. */
export const PINNED_LINES = [
  "You're hurting me!",
  "I can't breathe, man!",
  'Get off my back!',
  'Ow! My arm!',
  'Ow, my shoulder! My shoulder!',
  'Your knee! Get your knee off!',
  "I'm not resisting!",
  'Ow, ow, ow, ow!',
  "They're too tight! They're too tight!",
  "Okay! I'm not moving! I'm not moving!",
];

export const GIVE_UP_LINES = [
  "Okay! Okay! I'm done!",
  "Alright! Alright! I'm not fighting you!",
  'Okay, you got me. You got me.',
  "I'm done. I'm done. I'm tired, man.",
  'Okay, I quit! I quit!',
];

/** A gunman who took a round in a shootout. */
export const SHOOTER_HIT = [
  "I'm hit!",
  'Agh! He got me!',
  "Aah! I'm shot! I'm shot!",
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

/** One from a list with no dice spent: the same tick gives the same yelp on every machine. */
export function yelp(world: World, list: readonly string[], salt = 0): string {
  return list[(world.tick * 7 + salt) % list.length]!;
}
