import { z } from 'zod';

/**
 * Conversations as data (see docs/dialogue.md): a suspect's story, rolled when the call starts, and
 * the questions that ask about it. Text can use {var} for any story var, and in answers {claim}
 * (what the suspect says the fact is) and {truth} (what it really is).
 */

/** Where the truth about a fact can turn up. */
export const EVIDENCE_SOURCES = [
  'license',
  'plate',
  'search',
  'near',
  'witness',
  'dispatch',
  'tests',
] as const;
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

/** How an officer would put each source in the notebook. */
export const EVIDENCE_LABEL: Record<EvidenceSource, string> = {
  license: 'ID',
  plate: 'Plate',
  search: 'Pat-down',
  near: 'Up close',
  witness: 'Witness',
  dispatch: 'Dispatch',
  tests: 'Sobriety test',
};

const Odds = z.object({ fight: z.number(), comply: z.number(), flee: z.number() }).strict();
const Lines = z.array(z.string().min(1)).min(1);

export const FactSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
    /** Shown in the notebook ("Name", "Coming from"). */
    label: z.string(),
    /** The real value; one is picked if there are several. */
    truth: z.union([z.string(), Lines]),
    /** What they claim instead when they lie. Left out: this fact is never lied about. */
    lie: Lines.optional(),
    /** Chance of lying by intent (default: never). */
    lieOdds: Odds.optional(),
    /** What each source shows: the truth, worded for the notebook. */
    evidence: z.partialRecord(z.enum(EVIDENCE_SOURCES), z.string()).optional(),
    /** The officer calling out the lie once the evidence contradicts it. */
    callout: z.string().optional(),
    /** A caught liar owning up. */
    confess: Lines.optional(),
  })
  .strict();
export type FactDef = z.infer<typeof FactSchema>;

export const QuestionSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
    /** Short label for the quick list and wheel. */
    label: z.string(),
    /** What the officer says. */
    text: z.string(),
    /** The fact it asks about. Without one it is small talk: `truth` lines are the only answers. */
    fact: z.string().optional(),
    truth: Lines,
    lie: Lines.optional(),
    /** Questions this one leads on to (offered next, marked NEW). */
    opens: z.array(z.string()).optional(),
    /** Only offered once these have been asked. */
    needs: z.array(z.string()).optional(),
    /** Asking it hands the officer this evidence (e.g. the license question gives the ID). */
    gives: z.enum(EVIDENCE_SOURCES).optional(),
  })
  .strict();
export type QuestionDef = z.infer<typeof QuestionSchema>;

/** Var values may be empty: an empty evidence text means that source shows nothing. */
const VarValues = z.array(z.string()).min(1);

/**
 * One version of who the suspect is. Its vars sit on top of the story's; `lies` replaces a fact's
 * lie odds for this version (the man with the warrant lies about his name, his cousin doesn't).
 */
export const CastSchema = z
  .object({
    /** A name for this version (a run can be pinned to it). */
    id: z.string().optional(),
    /** The version a run "as it happened" gets. */
    asHappened: z.boolean().optional(),
    /** How likely this version is, by intent (default 1 each). */
    weight: Odds.optional(),
    vars: z.record(z.string(), VarValues),
    lies: z.record(z.string(), Odds).optional(),
  })
  .strict();

export const StorySchema = z
  .object({
    vars: z.record(z.string(), VarValues).optional(),
    /** Vars that go with who the driver turns out to be, by personality id (what he was stopped for). */
    byType: z.record(z.string(), z.record(z.string(), VarValues)).optional(),
    /** Evidence the officer has from the start (the plate return in the dispatch call). */
    known: z.array(z.enum(EVIDENCE_SOURCES)).optional(),
    /** Versions of the suspect; one is picked by intent. */
    cast: z.array(CastSchema).optional(),
    facts: z.array(FactSchema).default([]),
    questions: z.array(QuestionSchema).default([]),
    /**
     * Shared questions (content/dialogue/common.json) this call offers, in order. Left out: every
     * shared question whose fact the story has, plus the ones about no fact.
     */
    common: z.array(z.string()).optional(),
    /**
     * Bystanders who saw something, by civilian id: what each says when asked "What did you see?".
     * Asking one turns up every fact's `witness` evidence.
     */
    witnesses: z.record(z.string(), Lines).optional(),
  })
  .strict();
export type StoryDef = z.infer<typeof StorySchema>;

