import { z } from 'zod';
import { ActingSchema, ActSchema, LineBeatSchema } from './stage';

/**
 * Scene scripts: conversations that play in order, line by line, with the player's choices branching
 * them. Any call can have some (`scenes`), and the Real Calls (content/real) are built around one.
 * They exist because people need to say particular things at particular moments, answering each other,
 * which lines drawn one at a time from a pool can't do. How they play is in `packages/sim/src/scene.ts`;
 * how to write one is in docs/scenes.md.
 */

const At = z.object({ x: z.number(), y: z.number(), z: z.number() });

/** Small things a person does with their body while the script runs (see `scenePose` in the sim). */
export const SCENE_POSES = ['chest', 'phone', 'reachOver', 'eat', 'none'] as const;
export const SCENE_SOUNDS = ['phone', 'carDoor', 'crinkle', 'squish'] as const;
export const SCENE_PROPS = ['cake'] as const;
export const SCENE_ACTS = [
  'exit',
  'pull',
  'handsUp',
  'giveUp',
  'kneel',
  'layDown',
  'load',
  'run',
  'reach',
  'gone',
  'wake',
  'aid',
  'disarm',
  'attack',
  'getUp',
  'shootout',
  'blown',
  'slip',
] as const;

/** What a script can ask about without raising a flag for it. Anything else in an `if` is a flag. */
export const SCENE_WORDS = [
  // How the main suspect came to the call.
  'drunk',
  'nervous',
  'hostile',
  'calm',
  // What he will do (rolled in secret).
  'fight',
  'comply',
  'flee',
  // He has told the officer something that isn't true.
  'lied',
  // What he is doing now.
  'asleep',
  'seated',
  'standing',
  'handsUp',
  'kneeling',
  'prone',
  'cuffed',
  'down',
  'armed',
  // A bullet has hit him, whether or not he is still standing.
  'shot',
  // The officer has something drawn.
  'gunOut',
  // An officer is behind the wheel of the patrol car.
  'driving',
  // More than one player.
  'coop',
  // Three of them or more, and four.
  'crew3',
  'crew4',
] as const;
export type SceneWord = (typeof SCENE_WORDS)[number];

/** Why a script stopped: what the player (or the suspect) did that it wasn't written for. */
export const SCENE_CAUSES = ['gun', 'shot', 'tased', 'hit', 'cuffed', 'order', 'ran', 'weapon'] as const;
export type SceneCause = (typeof SCENE_CAUSES)[number];

/**
 * "drunk", "!drunk", a flag's name, or a list that must all hold. Also `type:stoner` (the driver's
 * personality), `var:record=warrant` (a rolled word of the call's story) and `broke:window` (that scene was cut short).
 */
const If = z.union([z.string(), z.array(z.string()).min(1)]);
export type SceneIf = z.infer<typeof If>;
/** One wording, or several to pick from (each run of the call uses one). */
const Words = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);
const Only = { if: If.optional() };

/** What can be all over a bodycam. */
export const MUCK_KINDS = ['dye', 'sugar'] as const;
export type MuckKind = (typeof MUCK_KINDS)[number];

