import type { Zone } from '@ci/shared';
import type { World } from '../types';

/**
 * Yelps and screams, by what just happened to the person. Kept short: they are shouted, and they
 * cut across whatever was being said. Every list has enough takes that a shift doesn't repeat one.
 */

/** A bullet that didn't kill, by where it landed. */
export const SHOT_YELPS: Record<Zone, string[]> = {
  leg: [
    'Aah! My leg!',
    'AAGH! My knee! I NEED that!',
    'OW! You shot my leg! I walk on that!',
    "GAAH! That's my good leg! They're both my good leg!",
    'YEEOW! Right in the hamstring!',
    'AAH! I had a 5K on Saturday!',
  ],
  arm: [
    'Aah!',
    "OW! That's my texting hand!",
    'GAH! My arm! I wave with that!',
    'AAGH! You winged me! Who trained you?!',
    'YOW! Okay! That one counted!',
  ],
  torso: [
    'Aah!',
    "HURK! Oh, that's... that's inside me!",
    "OOF! That's supposed to stay IN there!",
    'AAAGH! I felt that in my ancestors!',
    "GAH! Is that mine? That's a lot of mine!",
    'OW! OW! Okay, that is a bullet!',
  ],
  head: [
    'Aah!',
    'AAH! My ear! I had two of those!',
    'GAH! You parted my hair!',
    'OW! That was my FACE!',
    "AAGH! I'm still talking! How am I still talking?!",
  ],
};

/** Punched by the officer. */
export const HIT_LINES = [
  'Ow! My face!',
  'Okay! Okay!',
  "You hit me! That's on camera!",
  'Ugh...',
  'OOF! My nose! I just paid that off!',
  "AGH! That's my modeling career!",
  'OW! Is that legal?! That felt illegal!',
  'HNGH! Okay. Good one. Good one.',
  'My tooth! Somebody find my tooth!',
  "GAH! I'm telling the internet!",
  'OOF! My mom hits harder! She does! It was a problem!',
];

/** The short grunt when a second punch lands before he can find words. */
export const GRUNTS = ['Ugh!', 'Oof!', 'My teeth!', 'Hurk!', 'Gah!', 'Nnngh!', 'My ribs!', 'Not the face!'];

/** Fifty thousand volts. In order, so no dice are spent. */
export const TASE_SCREAMS = [
  'AAAAAGH! TURN IT OFF! TURN IT OFF!',
  'HNNNNGGGG! I CAN TASTE BATTERIES!',
  'MOMMAAAA!',
  "GAAAAH! I'M A GOOD BOY! I'M A GOOD BOY!",
  'NOT THE NIPPLES! NOT THE NIPPLES!',
  'AAAGH! I SEE GRANDMA! SHE LOOKS MAD!',
  "YEEEOOOW! I'LL PAY THE TICKET! I'LL PAY IT!",
  'HHHHNNNG! MY FILLINGS! MY FILLINGS!',
  'AAAAH! I CAN HEAR COLORS!',
  'BZZZAAAGH! I PEED! I PEED A LITTLE!',
  "GAAAH! I'M SORRY FOR EVERYTHING! EVEN THE STUFF YOU DON'T KNOW!",
  "YAAAAGH! MY PACEMAKER'S A KNOCKOFF!",
  'NNNNGGGH! TELL MY WIFE... NOTHING! TELL HER NOTHING!',
  'EEEEEAAAGH! THIS IS WORSE THAN THE DMV!',
  'AAAAGH! WHY DOES IT TASTE LIKE PENNIES?!',
  'GYAAAH! I TAKE IT BACK! I TAKE IT ALL BACK!',
];

/** Pepper spray. */
export const SPRAY_LINES = [
  'AAAH! My eyes! My EYES!',
  '*coughing* Okay! Okay! Stop! I give up!',
  "*gagging* What is that?! I can't see!",
  "AAAGH! It's in my mouth! Why is it spicy?!",
  '*wheezing* I can taste the color orange!',
  'MY EYES! I just got Lasik! That was two grand!',
  '*coughing* Is this... is this the MILD one?!',
  "GAAAH! I'm crying! I'm not sad! I'm just crying!",
  '*gagging* You seasoned me! You SEASONED me!',
];

/** Fighting to get back up. */
export const STRUGGLE_LINES = [
  'Get off me!',
  "I didn't do nothing!",
  "Nah! Nah! I'm not going!",
  "You can't do this to me!",
  'Get your hands off me!',
  "I'm getting up! I'm getting up!",
  'I know my rights! Most of them!',
  "Let go! I've got a thing tomorrow!",
  "My cousin's a lawyer! He's in jail, but still!",
  "You're wrinkling my court shirt!",
  'This is a misunderstanding with LEGS!',
];

/** An officer is on his back with the cuffs out. */
export const PINNED_LINES = [
  "You're hurting me!",
  "I can't breathe, man!",
  'Get off my back!',
  'Ow! My arm!',
  "Ow! That's my bad shoulder! They're both my bad shoulder!",
  'Your knee! Your knee is on my everything!',
  "I'm complying! This is what complying looks like!",
  'Ow ow ow! I bruise like a peach!',
  'Not so tight! I have delicate wrists!',
  'Hey! Buy me dinner first!',
];

export const GIVE_UP_LINES = [
  "Okay! Okay! I'm done!",
  'Alright! Alright! I give up!',
  "Okay! You win! I'm tired and I'm sad!",
  "I surrender! I skipped leg day! I can't do this!",
  "Done! I'm done! Tell my mom I tried!",
];

/** A gunman who took a round in a shootout. */
export const SHOOTER_HIT = [
  "I'm hit!",
  'Agh! He got me!',
  'GAH! He shot me! Cops can DO that?!',
  "OW! Right in the vest I didn't wear!",
  "AAGH! That's coming out of somebody's cut!",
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
