import { fpvFlying } from '../fpv';
import { callKey, clamp, type Intent, type Temper } from '@ci/shared';
import { createRng } from '../rng';
import { DT, type Driver, type World } from '../types';

/**
 * Temperament: how a person reads at a glance. Every suspect rolls one of four (calm, nervous, drunk,
 * hostile) from their own seeded stream, so it never reshuffles the call. It sits on top of the hidden
 * fear/anger/panic numbers (`mood.ts`): the roll nudges them, and the numbers flip it back and forth
 * as the officer treats the person well or badly. Plain data on the driver, so a co-op snapshot carries it.
 */

export type TemperState = {
  kind: Temper;
  /** The one he started the call with; a drunk who settles down goes back to drunk, not calm. */
  start: Temper;
  /** Its own dice (lines and wording), so nothing here moves the call's main stream. */
  rng: number;
  /** When it last flipped (flips are spaced out so a caption is never a flicker). */
  flipAt: number;
  /** The officer has been close enough to take his measure: the notebook may say how he seems. */
  seen: boolean;
};

export const TEMPERS: readonly Temper[] = ['calm', 'nervous', 'drunk', 'hostile'];

export const newTemper = (): TemperState => ({
  kind: 'calm',
  start: 'calm',
  rng: 1,
  flipAt: -99,
  seen: false,
});

/** Rolling odds by what the person means to do. */
const WEIGHTS: Record<Intent, Record<Temper, number>> = {
  comply: { calm: 0.45, nervous: 0.35, drunk: 0.08, hostile: 0.12 },
  flee: { calm: 0.05, nervous: 0.65, drunk: 0.15, hostile: 0.15 },
  fight: { calm: 0.05, nervous: 0.15, drunk: 0.2, hostile: 0.6 },
};

/** A small push to the hidden numbers, so a nervous man starts jumpy and a hostile one starts hot. */
const OFFSET: Record<Temper, Partial<Record<'fear' | 'anger' | 'panic', number>>> = {
  calm: { anger: -3, panic: -3 },
  nervous: { fear: 10, panic: 18 },
  drunk: { anger: 4, fear: -8 },
  hostile: { anger: 32 },
};

/** How well orders land: calm people listen, a drunk or a hostile one does not. */
const LISTEN: Record<Temper, number> = { calm: 1.1, nervous: 0.95, drunk: 0.7, hostile: 0.75 };
export const temperListen = (d: Driver): number => LISTEN[d.temper.kind];

/** What the cue bar and the notebook say. */
export const TEMPER_WORD: Record<Temper, string> = {
  calm: 'calm',
  nervous: 'nervous',
  drunk: 'drunk',
  hostile: 'hostile',
};

type Dice = ReturnType<typeof createRng>;

function withDice<T>(d: Driver, fn: (rng: Dice) => T): T {
  const rng = createRng(0);
  rng.setState(d.temper.rng);
  const out = fn(rng);
  d.temper.rng = rng.state();
  return out;
}

/** Who is drunk on a call: the stop's story says so, a slumped driver may be, a bar is full of them. */
function drunkWeight(world: World, d: Driver, base: number): number {
  const story = d.story?.vars.drunk;
  if (story) return story === 'yes' ? 1e6 : 0;
  if (callKey(world.incident) === 'bar-fight') return base * 4;
  return base;
}

/**
 * Rolls a person's temperament and shifts their mood to match. `key` keeps each person's dice apart
 * (0 = the main suspect, n = the nth extra). A pinned temper (tests, developer menu) wins for the main one.
 */
export function rollTemper(world: World, d: Driver, key: number): void {
  const rng = createRng((world.seed ^ 0x51a7c3d9 ^ Math.imul(key + 1, 0x9e3779b1)) >>> 0);
  const pinned =
    key === 0
      ? (world.opts.temper ?? world.incident.roles.driver.temper)
      : world.incident.roles.extras?.[key - 1]?.temper;
  let kind: Temper;
  if (pinned) kind = pinned;
  else if (d.slump === 'drunk') kind = 'drunk';
  else if (d.slump) kind = 'nervous';
  else {
    const w = TEMPERS.map((k) =>
      k === 'drunk' ? drunkWeight(world, d, WEIGHTS[d.intent].drunk) : WEIGHTS[d.intent][k],
    );
    const total = w.reduce((a, b) => a + b, 0);
    let x = rng.next() * total;
    kind = 'calm';
    for (let i = 0; i < TEMPERS.length; i++) {
      x -= w[i]!;
      if (x < 0) {
        kind = TEMPERS[i]!;
        break;
      }
    }
  }
  d.temper = { kind, start: kind, rng: rng.state(), flipAt: -99, seen: false };
  const off = OFFSET[kind];
  for (const k of ['fear', 'anger', 'panic'] as const) d.mood[k] = clamp(d.mood[k] + (off[k] ?? 0), 0, 100);
}

