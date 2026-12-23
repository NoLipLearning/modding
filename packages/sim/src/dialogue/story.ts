import {
  type Intent,
  CommonDialogueSchema,
  fillText,
  sameAnswer,
  type EvidenceSource,
  type QuestionDef,
  type StoryDef,
} from '@ci/shared';
import commonJson from '../../../../content/dialogue/common.json' with { type: 'json' };
import { createRng } from '../rng';
import { lieMultiplier, rollPersonality } from '../driver/personality';
import type { Driver, World } from '../types';

/** The shared questions and lines (content/dialogue/common.json). */
export const COMMON = CommonDialogueSchema.parse(commonJson);

/** One fact of a suspect's story, and what the officer knows about it. */
export type StoryFact = {
  id: string;
  label: string;
  /** What is really so. */
  truth: string;
  /** What the suspect says when asked (the truth, unless they are lying). */
  claim: string;
  lying: boolean;
  /** Said out loud to the officer at some point. */
  said: boolean;
  /** Evidence the officer has seen: where from and what it shows. */
  ev: { src: EvidenceSource; text: string }[];
  /** The officer called out the lie (or a caught liar owned up). */
  caught: boolean;
};

/** A suspect's story for this call. */
export type Story = {
  vars: Record<string, string>;
  facts: StoryFact[];
  /** Which version of the story it is this time (the id of the rolled `cast` entry). */
  cast?: string;
  /** Dialogue's own dice (tells, answer wording), so talking never reshuffles the rest of the call. */
  rng: number;
};

/** Upper-cases the first letter, for an answer that starts with a filled-in value. */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Rolls a suspect's story from the call's `story` block. `which` keeps each suspect's dice apart.
 * Returns null on a call without a story.
 */
export function rollStory(world: World, d: Driver, which: number): Story | null {
  const def = world.incident.story;
  if (!def) return null;
  const rng = createRng((world.seed ^ (0x51a7e + which * 0x9e37)) >>> 0);
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(def.vars ?? {})) vars[k] = rng.pick(v);
  const cast = pickCast(
    def,
    d.intent,
    rng.next(),
    world.opts?.driverMode === 'asHappened',
    world.opts?.record,
  );
  for (const [k, v] of Object.entries(cast?.vars ?? {})) vars[k] = rng.pick(v);
  // First and last names go together as listed (the third first name has the third last name), so a
  // call has a dozen full names, not a hundred, and every line that says one can be recorded.
  const names = { ...def.vars, ...cast?.vars };
  const at = names.first?.indexOf(vars.first ?? '') ?? -1;
  if (at >= 0 && names.last) vars.last = names.last[at % names.last.length]!;
  // Vars may refer to vars ("{first} {last}"): fill twice so one level of nesting resolves.
  // Pinned vars (an on-view stop is for speeding) win over whatever was rolled.
  Object.assign(vars, world.opts?.storyVars);
  for (const k of Object.keys(vars)) vars[k] = fillText(fillText(vars[k]!, vars, true), vars, true);
  // His personality is rolled once the record is known (a stoner leans to the drinking cast).
  d.personality = rollPersonality(world, d.intent, vars.record ?? '');
  for (const [k, v] of Object.entries(def.byType?.[d.personality?.id ?? ''] ?? {}))
    if (world.opts?.storyVars?.[k] === undefined) vars[k] = rng.pick(v);
  const lieMult = lieMultiplier(d);
  const facts = def.facts.map((f): StoryFact => {
    const truth = fillText(typeof f.truth === 'string' ? f.truth : rng.pick(f.truth), vars, true);
    const odds = cast?.lies?.[f.id] ?? f.lieOdds;
    const forced = f.id === 'car' && world.twists.includes('liesCar');
    const lies = (f.lie ?? []).map((l) => fillText(l, vars, true)).filter((l) => !sameAnswer(l, truth));
    const lying = lies.length > 0 && (forced || rng.next() < (odds?.[d.intent] ?? 0) * lieMult);
    return {
      id: f.id,
      label: f.label,
      truth,
      claim: lying ? rng.pick(lies) : truth,
      lying,
      said: false,
      ev: [],
      caught: false,
    };
  });
  // What the officer knows before saying a word (the plate return in the dispatch call).
  for (const src of def.known ?? [])
    for (const f of facts) {
      const raw = def.facts.find((x) => x.id === f.id)?.evidence?.[src];
      const text = raw ? cap(fillText(raw, { ...vars, truth: f.truth })) : '';
      if (text.trim()) f.ev.push({ src, text });
    }
  return { vars, facts, ...(cast ? { cast: cast.id } : {}), rng: rng.state() };
}

function pickCast(def: StoryDef, intent: Intent, r: number, asHappened = false, pinned?: string) {
  const list = def.cast ?? [];
  if (!list.length) return null;
  const pin = pinned ? list.find((c) => c.id === pinned) : undefined;
  if (pin) return pin;
  const fixed = asHappened ? list.find((c) => c.asHappened) : undefined;
  if (fixed) return fixed;
  const weights = list.map((c) => c.weight?.[intent] ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r * total;
  for (let i = 0; i < list.length; i++) {
    x -= weights[i]!;
    if (x < 0) return list[i]!;
  }
  return list[list.length - 1]!;
}

/** Runs `fn` with the story's own dice, saving where they got to. */
export function withStoryRng<T>(story: Story, fn: (rng: ReturnType<typeof createRng>) => T): T {
  const rng = createRng(0);
  rng.setState(story.rng);
  const out = fn(rng);
  story.rng = rng.state();
  return out;
}

/** Every question this call offers, shared ones first (in the call's chosen order), then its own. */
export function questionsFor(world: World): QuestionDef[] {
  const def = world.incident.story;
  if (!def) return [];
  const has = new Set(def.facts.map((f) => f.id));
  const own = def.questions;
  // A call's `common` list is the order, and may name its own questions too (to lead with one).
  const named = def.common
    ? def.common
        .map((id) => own.find((o) => o.id === id) ?? COMMON.questions.find((q) => q.id === id))
        .filter((q) => !!q)
    : COMMON.questions.filter((q) => (q.fact ? has.has(q.fact) : true));
  // A call's own question replaces a shared one with the same id.
  const rest = own.filter((o) => !named.some((q) => q.id === o.id));
  return [...named.map((q) => own.find((o) => o.id === q.id) ?? q), ...rest];
}

export const questionById = (world: World, id: string): QuestionDef | undefined =>
  questionsFor(world).find((q) => q.id === id);

/** Fills a story line: the story's vars, plus {claim} and {truth} for one fact. */
export function storyText(story: Story, text: string, fact?: StoryFact): string {
  const vars = fact ? { ...story.vars, claim: fact.claim, truth: fact.truth } : story.vars;
  return cap(fillText(text, vars));
}

/** A fact the officer can call out: said, contradicted by evidence, and not dealt with yet. */
export function contradicted(f: StoryFact): boolean {
  return f.said && !f.caught && f.ev.length > 0 && !sameAnswer(f.claim, f.truth);
}

/** The facts the officer has some note on, for the notebook. */
export const notedFacts = (story: Story | null): StoryFact[] =>
  story ? story.facts.filter((f) => f.said || f.ev.length > 0) : [];
