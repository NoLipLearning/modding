import { z } from 'zod';

/**
 * How a call's scene is dressed and what people in it do (`stage` in an incident file):
 *  - `pieces`: things that are there only during this call (a broken bottle, a tipped stool);
 *  - `people`: where each person really starts, what they wear, hold and are doing when you arrive;
 *  - `car`: changes to the stopped car (paint, damage).
 * Acts change any of it while the call plays, from a trigger or a line of a conversation.
 * docs/staging.md lists the names and gives examples.
 */

const OffS = z.object({ x: z.number(), y: z.number(), z: z.number() }).partial().strict();

/** How a body is held. It stays so until an order, a fright or another act ends it. */
export const BODIES = [
  'stand',
  'sit',
  'sitFloor',
  'crouch',
  'lie',
  'lean',
  'squat',
  'kneelOne',
  'sitCross',
  'slouch',
  'sitForward',
  'leanOver',
] as const;
/** What the arms do meanwhile (`free`: whatever suits the body and what is in the hand). */
export const ARMS = [
  'free',
  'foldArms',
  'hipHands',
  'call',
  'drink',
  'holdNose',
  'holdArm',
  'handsBack',
  'carry',
  'hover',
  'photo',
  'clasped',
  'oneHip',
  'hugSelf',
  'thinking',
  'onHead',
  'coverFace',
  'coverEars',
  'holdBelly',
  'rubNeck',
  'shadeEyes',
  'thumbsBelt',
  'wring',
  'signing',
  // One hand shown and the other still at the belt; then both, palms out.
  'oneUp',
  'bothUp',
] as const;
/** Things done once (about a second), after which the person goes back to what they were doing. */
export const GESTURES = [
  'point',
  'shove',
  'pat',
  'wave',
  'keys',
  'tryHandle',
  'knock',
  'salute',
  'offer',
  'fanFace',
  'dustOff',
  'throwHands',
] as const;
/**
 * Whole-body acting for close-up scenes (sim/src/acting.ts has the poses): behind the wheel, on the
 * ground, in cuffs and on the back seat. Each holds until the next `do`.
 */
export const MOVES = [
  'sill',
  'dig',
  'papers',
  'readPaper',
  'palms',
  'leanOut',
  'wheel',
  'sign',
  'pullDoor',
  'seatOut',
  'pulledOut',
  'elbow',
  'kick',
  'zapped',
  'wristHeld',
  'pullFree',
  'rollOver',
  'cuffedSit',
  'lifted',
  'cuffedStand',
  'lift',
  'backSeat',
  'backSeatAway',
  'squareUp',
  'backOff',
  'begKneel',
  'sob',
  'laughBent',
  'outOfBreath',
  'dance',
  'stagger',
  'tantrum',
  'retch',
  'shiver',
  'peek',
  'shadowBox',
  'preach',
  'flex',
  'tieShoe',
  'sitDown',
  'getUp',
  'fallBack',
  'hugKnees',
  'cuffedKneel',
  'cuffedSulk',
  'handsOnWheel',
  'headOnWheel',
  'wheelDrum',
  'climbOut',
  'tumbleOut',
] as const;
export type Move = (typeof MOVES)[number];
/** Faces people can pull (client/src/render/expressionStyles.ts draws them). */
export const FACES = [
  'disbelief',
  'sheepish',
  'smug',
  'alarmed',
  'deadpan',
  'amused',
  'sideeye',
  'pleading',
  'disgusted',
  'confused',
  'exhausted',
  'relieved',
  'terrified',
  'panicked',
  'trembling',
  'frozen',
  'furious',
  'irritated',
  'resentful',
  'offended',
  'guilty',
  'evasive',
  'innocent',
  'forcedSmile',
  'sarcastic',
  'laughing',
  'goofy',
  'eyeRoll',
  'tearful',
  'devastated',
  'disappointed',
  'ashamed',
  'flirty',
  'impressed',
  'judgmental',
  'embarrassed',
  'yelling',
  'defiant',
  'hurt',
  'listening',
  'suspicious',
  'skeptical',
  'nervousLaugh',
  'caught',
  'scheming',
  'bragging',
  'bored',
  'spacedOut',
  'proud',
  'jealous',
  'gagging',
  'wincing',
  'sulking',
  'begging',
  'stunned',
  'chokingUp',
  'fuming',
  'fakeCrying',
  'whispering',
  'shushing',
  'mockShock',
  'remembering',
  'lightbulb',
  'sniffling',
  'starstruck',
  'lovestruck',
  'scoffing',
  'snarling',
  'dreading',
  'hopeful',
  'grateful',
  'bargaining',
  'stubborn',
  'bitingBack',
  'resigned',
  'delirious',
  'manic',
  'wailing',
] as const;
export type FaceName = (typeof FACES)[number];
/**
 * Beats: small things done on the words of a line, by whoever says it or whoever hears it. Head and
 * chest first, then the hands; the last four are the officer's own, seen in front of the bodycam.
 */
