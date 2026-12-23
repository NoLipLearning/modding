import type { CivilianBehavior } from '@ci/shared';

/** What civilians say. Kept short: they're shouted over a bodycam. */
export const CIV_LINES = {
  idle: {
    calm: ["They're in there.", 'Can you just go help them, please?', "I'm the one who called."],
    panic: ['Oh God, oh God.', 'Is somebody gonna get hurt?', "I can't be here. I can't be here."],
    freeze: ["I didn't do anything.", 'Okay. Okay.'],
    film: ["I'm recording this.", "I'm allowed to film. I looked it up.", 'You guys seeing this?'],
    refuse: ["I'm not going anywhere.", 'I live here too, you know.', "You can't make me leave."],
  } satisfies Record<CivilianBehavior, string[]>,
  scared: {
    calm: [
      'Oh my God!',
      'Get down!',
      "Whoa, whoa, he's got a gun out!",
      'Everybody get down!',
      'Oh, come on. Come on.',
    ],
    panic: [
      'No, no, no, no!',
      'Help! Somebody help!',
      'Aah! Aah!',
      'Oh God, oh God, oh God!',
      'I gotta go! I gotta go!',
    ],
    freeze: [
      "Don't shoot! Don't shoot!",
      'Please! Please!',
      "I'm not moving! I'm not moving!",
      "I'm not with them! I'm not with them!",
      'I think I peed.',
    ],
    film: [
      'Did you see that? Did you see that?',
      'I got it. I got it, I got the whole thing.',
      'Yo! Yo! Did you get that?',
      'Oh my God, oh my God, keep filming.',
      "It wasn't recording! It wasn't recording!",
    ],
    refuse: [
      'Are you crazy?',
      'What are you doing? What are you doing?',
      "There's kids on this street!",
      'What is wrong with you people?',
      "I'm calling the cops! Oh, my God, you are the cops.",
    ],
  } satisfies Record<CivilianBehavior, string[]>,
  comply: ['Okay, okay.', 'Alright.', "I'm going, I'm going."],
  come: ["Okay, I'm coming.", "I'm coming. Don't shoot."],
  stall: ['Hold on, hold on!', 'Why? What did I do?', 'No, I wanna see what happens.'],
  refuseLeave: ["I live here! I'm not leaving!", "I'm staying right here."],
  confused: ["Me? What'd I do?", "I'm not the guy! It's not me!"],
  hurt: [
    "Aah! I'm shot!",
    "I'm hit! I'm hit!",
    'Aah! I was just standing here!',
    'Ow! Oh my God! Oh my God!',
    'Help! Help me! Somebody!',
    "Why me? I didn't do anything!",
    "Is that blood? Oh God, that's my blood.",
    'Somebody call somebody! Please!',
  ],
};
