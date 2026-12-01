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
  const cast = pickCast(def, d.intent, rng.next());
  for (const [k, v] of Object.entries(cast?.vars ?? {})) vars[k] = rng.pick(v);
  // Vars may refer to vars ("{first} {last}"): fill twice so one level of nesting resolves.
  for (const k of Object.keys(vars)) vars[k] = fillText(fillText(vars[k]!, vars), vars);
  const facts = def.facts.map((f): StoryFact => {
    const truth = fillText(typeof f.truth === 'string' ? f.truth : rng.pick(f.truth), vars);
    const odds = cast?.lies?.[f.id] ?? f.lieOdds;
    const forced = f.id === 'car' && world.twists.includes('liesCar');
    const lies = (f.lie ?? []).map((l) => fillText(l, vars)).filter((l) => !sameAnswer(l, truth));
    const lying = lies.length > 0 && (forced || rng.next() < (odds?.[d.intent] ?? 0));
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
  return { vars, facts, rng: rng.state() };
}

function pickCast(def: StoryDef, intent: Intent, r: number) {
  const list = def.cast ?? [];
  if (!list.length) return null;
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
  const common = def.common
    ? def.common.map((id) => COMMON.questions.find((q) => q.id === id)).filter((q) => !!q)
    : COMMON.questions.filter((q) => (q.fact ? has.has(q.fact) : true));
  const own = def.questions;
  // A call's own question replaces a shared one with the same id.
  return [...common.filter((q) => !own.some((o) => o.id === q.id)), ...own];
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