export const BEATS = [
  'nod',
  'nods',
  'shake',
  'chinUp',
  'lookDown',
  'lookAway',
  'headBack',
  'leanIn',
  'drawBack',
  'sag',
  'shrug',
  'palm',
  'fling',
  'chop',
  'chops',
  'point',
  'self',
  'thumb',
  'outThere',
  'wave',
  'stop',
  'slap',
  'brow',
  'give',
  'doubleTake',
  'scan',
  'lookUp',
  'noNo',
  'slowNod',
  'cock',
  'recoil',
  'bounce',
  'shift',
  'puff',
  'laugh',
  'flinch',
  'startle',
  'duck',
  'pushDoor',
  'twist',
  'openUp',
  'whoa',
  'plead',
  'rubHands',
  'scratch',
  'temple',
  'facepalm',
  'swear',
  'sweep',
  'roll',
  'thisBig',
  'pinch',
  'pointDown',
  'clap',
  'fistShake',
  'count',
  'wipeEyes',
  'cough',
  'watch',
  'rubNeckOnce',
  'beckon',
  'write',
  'radio',
  'paper',
] as const;
export type BeatName = (typeof BEATS)[number];

/**
 * The officer's own hands, seen in front of the bodycam: every move a line can ask for, and how long
 * after it starts it lands (seconds; the client draws them, gestureKeys.ts). See docs/staging.md.
 */
export const HANDS = {
  point: 0.3,
  pointHip: 0.28,
  pointDown: 0.34,
  pointAway: 0.42,
  thumbBack: 0.32,
  stop: 0.28,
  stopBoth: 0.3,
  handsUp: 0.42,
  turnRound: 0.35,
  keyTwist: 0.45,
  wheel: 0.4,
  dropIt: 0.36,
  crossWrists: 0.44,
  beckon: 0.3,
  crook: 0.34,
  shoo: 0.38,
  easyNow: 0.4,
  palm: 0.32,
  shrug: 0.34,
  fling: 0.3,
  chop: 0.3,
  chops: 0.3,
  self: 0.32,
  slap: 0.38,
  count: 0.34,
  wag: 0.3,
  watching: 0.34,
  hello: 0.3,
  thumbsUp: 0.32,
  okay: 0.32,
  followFinger: 0.4,
  knock: 0.28,
  radio: 0.36,
  handOut: 0.36,
  license: 0.34,
  notebook: 0.4,
  ticket: 0.5,
  watch: 0.5,
  gloves: 0.5,
  knuckles: 0.5,
  dustOff: 0.34,
  /** A pot plant held up on an open hand; and tipped, slowly, over a hard floor. */
  plant: 0.5,
  plantTip: 1.3,
} as const;
export type HandName = keyof typeof HANDS;

