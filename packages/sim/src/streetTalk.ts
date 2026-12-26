import { offStreet } from './streetStop';
import { hashSeed } from './modifiers';
import { rollLook } from './looks';
import { lineOfSight, walkerId } from './raycast';
import { RESIDENTS, type ResidentCue } from './residents';
import { WORKERS } from './roadwork';
import type { Walker, World } from './types';

/**
 * Short things people on the street say on patrol: when a gun or a taser goes off, when a fight breaks
 * out, when somebody walks into them, when an officer stands there staring, and now and then in passing.
 * Eric (Dec 24) asked for the kind of street talk big crime games are loved for. Every line is our own;
 * the joke is that they take themselves seriously and worry about the wrong thing.
 *
 * Each walker is one of the walk-on characters (walk-ons.json) for good, by sex, so one body never
 * changes voice. No shift or world dice are rolled: everything is hashed from the seed, the same for
 * everybody in co-op.
 */
export type StreetCue = 'shot' | 'taser' | 'fight' | 'bump' | 'stare' | 'pass';

export const STREET_LINES: Record<string, Record<StreetCue, readonly string[]>> = {
  nosyNeighbor: {
    shot: ['Who was it? Did you see who it was?', 'I knew it. I said it to Linda. I said today.'],
    taser: ['Oh, they got him. They got him good.', 'Is that what that sounds like?'],
    fight: ['Hold on, Linda, hold on. They are fighting.', "No, don't stop them yet."],
    bump: ['Excuse me!', 'I have a hip! That is a hip!'],
    stare: ["I'm on a walk. People walk.", "If it's about the trash cans, that's him, not me."],
    pass: [
      'Is this about the house with the blue door?',
      "Your car's been here twice today. I'm not complaining.",
      "I called you people in March. I'm still home.",
    ],
  },
  delivery: {
    shot: ["Nope. They don't tip enough. Nope.", 'Get down! Get down! The soup!'],
    taser: ['Oh my God. Is he okay? Is he Kyle?', 'Jesus!'],
    fight: ["Guys. Guys, I'm just trying to get by.", 'Okay, I am leaving it on the porch.'],
    bump: ["Dude! That is somebody's dinner!", 'Watch it!'],
    stare: ["It's not mine. I mean, the food. It's not my food.", 'Am I parked bad? I can move it.'],
    pass: [
      "Do you know if there's a second Oak Street?",
      "It says they're outside. Nobody's outside.",
      'I had one of his fries. Is that a crime?',
    ],
  },
  appMom: {
    shot: [
      'Was that a firework? Somebody say it was a firework.',
      'Get in the car! Whose kid is this? Get in the car!',
    ],
    taser: ['Oh! Oh, I did not need to see that.', 'Is that legal? Is he allowed to do that?'],
    fight: ['There are children here! There could be children here!', 'Hey! Hey! I am typing this!'],
    bump: ['Okay, wow. Badge number?', 'Ow! Did you just push me?'],
    stare: ['Can I help you? No, really, can I?', 'I pay for this, you know. You standing there.'],
    pass: [
      "Somebody's leaf blower was going at seven. Seven.",
      'Did you guys find that cat? It turned out to be my cat.',
      'Hi. Nobody wants to say it, but the siren is a lot.',
    ],
  },
  tourist: {
    shot: ['Harold! Harold, that was a real one!', 'Oh my God! We are on vacation!'],
    taser: ['Is this part of it? Is this the tour?', 'Oh, no. Oh, he wet himself.'],
    fight: ['Harold, get the camera. Not that one.', "Should we do something? I don't want to do something."],
    bump: ['Sorry! Sorry. Wait, you hit me.', 'Oh! Goodness.'],
    stare: ['Hello. Are we not supposed to be here?', 'Do you want to see my passport? Is that it?'],
    pass: [
      'Is it safe here? The website had two stars.',
      "We've been looking for the beach for an hour.",
      'Could you take our picture? You can put the gun down first.',
    ],
  },
  conspiracyUncle: {
    shot: ["There it is! Two o'clock! Right when I said!", 'Get down! That was not a normal gun!'],
    taser: [
      'See, that goes in your blood. It stays in there.',
      'I felt that. Did you feel that? In the teeth?',
    ],
    fight: ['Look at their shoes! Same shoes! Those are actors!', "Don't film it, that's what they want!"],
    bump: ['You just put something on me. What did you put on me?', 'Hey! Hands! Hands!'],
    stare: ['Go ahead. Scan it. Scan my face.', "I know what that light on your chest is. It's on."],
    pass: [
      "They moved that stop sign. It was over there. Nobody'll say it.",
      "I don't own a microwave anymore. Sleep like a baby.",
      'Ask your chief what the water tower is for. Watch his eyes.',
    ],
  },
  stoner: {
    shot: ['Whoa! Whoa, whoa. Was that me?', 'Oh, man. I gotta go. Which way is go?'],
    taser: ['Dude, he went so stiff.', 'I could smell that. Could you smell that?'],
    fight: ['Hey, hey. Somebody hug somebody.', "I don't know who I'm rooting for."],
    bump: ['My bad. Wait. No, that was you.', 'Whoa. Hey, man.'],
    stare: ["I'm good. I'm so normal right now.", 'Is it a cop? Oh, it is a cop. Hi.'],
    pass: [
      "It's legal now, right? Everywhere, or just in the house?",
      'I forgot where I live. No, no, I got it. I got it.',
      'You guys ever just turn it off? The lights? Just drive?',
    ],
  },
  gymGuy: {
    shot: ['Go, go, go! Knees up!', "I'm not running. This is my rest day. Oh, my God, I'm running."],
    taser: ["That'd do nothing to me. I'd just stand there.", 'Oh! His whole back lit up!'],
    fight: ['Use your legs! Why is nobody using their legs?', 'Hit him in the liver! Where is the liver?'],
    bump: ['Bro. I just did shoulders.', 'Hey! You wanna go? No? Okay.'],
    stare: ["What? It's a pre-workout. It's powder. It's fine.", 'You looking at the calves? Go ahead.'],
    pass: [
      'You guys get a gym at the station? Is it any good?',
      'I took the test for your job. They said it was my answers.',
      "How much is that vest? Like, how heavy? I don't mean money.",
    ],
  },
  hoaPresident: {
    shot: ['Not on the grass! Get off the grass!', 'It is after nine! Oh, God. Oh, God.'],
    taser: ['He had it coming. You should see his gutters.', 'Can you do that to a renter?'],
    fight: ['Gentlemen! There is a form!', 'Take it across the street! That side is the county!'],
    bump: ['Do you know who I am? I am the president.', 'Unbelievable. Unbelievable!'],
    stare: ["You're standing on a common area.", "Finally. He's in number nine. Bring the big one."],
    pass: [
      "That car can't be there. I don't care that it's a police car.",
      "Somebody painted a mailbox. I've got a list. It's a short list.",
      'I called you nine times about a wind chime. Nine.',
    ],
  },
};
/**
 * The men at the roadworks (`roadwork.ts`), each in the voice he has. Anything else that happens to them
 * they answer like anybody with that voice.
 */
