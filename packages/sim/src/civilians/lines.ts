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
    calm: ['Oh my God!', 'Get down!'],
    panic: ['No no no no!', 'Help! Somebody help!'],
    freeze: ["Don't shoot! Don't shoot!", 'Please!'],
    film: ['Did you see that?!', "I've got it all on video!"],
    refuse: ['Are you crazy?!', 'What are you doing?!'],
  } satisfies Record<CivilianBehavior, string[]>,
  comply: ['Okay, okay.', 'Alright.', "I'm going."],
  come: ['Okay, coming.', "I'm coming, don't shoot."],
  stall: ['Hold on, hold on!', 'Why? What did I do?', 'No. I want to see what happens.'],
  refuseLeave: ["I live here! I'm not leaving!", "I'm staying right here."],
  confused: ["What? I'm not the one you want!", "I didn't do anything!"],
  hurt: ['Aaah! I got shot!', "I'm hit! I'm hit!"],
};
