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
  /** It has jumped to something else. */
  | 'spread'
  /** Everybody round to the other side. */
  | 'swap'
  /** A line of it is running at the truck, and then it isn't any more. */
  | 'truck'
  | 'saved'
  /** They have lost, and so has the truck. */
  | 'lost'
  /** It burned out by itself, in front of the one they left behind. */
  | 'alone'
  /** Hosed off their feet. */
  | 'hit'
  /** It is out, and only the captain has noticed. */
  | 'out'
  /** Somebody has breathed in. */
  | 'smoke'
  /** An officer takes a hose off them, it starts to pull, it has him, and he gives it back (or has to). */
  | 'lend'
  | 'lean'
  | 'flung'
  | 'back'
  | 'mine'
  /** Floored by the police, with their own water. */
  | 'police'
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
  // It is not staying where it was.
  ...y(0, 'spread', 'Why is there more of it?', 'That is a second fire! Who made a second fire?'),
  ...y(1, 'spread', "It moved! It's over here now!"),
  ...y(3, 'spread', 'That one was out! I put that one out!'),
  ...y(6, 'spread', "I've only got the one bucket!"),
  ...y(8, 'spread', "It's back! It came back!"),
  ...y(9, 'spread', "It's following me! It's following me!"),
  ...y(11, 'spread', "There's another one! Behind you!"),
  // Round and round.
  ...y(0, 'swap', 'Switch! Everybody switch!', 'Other side! Other side!', 'Go around! Go around!'),
  ...y(1, 'swap', 'We just did this!'),
  ...y(2, 'swap', 'Slow down! Slow down!'),
  ...y(3, 'swap', 'Which way? Which way?'),
  ...y(4, 'swap', "Whoa! Whoa! I'm still holding it!"),
  ...y(5, 'swap', "I'm so dizzy!"),
  ...y(8, 'swap', "I'm stuck in the hose!"),
  // It has seen the truck.
  ...y(0, 'truck', "The truck! It's going for the truck!", 'Cut it off! Cut it off!'),
  ...y(1, 'truck', 'Not the truck! Not the truck!'),
  ...y(3, 'truck', "I can't hit it! It's too fast!"),
  ...y(5, 'truck', 'Somebody move the truck!'),
  ...y(6, 'truck', 'My lunch is in there!'),
  ...y(8, 'truck', "I'm coming! I'm coming!"),
  ...y(10, 'truck', 'Stomp on it! Stomp on it!'),
  ...y(0, 'saved', "Okay! Okay! Truck's fine!"),
  ...y(8, 'saved', 'Got it! I got it!'),
  ...y(9, 'saved', 'Is it dead? Is it dead?'),
  // Very rarely.
  ...y(0, 'lost', "The truck's on fire! The truck is on fire!", 'Nope! Nope! Everybody in!'),
  ...y(1, 'lost', 'Get in! Just get in!'),
  ...y(3, 'lost', 'Drive! Drive! Drive!'),
  ...y(6, 'lost', 'Can we call somebody? Who do we call?'),
  ...y(10, 'lost', "Leave it! It's theirs now!"),
  ...y(9, 'alone', 'I did it! I did it!', 'Did anybody see that?'),
  // The police want a go.
  ...y(0, 'lend', 'Who gave the cop a hose?'),
  ...y(1, 'lend', 'Take it! Take it, take it!'),
  ...y(3, 'lend', 'Oh, thank God. Here.'),
  ...y(5, 'lend', "Yes! Have it! It's yours!"),
  ...y(0, 'lean', 'Get low! Get low!'),
  ...y(1, 'lean', 'Lean into it! No, into it!'),
  ...y(2, 'lean', 'Let up! Let up on it!'),
  ...y(3, 'lean', 'You gotta lean!'),
  ...y(4, 'lean', 'Whoa, whoa, whoa!'),
  ...y(5, 'lean', "Don't let go! I let go!"),
  ...y(0, 'flung', 'Everybody does that once.'),
  ...y(1, 'flung', 'Did you lean?'),
  ...y(3, 'flung', 'Is he dead? No? Okay.'),
  ...y(5, 'flung', 'See? See? It does that!'),
  ...y(1, 'back', 'You have fun?'),
  ...y(3, 'back', 'Yeah, no, okay. Fine.'),
  ...y(5, 'back', 'No, no, no, you keep it!'),
  ...y(0, 'mine', 'Okay. Give me the hose.', 'The hose, officer.'),
  ...y(0, 'police', 'The fire! Not my guys, the fire!', "He's one of ours! He's got a hat on!"),
  ...y(6, 'police', "Officer! Officer, that's me!"),
  ...y(8, 'police', 'Really? Really?'),
  ...y(10, 'police', "I'm calling the cops!"),
  ...y(11, 'police', 'I just got here!'),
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
  lost: "All units, that's Engine 1 going past you. Yes, it's on fire. They know.",
} as const;