export const WORK_LINES: Record<
  string,
  Partial<Record<'pass' | 'stare' | 'cones' | 'pit' | 'stuck' | 'again', string>>
> = {
  gymGuy: {
    pass: 'I dug that. By myself. With the small shovel.',
    stare: "We're resting. You rest between sets.",
    stuck: 'Backwards, bro. Go backwards.',
  },
  stoner: {
    pass: "It was a little hole. And then, I don't know.",
    stare: "I'm working. This is me working.",
    pit: 'Whoa. It fits.',
  },
  conspiracyUncle: {
    pass: 'They said dig. Nobody said what for.',
    stare: "Don't write down how deep it is.",
    cones: 'Hey! Those were in a line!',
    again: "See, now it's got a taste for it.",
  },
};
const WOMEN = ['nosyNeighbor', 'delivery', 'appMom', 'tourist'] as const;
const MEN = ['conspiracyUncle', 'stoner', 'gymGuy', 'hoaPresident'] as const;

const voices: string[] = [];
/** Which character walker number `wi` is. The body the client draws is rolled the same way (views.ts). */
export const streetVoice = (wi: number, job?: number): string =>
  WORKERS[job ?? -1]?.voice ??
  (voices[wi] ??= (rollLook(wi * 7919 + 13, 'walker').sex === 'f' ? WOMEN : MEN)[Math.floor(wi / 2) % 4]!);