export const SceneStepSchema = z.union([
  /**
   * Someone speaks. `who`: officer, driver (the main suspect), extra1 to extra3, dispatch, unit14 (on
   * the radio), `phone:name` (a voice out of a phone), or a bystander's id. `gap`: the silence before it in seconds (a third of a second if left out; 0 when
   * the line before was cut off by this one). `over`: starts this many seconds before the last line ends,
   * and both are heard (people shouting at once).
   */
  z
    .object({
      who: z.string(),
      say: Words,
      gap: z.number().min(0).optional(),
      over: z.number().min(0.2).max(4).optional(),
      /** Said again: the second recording of it, the third... (the first plays if there is none). */
      take: z.number().int().min(2).max(9).optional(),
      /** How loud, for a line that is yelled or muttered: 3 a real shout. Left out, the words decide. */
      loud: z.number().min(0.2).max(4).optional(),
      /** What they (and whoever is listening) do on the words: docs/staging.md. */
      beats: z.array(LineBeatSchema).optional(),
      /** The same in short, for the ordinary calls: `caught@badge, driver:sideeye`. */
      acting: ActingSchema.optional(),
      ...Only,
    })
    .strict(),
  /** Nobody says anything. */
  z.object({ wait: z.number().positive(), ...Only }).strict(),
  /** Nothing more happens until this holds (a flag, `prone`, `cuffed`...), or for `max` seconds at most. */
  z.object({ until: If, max: z.number().positive().optional(), ...Only }).strict(),
  /** The stopped car leaves by one of the call's routes (`stopCar`); flag `arrived:name` when it gets there. */
  z
    .object({
      drive: z.string(),
      /** Who is at the wheel when it isn't its driver: `officer` (whoever made the last choice) or a bystander's id. */
      by: z.string().optional(),
      ...Only,
    })
    .strict(),
  /** What comes through on this call (`passing`) sets off; flag `passed` when it is clear. */
  z.object({ pass: z.literal(true), ...Only }).strict(),
  /** The driver's window: 0 open, 1 shut. It takes a couple of seconds. */
  z.object({ window: z.number().min(0).max(1), ...Only }).strict(),
  /** The patrol car's siren, on or off. The player can still work it. */
  z.object({ siren: z.boolean(), ...Only }).strict(),
  /** The main suspect does something, or one of the others (`who`: extra1 to extra3). */
  z
    .object({
      do: z.enum(SCENE_ACTS),
      who: z
        .string()
        .regex(/^extra[1-3]$/)
        .optional(),
      ...Only,
    })
    .strict(),
  z.object({ pose: z.enum(SCENE_POSES), ...Only }).strict(),
  /**
   * The bodycam goes dark, or comes back. `later` (with `off`): the call skips ahead, and the dark says
   * when and where it picks up, as "10:02 AM, Quarry Road". Without it the officer has switched it off.
   */
  z.object({ cam: z.enum(['off', 'on']), later: z.string().optional(), ...Only }).strict(),
  /**
   * While the bodycam is dark: puts people somewhere else (`officer` is every officer, side by side), for
   * a call that carries on at another place or later in the day. `look`: what the officers then face. `clock`:
   * the time of day the bodycam shows from then on (HH:MM:SS).
   * Whoever is moved stands up, with nothing going on.
   */
  z
    .object({
      place: z.record(z.string(), z.string()),
      look: z.string().optional(),
      clock: z
        .string()
        .regex(/^\d\d:\d\d:\d\d$/)
        .optional(),
      ...Only,
    })
    .strict(),
  /** Moves a prop from the scene's `props`. */
  z.object({ prop: z.string(), to: At, ...Only }).strict(),
  z.object({ sound: z.enum(SCENE_SOUNDS), ...Only }).strict(),
  /** It goes all over the bodycam of every officer within `range` metres of `at` (sim `muck.ts`). */
  z.object({ splat: z.enum(MUCK_KINDS), at: z.string(), range: z.number().positive(), ...Only }).strict(),
  /** Remembers something. `in`: that many seconds from now, whatever becomes of the scene (a safe on a timer). */
  z.object({ flag: z.string(), in: z.number().positive().optional(), ...Only }).strict(),
  /** Someone does something, or a piece of the scene changes (see stage.ts and docs/staging.md). */
  z.object({ act: ActSchema, ...Only }).strict(),
]);
export type SceneStep = z.infer<typeof SceneStepSchema>;

export const SceneChoiceSchema = z
  .object({
    /** What the player reads (short). */
    label: z.string().min(1).max(52),
    /** What the officer then says; left out, he says nothing and just does it. */
    say: z.string().optional(),
    beats: z.array(LineBeatSchema).optional(),
    acting: ActingSchema.optional(),
    /** An order or a talk key that means the same thing ("out", "ticket"), so giving it picks this choice. */
    cmd: z.string().optional(),
    /** Done with the hands: the use key does it too, standing beside them. */
    use: z.literal(true).optional(),
    /** With `use`: the point, person or piece it is done at, when that isn't whoever the scene is with. */
    at: z.string().optional(),
    /** Asked once, then gone: for a side question that comes back to the same choice. */
    once: z.literal(true).optional(),
    /** Only for the officer who lost the last `duel` on this call (anybody, when there was none). */
    loser: z.literal(true).optional(),
    /**
     * With two officers or more, every one of them has to take hold (F) before it happens (sim `heave.ts`). What
     * the person says as the second, third and fourth hand lands; may be empty. For a `use` choice.
     */
    together: z.array(z.string()).max(3).optional(),
    next: z.string(),
    ...Only,
  })
  .strict();
