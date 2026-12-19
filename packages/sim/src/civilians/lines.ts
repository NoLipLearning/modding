import type { CivilianBehavior } from '@ci/shared';

/** What civilians say. Kept short: they're shouted over a bodycam. */
export const CIV_LINES = {
  idle: {
    calm: ["He's in there.", 'Please, just help her.', "I'm the one who called."],
    panic: ['Oh God, oh God.', 'Is he gonna hurt somebody?', "I can't be here."],
    freeze: ["I didn't do anything.", 'Okay... okay.'],
    film: ["I'm recording this.", "I'm allowed to film. This is my right.", 'Everybody see this?'],
    refuse: ["I'm not going anywhere.", 'This is my home too!', "You can't make me leave."],
  } satisfies Record<CivilianBehavior, string[]>,
  scared: {
    calm: [
      'Oh my God!',
      'Get down!',
      "Holy... okay, that's a gun!",
      "Everybody down! This isn't a drill!",
      'Well, there goes the property value!',
    ],
    panic: [
      'No no no no!',
      'Help! Somebody help!',
      "AAAAAH! I KNEW I should've stayed inside!",
      'EEEEEK! Not today! I have plans!',
      "Oh God oh God oh God, I'm too pretty to die!",
    ],
    freeze: [
      "Don't shoot! Don't shoot!",
      'Please!',
      "I'm not moving! I'm a tree! I'm a tree!",
      "Don't shoot! I'm nobody! Ask anyone!",
      'I... I think I peed.',
    ],
    film: [
      'Did you see that?!',
      "I've got it all on video!",
      'This is going SO viral!',
      'Chat, did you SEE that?!',
      'Hold on, hold on, I had it in portrait!',
    ],
    refuse: [
      'Are you crazy?!',
      'What are you doing?!',
      'On MY street?! With MY tax dollars?!',
      'You people are unbelievable!',
      "I'm calling the cops! ...Wait.",
    ],
  } satisfies Record<CivilianBehavior, string[]>,
  comply: ['Okay, okay.', 'Alright.', "I'm going."],
  come: ['Okay, coming.', "I'm coming, don't shoot."],
  stall: ['Hold on, hold on!', 'Why? What did I do?', 'No. I want to see what happens.'],
  refuseLeave: ["I live here! I'm not leaving!", "I'm staying right here."],
  confused: ["What? I'm not the one you want!", "I didn't do anything!"],
  hurt: [
    'Aaah! I got shot!',
    "I'm hit! I'm hit!",
    'AAGH! I was just standing here!',
    "OW! I'm a WITNESS! You shot a WITNESS!",
    'GAH! Not me! I pay taxes!',
    "AAAH! I'm suing! I'm suing everybody!",
    "OH GOD! That's my blood! That's supposed to be inside!",
    "EEEAAGH! I don't even live on this street!",
  ],
};