/** One beat of a line: `on` is the word (or words) of the line it lands on; left out, the line's start. */
export const LineBeatSchema = z
  .object({
    do: z.enum(BEATS).optional(),
    /** The officer's own hands do this. Theirs alone: whoever says the line. */
    hands: z.enum(Object.keys(HANDS) as [HandName, ...HandName[]]).optional(),
    /** Pulls this face from here on (null: lets the held face go). */
    face: z.enum(FACES).nullable().optional(),
    on: z.string().min(1).optional(),
    /** Seconds after that word. */
    late: z.number().min(0).max(5).optional(),
    /** Who does it, when it isn't the one talking: somebody listening. */
    who: z.string().optional(),
    hand: z.enum(['left', 'right']).optional(),
  })
  .strict()
  .refine(
    (b) => b.do !== undefined || b.face !== undefined || b.hands !== undefined,
    'a beat does something or pulls a face',
  );
export type LineBeat = z.infer<typeof LineBeatSchema>;

/**
 * A line's acting in one short string (docs/staging.md, "Acting"): faces and gestures in the order they
 * happen, `caught@badge, driver:sideeye, shrug@whatever, officer:count@two`. Null when something in it isn't a name.
 */
export function readActing(text: string): LineBeat[] | null {
  const out: LineBeat[] = [];
  for (const part of text.split(',')) {
    const m = /^\s*(?:([\w-]+):)?(\w+)(?:@(.+?))?\s*$/.exec(part);
    if (!m) return null;
    const [, who, name, on] = m;
    // The officer has no face or body here, only hands: `officer:count@two`.
    if (who === 'officer' && Object.hasOwn(HANDS, name!)) {
      out.push({ hands: name as HandName, who, ...(on ? { on } : {}) });
      continue;
    }
    const face = (FACES as readonly string[]).includes(name!);
    if (!face && !(BEATS as readonly string[]).includes(name!)) return null;
    out.push({
      ...(face ? { face: name as FaceName } : { do: name as BeatName }),
      ...(on ? { on } : {}),
      ...(who ? { who } : {}),
    });
  }
  return out;
}
export const ActingSchema = z.string().refine((t) => readActing(t) !== null, 'acting: not a face or gesture');

const ArmsS = z.enum(ARMS);
/** `do` takes either kind: an arms word leaves the body as it is. */
const DoingS = z.enum([...BODIES, ...ARMS]);
const DoS = z.enum([...BODIES, ...ARMS, ...GESTURES, ...MOVES, 'walk', 'look']);
export type Body = (typeof BODIES)[number];
export type Arms = z.infer<typeof ArmsS>;
export type Doing = z.infer<typeof DoingS>;
export type Gesture = (typeof GESTURES)[number];

/**
 * `who` is `driver`, `extra1`, `extra2` or a bystander's id. `to` is a person, `officer`, a piece's
 * id or a point of the place; it is who or what they walk to, look at, point at or turn to.
 */
const PersonActS = z
  .object({
    who: z.string(),
    do: DoS.optional(),
    arms: ArmsS.optional(),
    to: z.string().optional(),
    /** walk: how close they come (metres), and what they do when they get there. */
    stop: z.number().min(0).optional(),
    then: DoingS.optional(),
    /** walk: only while the officer isn't looking at them. */
    wary: z.literal(true).optional(),
    /** walk: how fast (m/s; an ordinary walk if left out). */
    pace: z.number().positive().max(4).optional(),
    /** walk: dragging the left leg. */
    limp: z.literal(true).optional(),
    /** walk: barely on their feet, 0 to 1: arms out for balance, weaving, stopping and rushing on. */
    stagger: z.number().min(0).max(1).optional(),
    /** From now on they twitch this much, 0 (not at all) to 1: head, shoulders, hands. */
    twitch: z.number().min(0).max(1).optional(),
    /** sit: height of the seat (0.45 a bench or couch, 0.75 a bar stool). */
    h: z.number().positive().optional(),
    /** point, look and the other short ones: for how long (seconds). */
    secs: z.number().positive().optional(),
    /** What is in the right hand from now on (null: nothing). */
    hold: z.string().nullable().optional(),
    /** Puts down what they hold: at their feet, or on the piece or point `to`. */
    put: z.literal(true).optional(),
    wear: z.string().optional(),
    unwear: z.string().optional(),
    /** The face they pull from now on, over whatever they would show (null: their own again). */
    face: z.enum(FACES).nullable().optional(),
  })
  .strict()
  .refine(
    (a) =>
      a.do ||
      a.arms ||
      a.hold !== undefined ||
      a.put ||
      a.wear ||
      a.unwear ||
      a.face !== undefined ||
      a.twitch !== undefined,
    'this act does nothing',
  )
  .refine((a) => (a.do !== 'walk' && a.do !== 'look') || a.to, 'walk and look need a "to"');