/** What a flip says, in the officer's own head ("He's calming down."). */
const FLIP_TEXT: Record<string, string> = {
  'nervous>calm': "They're calming down.",
  'hostile>calm': "They're calming down.",
  'hostile>drunk': "They're settling down. Still drunk.",
  'calm>nervous': "They're getting nervous.",
  'calm>hostile': "They're getting angry.",
  'nervous>hostile': "They're getting angry.",
  'drunk>hostile': 'The drunk is getting belligerent.',
};

type Flip = { to: Temper; why: 'gun' | 'rough' | 'talk' | 'time' };

/** Does the numbers' state call for a different temperament? */
function wanted(d: Driver, aimed: boolean, talked: boolean): Flip | null {
  const m = d.mood;
  const k = d.temper.kind;
  const home: Temper = d.temper.start === 'drunk' ? 'drunk' : 'calm';
  if (k === 'hostile')
    return m.anger < 32 && m.panic < 50 ? { to: home, why: talked ? 'talk' : 'time' } : null;
  if (k === 'nervous') {
    if (m.anger > 60 && m.anger > m.panic) return { to: 'hostile', why: 'rough' };
    if (m.panic < 16 && m.anger < 40) return { to: 'calm', why: talked ? 'talk' : 'time' };
    return null;
  }
  if (k === 'calm') {
    if (m.anger > 62) return { to: 'hostile', why: 'rough' };
    if (m.panic > 42) return { to: 'nervous', why: aimed ? 'gun' : 'rough' };
    return null;
  }
  // Drunk: only a lot of anger changes him.
  return m.anger > 68 ? { to: 'hostile', why: 'rough' } : null;
}

/** Minimum seconds between two flips. */
const FLIP_GAP = 5;
/** Close enough that the officer has taken his measure. */
const SEEN_M = 9;

/** Each tick: the numbers may flip the temperament. Returns the flip (and says nothing: the caller does). */
export function updateTemper(
  world: World,
  aimed: boolean,
): { from: Temper; flip: Flip; text: string } | null {
  const d = world.driver;
  const T = d.temper;
  if (!T.seen && Math.hypot(world.officer.pos.x - d.pos.x, world.officer.pos.z - d.pos.z) < SEEN_M)
    T.seen = true;
  if (world.t - T.flipAt < FLIP_GAP) return null;
  if (d.state === 'cuffed' || d.state === 'down' || d.state === 'tased' || d.slump) return null;
  if (fpvFlying(world)) return null; // nobody calms down with a drone over them
  const flip = wanted(d, aimed, world.t - d.lastCmd < 12);
  if (!flip || flip.to === T.kind) return null;
  const from = T.kind;
  T.kind = flip.to;
  T.flipAt = world.t;
  return { from, flip, text: FLIP_TEXT[`${from}>${flip.to}`] ?? "They're changing." };
}

/** A gun in a calm person's face makes them nervous: panic climbs until they flip (never to a runner). */
export function gunInTheFace(world: World): void {
  const d = world.driver;
  if (d.temper.kind === 'calm' && d.mood.panic < 50) d.mood.panic += 6 * DT;
}

/** The notebook line: how he seems, once the officer has been close. */
export const seemsNote = (world: World): string | null => {
  const d = world.driver;
  return d.temper.seen && d.state !== 'down' ? `Seems: ${TEMPER_WORD[d.temper.kind]}` : null;
};

/** The caption tag for each mood that has one (plan W10): a new player can tell without a tutorial. */
const TEMPER_TAG: Partial<Record<Temper, string>> = {
  drunk: 'slurring',
  nervous: "won't look at you",
  hostile: 'snapping',
};
/** How many of the suspect's lines carry the tag before it stops being news. */
const TAGGED_LINES = 3;

/** The tag for the main suspect's next line, while it is still among the first few in this mood. */
export function temperTag(world: World, d: Driver): string | undefined {
  const tag = TEMPER_TAG[d.temper.kind];
  // Nobody is near enough to see that from a drone.
  if (!tag || d !== world.driver || fpvFlying(world)) return undefined;
  let n = 0;
  for (const e of world.events)
    if (e.type === 'speak' && e.tag === tag && ++n >= TAGGED_LINES) return undefined;
  return tag;
}

