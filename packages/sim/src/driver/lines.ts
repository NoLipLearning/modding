import { callKey } from '@ci/shared';
import type { World } from '../types';
import { mildLine, temperLine } from './temper';

export const LINES = {
  agit: [
    "This is about the tint, isn't it? It's medical. My eyes are allergic to the sun.",
    'I pay your salary, man. Like a nickel of it.',
    "Shouldn't you be out catching real criminals? Like, at the donut place?",
    "What'd I do?",
    'Why are you stopping me, man?',
    'This is harassment!',
    "I didn't do nothing!",
    'Just give me my ticket, man.',
    'Why you shining that light in my face?',
    'I was doing the speed limit!',
    "It's two in the morning, man. Come on.",
    "I'm just trying to get home.",
    'You pulled me over for nothing.',
    'How long is this gonna take?',
    'Every time. Every time, man.',
  ],
  gunOut: [
    'Why you got your gun out?!',
    'Put the gun down, man!',
    "Whoa! I ain't got nothing!",
    'Over a traffic stop?!',
    "It's a taillight, man!",
    'Hands are up! Hands are up!',
  ],
  reach: [
    'Hold up, hold up—',
    'Hang on!',
    'I gotta get my—',
    'Hold on, man!',
    'My license is in here—',
    "It's in the glovebox!",
  ],
  recording: [
    "You see this? I'm recording!",
    'I know my rights!',
    "I'm going live. Everybody's watching.",
    "What's your badge number?",
  ],
  stall: [
    "My lawyer says I don't gotta get out. He's also my cousin.",
    "Can I finish this song first? It's almost at the good part.",
    "Nah. I'm good right here.",
    "What's this about? I ain't getting out.",
    'Why I gotta get out? Just tell me what I did.',
    'I can hear you fine from in here.',
    "I don't gotta get out for a ticket.",
  ],
  refuse: ["I ain't giving you nothing.", 'Why should I?', 'Man, forget you.', 'Not till you tell me why.'],
  yelled: [
    'Then stop yelling at me!',
    "Get that gun out my face and I'll talk!",
    "You don't gotta scream, man!",
    'Alright! I hear you! Damn!',
  ],
  calmOk: ['Okay... okay.', 'Alright, man. Alright.', "I'm calm. I'm calm.", 'Okay. What you need?'],
  calmMeh: ['Whatever, man.', "Yeah, I'm calm.", 'Just hurry up.', "I'm calm. You're the one with the gun."],
  explainOk: [
    "A warrant? That's... okay. Okay.",
    'Man... I thought that got cleared up.',
    'Alright. Can I call somebody first?',
  ],
  explainNo: ["A warrant? That ain't me, man!", 'You got the wrong guy!', 'That was years ago!'],
} as const;

export type LineSet = keyof typeof LINES;

/** Plain lines for a call that has none of its own for a moment: nothing that belongs to one place or story. */
const NEUTRAL: Record<LineSet, readonly string[]> = {
  agit: [
    "What's going on?",
    'Back off, man.',
    'Why are you here?',
    'Leave me alone!',
    "I didn't do anything!",
    'What do you want?',
  ],
  gunOut: [
    'Whoa! Put that down!',
    "Don't shoot!",
    "I'm not armed!",
    "I'm unarmed! I'm unarmed!",
    'Whoa, whoa, whoa!',
    'People are filming, man.',
  ],
  reach: ['Hold on!', 'Wait, wait!', 'Just a second!'],
  recording: ["I'm recording this!", 'This is all on camera.', 'I know my rights.'],
  stall: ["I'm not moving.", 'Why? What did I do?', 'Just tell me what this is about.'],
  refuse: ["I'm not giving you anything.", 'No.', "You don't need that."],
  yelled: ["Don't yell at me!", 'Stop shouting!', 'I can hear you!'],
  calmOk: ['Okay... okay.', 'Alright. Alright.', "I'm listening."],
  calmMeh: ['Whatever.', 'Fine.', 'Can we get this over with?'],
  explainOk: ['Okay. I understand.', 'Alright. That makes sense.', 'Okay. What happens now?'],
  explainNo: ["That's not true!", "That's not what happened!", "You've got it wrong!"],
};

/** A call that turned into a shootout halfway: once a shot is fired, what they were nervous about before is over. */
const shotUp = (world: World): boolean =>
  world.incident.shootout === 'later' && world.events.some((e) => e.type === 'shot');

/**
 * The suspect's lines for this call: the incident's own where it has them. Only the traffic stop
 * falls back to the roadside set; every other call falls back to the neutral one.
 */
export const linesOf = (world: World, k: LineSet): readonly string[] =>
  (k === 'agit' && shotUp(world) ? NEUTRAL.agit : world.incident.lines?.[k]) ??
  (callKey(world.incident) === 'traffic-stop' ? LINES[k] : NEUTRAL[k]);

/** How many of the suspect's last lines from a set a new line from it avoids (fewer for a short set). */
const FRESH = 4;

/**
 * A line from this set that the suspect hasn't said lately, so a set never loops back on itself
 * quickly: a set of n lines doesn't repeat within its last min(n - 1, 4) lines.
 */
export function freshLine(world: World, k: LineSet): string {
  // Someone in a call with its own conversation has his own way of talking: no stock lines for him.
  const own = world.driver && !world.incident.scenes?.length ? temperLine(world.driver, k) : null;
  if (own) return own;
  const all = linesOf(world, k);
  const avoid = Math.min(all.length - 1, FRESH);
  const recent = new Set<string>();
  const ev = world.events;
  for (let i = ev.length - 1, n = 0; i >= 0 && n < 400 && recent.size < avoid; i--, n++) {
    const e = ev[i]!;
    if (e.type === 'speak' && e.who === 'driver' && all.includes(e.text)) recent.add(e.text);
  }
  const fresh = all.filter((l) => !recent.has(l));
  const picked = world.rng.pick(fresh.length ? fresh : all);
  // The roadside set is an angry person's. Someone calm or nervous gets a line of their own
  // (picked with their own dice, after the draw above, so the call plays out the same).
  if (k === 'agit' && all === LINES.agit && world.driver) {
    const mild = mildLine(world.driver, (l) =>
      ev.slice(-400).some((e) => e.type === 'speak' && e.text === l),
    );
    if (mild) return mild;
  }
  return picked;
}