/** `set` is a word the piece knows (docs/staging.md), or `gone` / `here` for any piece. */
const PieceActS = z.object({ piece: z.string(), set: z.string() }).strict();
export const ActSchema = z.union([PersonActS, PieceActS]);
export type Act = z.infer<typeof ActSchema>;
export type PersonAct = z.infer<typeof PersonActS>;

const PieceS = z
  .object({
    /** Needed when an act changes it or a person goes to it. */
    id: z.string().optional(),
    /** Which model (see the client's `setKit.ts`). */
    kind: z.string(),
    /** A point of the place, or `suspectCar`. */
    at: z.string(),
    /** Metres from there, in the scene's own direction (for a car: +z ahead of it, +x its left side). */
    off: OffS.optional(),
    rotY: z.number().optional(),
    scale: z.number().positive().optional(),
    /** Not there at first: it appears when an act sets it to anything else. */
    gone: z.literal(true).optional(),
    /** Blocks people and bullets: a box this size standing on the spot. */
    solid: z.object({ w: z.number(), h: z.number(), d: z.number() }).strict().optional(),
    params: z.record(z.string(), z.unknown()).optional(),
    /** Only at these places (a call that can happen at several). */
    sites: z.array(z.string()).min(1).optional(),
    /** Only when this version of the story is the true one (the `id` of a `cast` entry). */
    version: z.string().optional(),
  })
  .strict();
export type StagePiece = z.infer<typeof PieceS>;

const PersonS = z
  .object({
    /** Starts here instead of their own start point. */
    at: z.string().optional(),
    off: OffS.optional(),
    do: DoingS.optional(),
    arms: ArmsS.optional(),
    h: z.number().positive().optional(),
    /** Who or what they face while doing it. */
    to: z.string().optional(),
    hold: z.string().optional(),
    wear: z.array(z.string()).optional(),
    /** Looks somewhere else whenever the officer looks at them. */
    shy: z.boolean().optional(),
    /** Keeps their back away from the officer: whatever is on it stays out of sight. */
    hidesBack: z.boolean().optional(),
    /** The leg they favour, all call long: they walk and run with a limp, and slower. */
    limp: z.enum(['L', 'R', 'LR']).optional(),
    /** Only at these places. */
    sites: z.array(z.string()).min(1).optional(),
    /** Laid over the rest when this version of the story is the true one. */
    versions: z
      .record(
        z.string(),
        z.object({ hold: z.string(), wear: z.array(z.string()), do: DoingS, arms: ArmsS }).partial(),
      )
      .optional(),
  })
  .strict();
export type StagePerson = z.infer<typeof PersonS>;

export const StageSchema = z
  .object({
    pieces: z.array(PieceS).optional(),
    people: z.record(z.string(), PersonS).optional(),
    /** Laid over the stopped car's own settings (`color`, `plate`, `type`, `wrecked`...). */
    car: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type Stage = z.infer<typeof StageSchema>;