const ByMood = z.object({ calm: Lines, nervous: Lines, drunk: Lines, hostile: Lines }).strict();

export const CommonDialogueSchema = z
  .object({
    questions: z.array(QuestionSchema),
    /** Generic lines for every story: how tells sound, pressure, being accused. */
    lines: z
      .object({
        hesitate: Lines,
        overshare: Lines,
        accuseLiar: Lines,
        accuseHonest: Lines,
        accuseDenies: Lines,
        caughtRun: Lines,
        caughtAngry: Lines,
      })
      .strict(),
    /**
     * Tiny reactions that do not take the floor: what each mood drops in while the officer talks,
     * and what the officer says when a long answer ends and the player has picked nothing.
     */
    reactions: z
      .object({ calm: Lines, nervous: Lines, drunk: Lines, hostile: Lines, officer: Lines })
      .strict(),
    /**
     * Mic mode talk that is not an order or a question: what the officer says (a few ways) and how
     * each mood answers. A personality can answer in its own words first (chat moments).
     */
    chat: z
      .object({
        officer: z.object({ insult: Lines, thanks: Lines, sorry: Lines, small: Lines }).strict(),
        reply: z.object({ insult: ByMood, thanks: ByMood, sorry: ByMood, small: ByMood }).strict(),
      })
      .strict(),
    /** Cut off by the officer's question mid-answer: how each mood takes it (a word under his line). */
    interruptions: z.object({ calm: Lines, nervous: Lines, drunk: Lines, hostile: Lines }).strict(),
    /** A flustered person picking their answer back up after being cut off. */
    lostPlace: Lines,
    /** What the two moods that do it say when they cut into a long line of the officer's. */
    buttIn: z.object({ hostile: Lines, drunk: Lines }).strict(),
    /**
     * Saying nothing is a move: what someone says after about six seconds of the officer just
     * looking at them. A liar fills the silence; otherwise it goes by mood.
     */
    silence: z.object({ liar: Lines, calm: Lines, nervous: Lines, drunk: Lines, hostile: Lines }).strict(),
    /** After about twenty seconds with nothing said to them: the person asks what happens now. */
    prompts: z.object({ calm: Lines, nervous: Lines, drunk: Lines, hostile: Lines }).strict(),
    /** The same from somebody in handcuffs, and the first thing they say as the cuffs go on. */
    cuffed: ByMood,
    cuffing: ByMood,
    /** Said when the player takes his time over a choice in a scene. */
    waiting: ByMood,
    /**
     * Remarks on what the officer does (step 6): a weapon out on someone doing as they are told,
     * backup being called, a search that found nothing. By mood.
     */
    comments: z.object({ drawn: ByMood, backup: ByMood, searchClean: ByMood, goodCop: ByMood }).strict(),
    /** Two officers asked at once (step 8): said before answering the second. */
    oneAtATime: ByMood,
    /** Asked something they have already answered (step 7): what each mood says to that. */
    alreadyAsked: ByMood,
    /** The officer's generic "are you lying to me" line. */
    accuse: z.object({ label: z.string(), text: z.string() }).strict(),
    /** The officer asking a bystander what they saw. */
    witness: z.object({ label: z.string(), text: z.string() }).strict(),
  })
  .strict();
export type CommonDialogue = z.infer<typeof CommonDialogueSchema>;

/** Fills {name} placeholders from `vars`; unknown names are left as they are. */
export function fillText(text: string, vars: Readonly<Record<string, string>>, piece = false): string {
  // A value that opens a sentence gets its capital letter ("Honestly? Nothing.").
  // One that ends its own sentence takes the line's full stop with it ("Small ones." not "Small ones..").
  return text.replace(/\{(\w+)\}([.,!?]?)/g, (_, k: string, after: string, at: number) => {
    const known = vars[k];
    if (known === undefined) return `{${k}}${after}`;
    const v =
      /[.!?]$/.test(known) && after ? (after === ',' ? known.slice(0, -1) + ',' : known) : known + after;
    return (at === 0 && !piece) || /[.!?]\s+$/.test(text.slice(0, at))
      ? v.charAt(0).toUpperCase() + v.slice(1)
      : v;
  });
}

/** Loose comparison for a claim against evidence ("Marcus Hale" vs "marcus hale."). */
export const sameAnswer = (a: string, b: string): boolean =>
  a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
