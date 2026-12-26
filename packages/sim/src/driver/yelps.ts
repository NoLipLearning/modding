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
    'Aah! My leg! My leg!',
    'Ow! You shot me! You shot me in the leg!',
    'Aah, God! Oh, God!',
    "What'd you do that for? What'd you do that for?",
    'My knee! Oh God, my knee!',
  ],
  arm: [
    'Aah! My arm!',
    'Ow! Jesus! Ow!',
    'Aah! You shot me!',
    'Ow! Ow! Okay! Okay!',
    "My hand! That's my hand!",
  ],
  torso: [
    'Aah! Aah, God!',
    'Oh God. Oh God. Oh God.',
    "Aah! I'm shot! I'm shot!",
    "Ow. Ow. Oh, that's bad.",
    "I'm bleeding. I'm bleeding, man, I'm bleeding.",
    'Wait. Wait, wait. Wait.',
  ],
  head: [
    'Aah! Aah!',
    'Aah! My ear!',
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
  'Aah! Turn it off! Turn it off!',
  'Aah! Aah! Aah!',
  'Aah! My teeth! My teeth!',
  'Aah! Stop! Stop! Stop!',
  'Aah! Mom! Mom!',
  'Okay! Okay! Okay!',
  "Aah! I'm not moving! I'm not moving!",
  "Aah! I'm done! I'm done!",
  'Not the nipples! Not the nipples!',
  'Aah! Please! Please!',
  'Aah! Take it out! Take it out!',
  'Ow! Ow! Ow! Ow!',
  "Aah! I'll sign it! I'll sign it!",
  'Aah! Fuck! Not again! Not again!',
  'Aah! I peed! Oh my God, I peed!',
  'Aah! Why? Why?',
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

/** A gunman who sees there are police on two sides of him. */
export const SHOOTER_FLANKED = [
  "They're on both sides!",
  "There's another one! Behind us!",
  'They got around us!',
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
  ...SHOOTER_FLANKED,
];

/**
 * What this person yells in this call (`pain` in the incident), or the shared lines. Picking from
 * either costs the same dice. `who` is a bystander's id; without it, the suspect whose turn it is.
 */
export function painOf(world: World, kind: PainKind, shared: readonly string[], who?: string) {
  const id = who ?? (world.si ? `extra${world.si}` : 'driver');
  const pain = world.incident.pain;
  const type = id === 'driver' ? pain?.[`type:${world.driver.personality?.id}`] : undefined;
  return type?.[kind] ?? pain?.[id]?.[kind] ?? shared;
}

/** One from a list with no dice spent: the same tick gives the same yelp on every machine. */
export function yelp(world: World, list: readonly string[], salt = 0): string {
  return list[(world.tick * 7 + salt) % list.length]!;
}