const DRUNK_LINES = [
  'I had two. I had like, two. Two or three.',
  "No, I'm good. I'm good, I'm just, let me stand here a second.",
  'Do you know my brother-in-law? He knows a cop. He knows one of you.',
  'Hold on. Hold on, I had a thing I was gonna say.',
  "I'm not even driving. I don't even know where the car is.",
  "You're being really nice about this. Is he being nice? He's being nice.",
  "I love you guys. I don't care what anybody says.",
  "What? No. What'd you ask me?",
];
const NERVOUS_LINES = [
  "Sorry. Sorry, I'm just, I get like this with police.",
  "Did I do something? I didn't do anything. Did I?",
  "I'm shaking, that's not, I just shake. I shook at the dentist.",
  'Okay. Okay, okay. Just tell me what to do.',
  'Do I call somebody? Should I be calling somebody?',
  "I've never, I've never been in trouble. You can look it up.",
];
const HOSTILE_LINES = [
  'Oh, here we go. Here we fucking go.',
  'No, you tell me. You tell me what I did.',
  'What are you looking at? What?',
  'Back up. Back up off me, man.',
  'You got nothing better to do? Seriously, nothing?',
  "I know how this works. I'm not saying shit.",
];

const POOL: Partial<Record<Temper, readonly string[]>> = {
  drunk: DRUNK_LINES,
  nervous: NERVOUS_LINES,
  hostile: HOSTILE_LINES,
};

const CALM_LINES = [
  'Hey. Is this about the taillight?',
  "That's okay, take your time.",
  'My license is in my back pocket. You want me to get it?',
  "Was I going too fast? I wasn't really looking.",
  "I'm just on my way home.",
  'Long night?',
  'Okay. What do you need?',
  'I can turn the car off, if you want.',
  "My wife's gonna think I made this up.",
  'Is it okay if I put my hands down?',
];

/** What a calm or nervous person says where the roadside set would have them pick a fight (null for anyone else). */
export function mildLine(d: Driver, saidLately: (line: string) => boolean): string | null {
  const pool = d.temper.kind === 'calm' ? CALM_LINES : d.temper.kind === 'nervous' ? NERVOUS_LINES : null;
  if (!pool) return null;
  return withDice(d, (rng) => {
    const fresh = pool.filter((l) => !saidLately(l));
    return rng.pick(fresh.length ? fresh : pool);
  });
}

/** Sometimes a line only this temperament would say, for the moods that fill most of the talk (null: use the call's own). */
export function temperLine(d: Driver, set: string): string | null {
  const pool = POOL[d.temper.kind];
  if (!pool || !['agit', 'stall', 'yelled', 'gunOut', 'refuse'].includes(set)) return null;
  return withDice(d, (rng) => (rng.next() < 0.3 ? rng.pick(pool) : null));
}

/** How he moves: a sway, a fidget, a squared stance. Added on top of the pose he is blending to; no dice. */
export function temperPose(world: World, d: Driver, out: number[]): void {
  const st = d.state;
  if (st !== 'standing' && st !== 'hands_up') return;
  const t = world.t;
  // Each person's own phase, so a crowd doesn't sway in step.
  const ph = (d.temper.rng % 628) / 100;
  switch (d.temper.kind) {
    case 'drunk':
      out[3]! += Math.sin(t * 1.3 + ph) * 0.14;
      out[1]! += Math.sin(t * 0.9 + ph) * 0.06;
      out[5]! += Math.sin(t * 0.7 + ph * 2) * 0.18;
      out[4]! += 0.14;
      out[13]! += 0.08 + Math.max(0, Math.sin(t * 1.3 + ph)) * 0.1;
      break;
    case 'nervous': {
      const j = Math.sin(t * 9 + ph) * 0.07;
      out[6]! += j;
      out[9]! -= j;
      out[8]! += Math.sin(t * 7.3 + ph) * 0.12;
      out[11]! -= Math.sin(t * 6.1 + ph) * 0.12;
      out[5]! += Math.sin(t * 1.9 + ph) * 0.3;
      out[12]! += Math.sin(t * 2.6 + ph) * 0.04;
      break;
    }
    case 'hostile':
      out[2]! -= 0.07;
      out[4]! += 0.12;
      out[7]! += 0.14;
      out[10]! -= 0.14;
      out[0]! -= 0.01;
      out[3]! += Math.sin(t * 1.1 + ph) * 0.04;
      break;
    case 'calm':
      // Relaxed: arms drop toward his sides and he breathes.
      if (st === 'standing')
        for (const [i, rest] of [
          [6, 0.05],
          [8, -0.15],
          [9, 0.05],
          [11, -0.15],
        ] as const)
          out[i] = out[i]! * 0.45 + rest * 0.55;
      out[2]! += Math.sin(t * 1.6 + ph) * 0.01;
      break;
  }
}
