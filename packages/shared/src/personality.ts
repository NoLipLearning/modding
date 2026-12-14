import { z } from 'zod';

/**
 * Driver personalities (docs/traffic-stop.md): who the driver is as a person, apart from what he is
 * hiding. Rolled once per run, each one nudges the mood, how often he lies, how he talks at the key
 * moments of a stop and which tells he shows while seated.
 */

/** Things a seated driver does that the officer can see (the cue bar words them). */
export const SEAT_TELLS = ['grip', 'glance', 'drift', 'film', 'eat', 'clock'] as const;
export type SeatTell = (typeof SEAT_TELLS)[number];

/** What the cue bar says while a seated tell shows. */
export const SEAT_TELL_CUE: Record<SeatTell, string> = {
  grip: 'gripping the wheel',
  glance: 'glancing at the passenger seat',
  drift: 'hand drifting out of sight',
  film: 'filming you',
  eat: 'eating',
  clock: 'checking the time',
};

/** The moments a personality can speak for. Anything not listed falls back to the shared lines. */
export const PERSONALITY_MOMENTS = [
  /** The officer reaches the window. */
  'greet',
  /** Said before / after his answer to "Know why I stopped you?". */
  'whyPrefix',
  'whySuffix',
  /** Handing the license over, and refusing to. */
  'licenseOk',
  'licenseRefuse',
  /** Giving in after refusing. */
  'licenseRelent',
  /** The officer explains the stop (the first time, then again). */
  'explain',
  'explainAgain',
  /** Dispatch's answer comes back: a real problem, and a clean record. */
  'recordBad',
  'recordClean',
  'warn',
  'warnBad',
  'ticket',
  /** Told to step out. */
  'out',
  /** Told he is under arrest. */
  'arrest',
  /** Talking to nobody while the officer is away at the patrol car. */
  'idle',
  /** Said to by the officer (mic mode): an insult, thanks, an apology, small talk. */
  'chatInsult',
  'chatThanks',
  'chatSorry',
  'chatSmall',
] as const;
export type PersonalityMoment = (typeof PERSONALITY_MOMENTS)[number];

const Lines = z.array(z.string().min(1)).min(1);
const MoodOffsets = z
  .object({
    fear: z.number().optional(),
    anger: z.number().optional(),
    panic: z.number().optional(),
    deception: z.number().optional(),
  })
  .strict();

/** A quick answer to a question the person asked: what the officer says and how it lands. */
const BackAnswerSchema = z
  .object({
    /** The short label on the quick list. */
    label: z.string().min(1).max(24),
    say: z.string().min(1),
    /** What he says back (nothing: he just takes it). */
    reply: z.string().min(1).optional(),
    anger: z.number().optional(),
    panic: z.number().optional(),
    fear: z.number().optional(),
  })
  .strict();
export const QuestionBackSchema = z
  .object({ ask: z.string().min(1), answers: z.array(BackAnswerSchema).min(2).max(3) })
  .strict();
export type QuestionBack = z.infer<typeof QuestionBackSchema>;

export const PersonalitySchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
    /** Shown in the review. */
    name: z.string(),
    /** The note the officer jots in the notebook once they have met him. */
    vibe: z.string(),
    /** How likely he is; every part multiplies (default 1). */
    weight: z
      .object({
        base: z.number().optional(),
        intent: z.object({ fight: z.number(), comply: z.number(), flee: z.number() }).partial().optional(),
        record: z.record(z.string(), z.number()).optional(),
      })
      .strict()
      .default({}),
    /** Added to the mood the intent starts with. */
    mood: MoodOffsets.default({}),
    /** Multiplies every fact's lie odds. */
    lieOdds: z.number().default(1),
    /** Tells he shows whether or not he is hiding anything (an honest nervous man still shows them). */
    seatTells: z.array(z.enum(SEAT_TELLS)).default([]),
    /** Seconds between seated tells, as [min, max] (default [5, 11]). */
    tellEvery: z.tuple([z.number(), z.number()]).optional(),
    /** Refuses the license this many times before handing it over (explaining the stop ends it sooner). */
    refuseLicense: z.number().int().default(0),
    /** Folds when dispatch's answer comes back. */
    foldsOnRecord: z.boolean().default(false),
    lines: z.partialRecord(z.enum(PERSONALITY_MOMENTS), Lines).default({}),
    /** Things he brings up on his own when the talk goes quiet (dialogue step 6). */
    unasked: Lines.optional(),
    /** Questions he asks the officer, each with the quick answers the player can pick from. */
    questionsBack: z.array(QuestionBackSchema).optional(),
  })
  .strict();
export type PersonalityDef = z.infer<typeof PersonalitySchema>;

/**
 * A hook: one thing a person is a bit obsessed with (their cat, crypto, their mom). It rides on top
 * of any personality, so two people of the same type still talk about different things.
 */
export const HookSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
    name: z.string(),
    /** What they say when the officer makes small talk. */
    small: Lines,
    /** Things they bring up on their own when the talk goes quiet. */
    unasked: Lines,
  })
  .strict();
export type HookDef = z.infer<typeof HookSchema>;
export const HooksFileSchema = z.object({ hooks: z.array(HookSchema).min(1) }).strict();

export const PersonalitiesFileSchema = z
  .object({ personalities: z.array(PersonalitySchema).min(1) })
  .strict();
