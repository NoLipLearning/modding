/**
 * What the fire department yells. Each line belongs to one of them (`man`, the same number as in
 * `fireCrew.ts`), so each is one voice. They yell over each other: nobody waits for a turn.
 */
export type YellWhen =
  /** Piling out of the engine. */
  | 'arrive'
  /** Any time there is water in the air. */
  | 'work'
  /** It has just gone up again. */
  | 'flare'
  /** Hosed off their feet. */
  | 'hit'
  /** It is out, and only the captain has noticed. */
  | 'out'
  /** Somebody has breathed in. */
  | 'smoke'
  /** Packing up. */
  | 'pack'
  /** The engine is going without them. */
  | 'left';

export type Yell = { man: number; when: YellWhen; text: string };
const y = (man: number, when: YellWhen, ...texts: string[]): Yell[] =>
  texts.map((text) => ({ man, when, text }));

export const FIRE_YELLS: readonly Yell[] = [
  // The captain, on a megaphone, eight feet away from everybody.
  ...y(0, 'arrive', 'Go, go, go, go!', 'Everybody out! Everybody off the truck!'),
  ...y(
    0,
    'work',
    'The fire! Hit the fire!',
    'Left! Your left! No, your left!',
    'Why is he on the ground?',
    'Who is on that hose?',
    'More water! I want more water!',
  ),
  ...y(0, 'flare', 'What was in the bucket? What was in the bucket?'),
  ...y(
    0,
    'out',
    "It's out! It's out!",
    'Stop! Turn it off! It is out!',
    "Guys! There's no fire! There is no fire!",
  ),
  ...y(0, 'pack', 'Back on the truck! Move!', 'Great work. Nobody write anything down.'),
  // First hose.
  ...y(1, 'work', "I got it! I got it! I don't got it!", "I can't see shit!", 'Which one is the fire?'),
  ...y(1, 'out', "I'm still seeing orange!"),
  ...y(2, 'work', 'Hold it! Hold it down!', "It's pulling me! It's pulling me!", 'Aim lower!'),
  // Second hose.
  ...y(3, 'work', 'Get out of the way! Get out of the way!', 'Sorry! Sorry! Sorry!', 'Is it working?'),
  ...y(3, 'out', 'I am not stopping!'),
  ...y(4, 'work', "I'm right behind you!", 'Quit turning around!', 'My boots are full!'),
  // The loose one.
  ...y(
    5,
    'work',
    'Turn it off! Turn it off!',
    'Somebody grab my legs!',
    "I can't let go!",
    'Oh God, oh God, oh God!',
  ),
  ...y(5, 'pack', "I think I'm gonna be sick."),
  // Buckets.
  ...y(6, 'arrive', 'Where do we fill these?'),
  ...y(6, 'work', 'Bucket! Coming through! Bucket!', 'Behind you! Bucket!'),
  ...y(6, 'flare', 'That was not water!', 'Wrong bucket! Wrong bucket!'),
  ...y(7, 'work', 'Hot! Hot! Hot! Hot!', "There's a hole in mine!", 'Watch out! Watch out!'),
  ...y(7, 'flare', 'Dude!'),
  // The extinguisher.
  ...y(8, 'work', 'Pull the pin! I pulled the pin!', "It's in my mouth!", 'Is this one expired?'),
  // The one who has never seen a fire.
  ...y(9, 'arrive', "Holy shit, it's a fire!"),
  ...y(
    9,
    'work',
    'Fire! Fire! Fire!',
    "It's so hot! Why is it so hot?",
    "We're all gonna die!",
    'Somebody call the fire department!',
  ),
  ...y(9, 'left', 'Wait! Wait for me!', 'Hey! Hey! I live there!'),
  // The axe.
  ...y(10, 'work', "I'm going in!", 'Stand back! Stand back!', 'Almost through!'),
  ...y(10, 'out', "I'm not done!"),
  // The one who was still getting his boots on.
  ...y(11, 'arrive', 'Hold on! My boots!'),
  ...y(
    11,
    'work',
    'What do I do? What do I do?',
    "I'm here! I'm here! What do we got?",
    "It's Kevin's hose! Kevin has the hose!",
  ),
  // In the smoke they made.
  ...y(0, 'smoke', 'Who has the air? Does anybody have air?', "I can't see any of you!"),
  ...y(1, 'smoke', "It's in my lungs! It's in my lungs!"),
  ...y(3, 'smoke', 'Oh, that is nasty!'),
  ...y(4, 'smoke', 'My mask is in the truck!'),
  ...y(6, 'smoke', "I'm gonna throw up!"),
  ...y(8, 'smoke', 'I swallowed it! I swallowed some!'),
  ...y(9, 'smoke', 'Is this bad for you?', "I can't see! Am I dead?"),
  ...y(10, 'smoke', 'I quit smoking for this?'),
  ...y(11, 'smoke', 'Where did everybody go?'),
  ...y(2, 'hit', 'Gah! My eyes!'),
  ...y(4, 'hit', 'Who did that?'),
  ...y(8, 'hit', "I'm drowning!"),
  ...y(11, 'hit', 'What was that? What was that?'),
];

/**
 * What anybody else says, standing in it. A cough comes first, so these are what you get out between
 * two of them. Said by suspects and bystanders alike.
 */
export const SMOKE_LINES = [
  "It's going right in my mouth!",
  "It's in my eyes! It's in my eyes!",
  'Can we do this somewhere else?',
  'Oh my God, that smells.',
  "Where'd you go? I can't see you.",
  'What is that? Is that plastic?',
  'I have asthma!',
  "That's in my hair now. That's just in my hair.",
  'Can I at least stand upwind?',
  'I think I just ate some of that.',
  'Is anybody else tasting pennies?',
  'You guys are making it worse!',
] as const;

/** Men and women on the crew, by number (everyone in the game has one, for their body and their voice). */
export const FIRE_SEX: readonly ('m' | 'f')[] = ['m', 'm', 'f', 'f', 'm', 'm', 'm', 'f', 'm', 'm', 'f', 'm'];

/** What dispatch says when it sends them. */
export const FIRE_RADIO = {
  bin: 'Engine 1, trash can fire. Send whoever is awake.',
  fire: 'Engine 1, respond to a fire. Police are on scene, so expect it to be worse.',
} as const;