/** The speaker slot of a walker: his own mouth, the character's voice. */
export const streetSlot = (wi: number, who?: string | number): string =>
  `${walkerId(wi)}/${typeof who === 'string' ? (RESIDENTS[who]?.voice ?? who) : streetVoice(wi, who)}`;

/** Farthest a remark is worth hearing (m). */
const HEAR = 16;
/** Seconds between two people reacting to trouble, and between two idle remarks. */
export const REACT_GAP = 4;
export const IDLE_GAP = 45;
/** Between two people who belong in the same room: you came in to see them, so they get to it. */
const ROOM_GAP = 9;
/** How long the officer has to stand there looking (s). */
const STARE_S = 2.5;

export type StreetState = {
  /** When somebody last spoke. */
  last: number;
  /** Lines said so far this shift. */
  said: string[];
  /** Who is being stared at, and for how long. */
  look?: { wi: number; t: number };
  /** Who has already passed a remark. */
  met: number[];
  /** Noises already answered, by walker: the moment it started. */
  heard: Record<number, number>;
};

export type StreetLine = { text: string; wi: number };

/**
 * One tick of the street. `quiet`: seconds the radio has been silent. `busy`: a call is ringing, so nobody
 * makes small talk over it. Returns what is said now, if anything.
 */
export function streetTalk(
  world: World,
  st: StreetState,
  dt: number,
  seed: number,
  quiet: number,
  busy: boolean,
): StreetLine | null {
  const ears = world.officers.filter((o) => o.alive);
  const dist = (w: Walker) =>
    Math.min(...ears.map((o) => Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z)), Infinity);
  const can = (w: Walker, wi: number) => !w.down && !offStreet(w) && !world.bodies?.[walkerId(wi)];
  /** What somebody at their post has to say to this, if anything. */
  const own = (id: string, cue: StreetCue | 'gun'): readonly string[] =>
    RESIDENTS[id]?.lines?.[cue === 'taser' || cue === 'fight' ? 'shot' : (cue as ResidentCue)] ?? [];
  /** The same for a passer-by, or one of the men at the roadworks. */
  const street = (wi: number, cue: StreetCue | 'gun'): readonly string[] => {
    if (cue === 'gun') return [];
    const { job } = world.walkers[wi]!;
    const who = streetVoice(wi, job);
    const work = job !== undefined && (cue === 'pass' || cue === 'stare') && WORK_LINES[who]?.[cue];
    return work ? [work] : STREET_LINES[who]![cue];
  };
  const speak = (wi: number, cue: StreetCue | 'gun'): StreetLine | null => {
    const post = world.walkers[wi]!.post;
    const lines = post ? own(post.id, cue) : street(wi, cue);
    const left = lines.filter((l) => !st.said.includes(l));
    if (!left.length) return null;
    const text = left[hashSeed(`street:${seed}:${wi}:${st.said.length}`) % left.length]!;
    st.said.push(text);
    st.last = world.t;
    return { text, wi };
  };

  // Free roam: whoever has just been stopped or cuffed answers for themselves.
  const next = world.stopSays?.[0];
  if (next && (world.t - next.t > 4 || quiet > 0.3)) {
    world.stopSays!.shift();
    const line = world.t - next.t <= 4 && can(world.walkers[next.wi]!, next.wi) && speak(next.wi, next.cue);
    if (line) return line;
  }

  const fresh = (id: string, cue: StreetCue | 'gun') => own(id, cue).some((l) => !st.said.includes(l));

  // Trouble first: the nearest person who has just noticed it.
  if (world.t - st.last >= REACT_GAP && quiet > 0.5) {
    let best: { wi: number; d: number; cue: StreetCue | 'gun'; key: number } | undefined;
    for (const [wi, w] of world.walkers.entries()) {
      const reel = world.reels?.[walkerId(wi)];
      const r = w.react;
      const cue = reel ? 'bump' : r && r.delay <= 0 && r.mode !== 'return' ? r.why : undefined;
      if (!cue) {
        if (!r && !reel) delete st.heard[wi];
        continue;
      }
      if (st.heard[wi] !== undefined || !can(w, wi) || (w.post && !fresh(w.post.id, cue))) continue;
      const d = dist(w);
      if (d <= HEAR && (!best || d < best.d)) best = { wi, d, cue, key: world.t };
    }
    if (best) {
      st.heard[best.wi] = best.key;
      const line = speak(best.wi, best.cue);
      if (line) return line;
    }
  }

  const seen = atWorks(world, dist, can);
  if (seen && !st.said.includes(seen.text)) {
    st.said.push(seen.text);
    st.last = world.t;
    return seen;
  }

  // Being stared at by an officer on foot.
  const on = ears.filter((o) => !o.seated && Math.hypot(o.vel.x, o.vel.z) < 0.4);
  const at = world.walkers.findIndex(
    (w, wi) =>
      can(w, wi) &&
      !w.react &&
      on.some((o) => {
        const dx = w.pos.x - o.pos.x;
        const dz = w.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz);
        return d < 4 && (dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw)) / (d || 1) > 0.9;
      }),
  );
  if (at < 0) delete st.look;
  else if (st.look?.wi === at) st.look.t += dt;
  else st.look = { wi: at, t: 0 };
  // Nobody makes small talk over a ringing call, or with a gun out.
  if (busy || quiet < 3 || ears.some((o) => o.weapon > 0)) return null;
  if (st.look && st.look.t >= STARE_S && world.t - st.last >= 8 && !st.met.includes(at)) {
    st.met.push(at);
    return speak(at, 'stare');
  }

  // In a room with somebody who belongs there: they say their piece, one after the other.
  if (world.t - st.last >= ROOM_GAP)
    for (const [wi, w] of world.walkers.entries()) {
      if (!w.post || w.react || w.post.off || !can(w, wi) || !fresh(w.post.id, 'pass')) continue;
      const far = RESIDENTS[w.post.id]!.hear ?? 4;
      const heard = ears.some(
        (o) =>
          !o.seated &&
          Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < far &&
          lineOfSight(world, { ...o.pos, y: 1.6 }, { ...w.pos, y: 1.3 + (w.up ?? 0) }),
      );
      if (heard) return speak(wi, 'pass');
    }

  // Walking past somebody: one in two has something to say, once.
  if (world.t - st.last < IDLE_GAP) return null;
  for (const [wi, w] of world.walkers.entries()) {
    if (st.met.includes(wi) || !can(w, wi) || w.react || w.post) continue;
    if (!ears.some((o) => !o.seated && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < 5)) continue;
    // The other half only talk if you stand there and look at them.
    if (w.job === undefined && hashSeed(`street-pass:${seed}:${wi}`) % 2) continue;
    st.met.push(wi);
    return speak(wi, 'pass');
  }
  return null;
}

/** What the men at the roadworks have to say about what a car has just done to them, each thing once. */
function atWorks(
  world: World,
  dist: (w: Walker) => number,
  can: (w: Walker, wi: number) => boolean,
): StreetLine | null {
  const r = world.roadwork;
  if (!r?.seen) return null;
  const { what, at } = r.seen;
  const wait = { cones: 0.5, pit: 0.9, stuck: 2.4 }[what];
  if (world.t - at < wait) return null;
  delete r.seen;
  const say = what === 'pit' && r.told.includes('pit') ? 'again' : what;
  if (r.told.includes(say)) return null;
  // How to get out of there is only news while you are still in it.
  if (what === 'stuck' && !world.cars.some((c) => c.pit && c.pit.out === undefined)) return null;
  const wi = world.walkers.findIndex(
    (w, i) =>
      w.job !== undefined && WORK_LINES[streetVoice(i, w.job)]?.[say] && can(w, i) && dist(w) <= HEAR + 6,
  );
  if (say === 'pit') r.seen = { what: 'stuck', at: world.t };
  if (wi < 0) return null;
  r.told.push(say);
  return { wi, text: WORK_LINES[streetVoice(wi, world.walkers[wi]!.job)]![say]! };
}