export type SceneChoice = z.infer<typeof SceneChoiceSchema>;

export const SceneNodeSchema = z
  .object({
    /** It travels in a co-op player's message when they choose, which takes only these letters. */
    id: z.string().regex(/^[\w-]{1,40}$/),
    steps: z.array(SceneStepSchema),
    /** The player decides. `silence`: what happens if they say nothing for this long. */
    fork: z
      .object({
        /** At most four are on offer at a time: the first four that fit. */
        choices: z.array(SceneChoiceSchema).min(1).max(8),
        silence: z.object({ after: z.number().positive(), next: z.string() }).strict().optional(),
        /**
         * Rock, paper, scissors between the officers (two or more): the three choices are the three hands, in
         * that order. Everybody picks one unseen, then they are all shown. Whoever is left losing goes to the
         * choices' `next`; a draw, or more than one still losing, goes to `tie`, which leads back here.
         */
        duel: z.object({ tie: z.string() }).strict().optional(),
      })
      .strict()
      .optional(),
    next: z.string().optional(),
    /** The first of these whose `if` holds (the last needs none). */
    branch: z
      .array(z.object({ next: z.string(), ...Only }).strict())
      .min(2)
      .optional(),
    /** One of these, by the luck of the call. */
    random: z.array(z.string()).min(2).optional(),
    /** The scene is finished, and so is the call, this many seconds later. */
    end: z.number().min(0).optional(),
    /** With `end`: how the call goes on the record. Left out, it is simply over. */
    reason: z.enum(['cleared', 'warned', 'ticketed']).optional(),
    /** The scene is finished; the call goes on by the game's ordinary rules. */
    done: z.literal(true).optional(),
  })
  .strict();
export type SceneNode = z.infer<typeof SceneNodeSchema>;

const Lines = z.array(z.string().min(1)).min(1);

/** `condition`: the call's own condition language (schemas.ts), for starting on an event. */
export const sceneSchema = <C extends z.ZodType>(condition: C) =>
  z
    .object({
      id: z.string(),
      /** Who it is with: they must be near, and it stops if they are hurt. Default the main suspect. */
      with: z.string().optional(),
      /** It plays even when that person is dead or has left: whatever they would say is left out. */
      anyway: z.literal(true).optional(),
      /** It starts when the officer is this close to them (metres, default 4)... */
      within: z.number().positive().optional(),
      /** ...and this holds, */
      if: If.optional(),
      /** With a second officer free to have this talk while another one is going on, this instead of `if`. */
      beside: If.optional(),
      /** ...and so does this. */
      when: condition.optional(),
      /** The talk keys do nothing until it has started (a call built around its opening scene). */
      first: z.literal(true).optional(),
      /** People act out what they say: a line with no `beats` gets some from its words. */
      acted: z.literal(true).optional(),
      /** Does nothing any more: plain talk is equally loud in every scene and outside them (`voiceTone.ts`). */
      talk: z.number().min(0.2).max(1).optional(),
      start: z.string(),
      nodes: z.array(SceneNodeSchema).min(1),
      /** An order that has its own part: he is ordered (and does it or not), then that part plays. */
      orders: z.record(z.string(), z.string()).optional(),
      /** The officer walks off further than `dist`: the scene waits, and these are said after him. */
      away: z.object({ dist: z.number().positive(), lines: Lines }).strict().optional(),
      /**
       * The officer comes closer than `dist`: one of these is said (once each, in order) and then nothing
       * for a while, or until the officer backs off. Someone set on running does, if they stay that close.
       */
      close: z.object({ dist: z.number().positive(), lines: Lines }).strict().optional(),
      /** One of these is said when the player goes off script, by what they did (`any` for the rest). */
      broken: z.partialRecord(z.enum([...SCENE_CAUSES, 'any']), Lines).optional(),
      /** Things that would stop the scene, but don't stop this one. */
      ignores: z.array(z.enum(SCENE_CAUSES)).optional(),
      /** He does nothing he is told in this scene: an order is given, he answers with a `refuse` line, and it goes on. */
      stubborn: z.literal(true).optional(),
      props: z.record(z.string(), z.object({ kind: z.enum(SCENE_PROPS), at: At }).strict()).optional(),
    })
    .strict()
    .superRefine((s, ctx) => {
      for (const message of sceneFaults(s))
        ctx.addIssue({ code: 'custom', message: `scene ${s.id}: ${message}` });
    });

