import type { World } from '../types';

export const LINES = {
  agit: [
    "What'd I do?",
    'Why are you stopping me, man?',
    'This is harassment!',
    "I didn't do nothing!",
    'Just give me my ticket, man.',
    'Why you shining that light in my face?',
  ],
  gunOut: ['Why you got your gun out?!', 'Put the gun down, man!'],
  reach: ['Hold up, hold up—', 'Hang on!', 'I gotta get my—', 'Hold on, man!'],
  recording: ["You see this? I'm recording!", 'I know my rights!'],
  stall: [
    "Nah. I'm good right here.",
    "What's this about? I ain't getting out.",
    'Why I gotta get out? Just tell me what I did.',
  ],
  refuse: ["I ain't giving you nothing.", 'Why should I?', 'Man, forget you.'],
  yelled: ['Then stop yelling at me!', "Get that gun out my face and I'll talk!"],
  calmOk: ['Okay... okay.', 'Alright, man. Alright.', "I'm calm. I'm calm."],
  calmMeh: ['Whatever, man.', "Yeah, I'm calm.", 'Just hurry up.'],
  explainOk: ["A warrant? That's... okay. Okay."],
  explainNo: ["A warrant? That ain't me, man!"],
} as const;

export type LineSet = keyof typeof LINES;

/** Plain lines for a call that has none of its own for a moment: nothing that belongs to one place or story. */
const NEUTRAL: Record<LineSet, readonly string[]> = {
  agit: ["What's going on?", 'Back off, man.'],
  gunOut: ['Whoa! Put that down!'],
  reach: ['Hold on!', 'Wait, wait!'],
  recording: ["I'm recording this!"],
  stall: ["I'm not moving.", 'Why? What did I do?'],
  refuse: ["I'm not giving you anything."],
  yelled: ["Don't yell at me!"],
  calmOk: ['Okay... okay.'],
  calmMeh: ['Whatever.'],
  explainOk: ['Okay. I understand.'],
  explainNo: ["That's not true!"],
};

/**
 * The suspect's lines for this call: the incident's own where it has them. Only the traffic stop
 * falls back to the roadside set; every other call falls back to the neutral one.
 */
export const linesOf = (world: World, k: LineSet): readonly string[] =>
  world.incident.lines?.[k] ?? (world.incident.id === 'traffic-stop' ? LINES[k] : NEUTRAL[k]);