type Shape = {
  start: string;
  nodes: readonly SceneNode[];
  props?: Record<string, unknown> | undefined;
  orders?: Record<string, string> | undefined;
};

/** A voice out of somebody's phone: heard at the main suspect, belonging to nobody at the call. */
export const isPhoneVoice = (who: string | undefined): boolean => !!who?.startsWith('phone:');

/** Where a node can lead. */
export const sceneExits = (n: SceneNode): string[] => [
  ...(n.next ? [n.next] : []),
  ...(n.branch ?? []).map((b) => b.next),
  ...(n.random ?? []),
  ...(n.fork?.choices ?? []).map((c) => c.next),
  ...(n.fork?.silence ? [n.fork.silence.next] : []),
  ...(n.fork?.duel ? [n.fork.duel.tie] : []),
];

/** Mistakes in a script: links to nowhere, parts nothing leads to, loops, dead ends, unknown props. */
export function sceneFaults(s: Shape): string[] {
  const out: string[] = [];
  const byId = new Map(s.nodes.map((n) => [n.id, n]));
  if (byId.size !== s.nodes.length) out.push('two parts have the same id');
  const starts = [s.start, ...Object.values(s.orders ?? {})];
  for (const id of starts) if (!byId.has(id)) out.push(`it leads to "${id}", which doesn't exist`);
  for (const n of s.nodes) {
    for (const to of sceneExits(n))
      if (!byId.has(to)) out.push(`"${n.id}" leads to "${to}", which doesn't exist`);
    const ways = [n.fork, n.next, n.branch, n.random, n.end, n.done].filter((x) => x !== undefined).length;
    if (ways !== 1) out.push(`"${n.id}" needs exactly one of fork, next, branch, random, end or done`);
    if (n.reason && n.end === undefined) out.push(`"${n.id}" has a reason but no end`);
    if (n.branch?.at(-1)?.if !== undefined) out.push(`the last branch of "${n.id}" must have no "if"`);
    if (n.fork?.choices.every((c) => c.if !== undefined) && !n.fork.silence)
      out.push(`every choice in "${n.id}" has an "if", so it needs a silence too`);
    if (n.fork?.duel && n.fork.choices.length !== 3)
      out.push(`"${n.id}" is a duel, so it needs three choices`);
    for (const st of n.steps)
      if ('prop' in st && !s.props?.[st.prop]) out.push(`"${n.id}" moves "${st.prop}", which isn't a prop`);
  }
  // Every part is reached, and nothing goes round in a circle without the player choosing to.
  const seen = new Set<string>();
  const todo = [...starts];
  while (todo.length) {
    const n = byId.get(todo.pop()!);
    if (!n || seen.has(n.id)) continue;
    seen.add(n.id);
    todo.push(...sceneExits(n));
  }
  for (const n of s.nodes) if (!seen.has(n.id)) out.push(`nothing leads to "${n.id}"`);
  for (const n of s.nodes) {
    const trail = new Set<string>();
    let at: SceneNode | undefined = n;
    while (at?.next && !trail.has(at.id)) {
      trail.add(at.id);
      at = byId.get(at.next);
    }
    if (at && trail.has(at.id)) {
      out.push(`"${n.id}" goes round in circles`);
      break;
    }
  }
  return out;
}
