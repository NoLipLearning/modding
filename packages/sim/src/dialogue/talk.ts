import { dist2d, fillText, type EvidenceSource } from '@ci/shared';
import { driverSay, dropPhone, setState } from '../driver/actions';
import { freshLine } from '../driver/lines';
import { aggression, bump } from '../driver/mood';
import { defOf, flavourWhy, hookOf, licenseLines, pickFresh, refusesLicense } from '../driver/personality';
import { civActive, civSay } from '../civilians/ai';
import { commandTarget } from '../civilians/target';
import type { Civilian, DriverState, World } from '../types';
import {
  COMMON,
  contradicted,
  questionById,
  storyText,
  withStoryRng,
  type Story,
  type StoryFact,
} from './story';
import { officerMayTalk, say, talkDoneAt } from './floor';
import { firmly, saidAlready } from './onekey';
import { huh } from './hearing';
import { callback, chatVariant } from './personal';
import { checkin, type Turn } from './checkin';
import { chance } from './beats';
import { answerBack } from './unasked';

/**
 * Talking with a suspect who has a story (docs/dialogue.md): questions and their answers, the
 * tells a lie can come with, evidence turning up, and calling a lie out. Works on `world.driver`,
 * so `asSuspect` points it at whichever suspect the officer is facing.
 */

/** How long a follow-up question stays marked NEW on the quick list. */
export const FOLLOW_Q_S = 40;
/** Close enough to smell their breath or see into the car. */
const NEAR_M = 1.8;
/** How long a tell shows in the cue bar. */
const TELL_S = 2.6;
/** A hesitation adds this much silence before the answer. */
const HESITATE_S = 1.1;
/** A lie has to be made up first: this much more silence before it, so a slow answer is a clue (Eric, Dec 25). */
export const LIE_THINKS_S: readonly [number, number] = [0.6, 1];

export type TellKind = 'hesitate' | 'eyes' | 'fidget' | 'overshare' | 'bailed';
/** What the cue bar says while a tell shows. */
export const TELL_CUE: Record<TellKind, string> = {
  hesitate: 'hesitates',
  eyes: 'looks away',
  fidget: 'fidgeting',
  overshare: 'over-explaining',
  bailed: 'got out without being told',
};

/** How often a lie shows a tell, by intent: the compliant one is a bad liar, the fighter a good one. */
const TELL_ODDS = { comply: 0.8, flee: 0.6, fight: 0.45 } as const;

/** States calm and close enough to hold a conversation in. */
export const TALKABLE: DriverState[] = [
  'in_car',
  'standing',
  'hands_up',
  'kneeling',
  'prone',
  'cuffed',
  'holding',
];

const factOf = (story: Story, id: string | undefined) =>
  id ? story.facts.find((f) => f.id === id) : undefined;

/** The officer asks a question from the call's list. */
export function askQuestion(world: World, id: string, firm = false): void {
  const d = world.driver;
  const story = d.story;
  const q = questionById(world, id);
  if (!story || !q || !TALKABLE.includes(d.state)) return;
  const m = world.mission;
  if (world.t < m.cmdReadyAt || !world.officer.alive || !officerMayTalk(world)) return;
  m.cmdReadyAt = world.t + 1.1;
  m.cmdTotal += 1;
  d.lastCmd = world.t;
  say(world, { type: 'ask', id, text: storyText(story, q.text) });
  // Out cold at the wheel: no answer (a sleeper wakes at the sound; an overdose doesn't).
  if (d.slump) return;
  if (firm) firmly(world, 'ask');
  // Too far off, or next to a loud speaker: the question stays on the list. Said firmly, it carries.
  const lost = firm ? undefined : huh(world, world.si ? `extra${world.si}` : 'driver', d.pos);
  if (lost) return driverSay(world, lost, true);
  // Already answered (and nothing has changed since): they say so.
  if (d.askedQ.includes(id) && d.mood.anger <= 70 && !factOf(story, q.fact)?.caught)
    return saidAlready(world);
  // A sovereign-citizen type won't hand the license over the first time.
  if (id === 'license' && d.mood.anger <= 70 && refusesLicense(world)) return;
  if (!d.askedQ.includes(id)) d.askedQ.push(id);
  if (d.mood.anger > 70) {
    driverSay(world, freshLine(world, 'refuse'), true);
    return;
  }
  const fact = factOf(story, q.fact);
  // The question that hands over evidence: someone lying about what it would show won't hand it over.
  const hiding = q.gives
    ? story.facts.some((f) => f.lying && !f.caught && hasEvidence(world, f, q.gives!))
    : false;
  const lie = fact ? fact.lying && !fact.caught : hiding;
  const own = !lie && id === 'license' ? licenseLines(world) : null;
  const lines = own ?? (lie && q.lie ? q.lie : q.truth);
  if (fact) fact.said = true;
  const said = withStoryRng(story, (rng) => storyText(story, rng.pick(lines), fact));
  const answer = id === 'why' ? flavourWhy(world, said) : said;
  d.followQ = (q.opens ?? []).filter((o) => !d.askedQ.includes(o) && questionById(world, o));
  d.followQUntil = world.t + FOLLOW_Q_S;
  respond(world, answer, lie);
  if (q.gives && !hiding) gainEvidence(world, q.gives);
}

/** Says an answer, with a tell when the dice (and the lie, and their nerves) say so. */
function respond(world: World, answer: string, lie: boolean): void {
  const d = world.driver;
  const story = d.story!;
  const kind = withStoryRng(story, (rng): TellKind | null => {
    const odds = lie ? TELL_ODDS[d.intent] + d.mood.panic / 300 : d.mood.panic > 45 ? 0.2 : 0;
    if (rng.next() >= odds) return null;
    const r = rng.next();
    // Nervous honest people hesitate and fidget; only liars look away or over-explain.
    if (!lie) return r < 0.6 ? 'hesitate' : 'fidget';
    return r < 0.4 ? 'hesitate' : r < 0.7 ? 'eyes' : r < 0.9 ? 'fidget' : 'overshare';
  });
  const pause = lie ? LIE_THINKS_S[0] + (LIE_THINKS_S[1] - LIE_THINKS_S[0]) * chance(world, 62) : 0;
  if (!kind) {
    driverSay(world, answer, true, { lying: lie, pause });
    return;
  }
  // The tell shows while the question is asked and through the start of the answer.
  d.tell = { kind, until: talkDoneAt(world) + TELL_S };
  world.events.push({ t: world.t, type: 'tell', kind });
  if (kind === 'hesitate') {
    const um = withStoryRng(story, (rng) => rng.pick(COMMON.lines.hesitate));
    // The hesitation is a longer silence after the question, then the "um".
    driverSay(world, `${um} ${answer}`, true, { lying: lie, pause: Math.max(HESITATE_S, pause) });
  } else if (kind === 'overshare') {
    const extra = withStoryRng(story, (rng) => rng.pick(COMMON.lines.overshare));
    driverSay(world, `${answer} ${extra}`, true, { lying: lie, pause });
  } else driverSay(world, answer, true, { lying: lie, pause });
}

/** Whether a source would show anything about this fact. */
function hasEvidence(world: World, f: StoryFact, src: EvidenceSource): boolean {
  const def = world.incident.story?.facts.find((x) => x.id === f.id);
  const text = def?.evidence?.[src];
  return !!text && fillText(text, world.driver.story!.vars).trim() !== '';
}

/**
 * Evidence turns up: the ID handed over, the plate return, the pat-down, or what the officer
 * smells and sees up close. Each fact it speaks to gets a note.
 */
export function gainEvidence(world: World, src: EvidenceSource): void {
  const story = world.driver.story;
  const defs = world.incident.story?.facts ?? [];
  if (!story) return;
  for (const f of story.facts) {
    if (f.ev.some((e) => e.src === src)) continue;
    const raw = defs.find((x) => x.id === f.id)?.evidence?.[src];
    const text = raw ? storyText(story, raw, f) : '';
    if (!text.trim()) continue;
    f.ev.push({ src, text });
    world.events.push({ t: world.t, type: 'note', fact: f.id, src, text });
  }
}

/** Facts the officer can call out right now. */
export const callOuts = (world: World): StoryFact[] => world.driver.story?.facts.filter(contradicted) ?? [];

/** The officer confronts the suspect with the evidence against one thing they said. */
export function callOut(world: World, factId: string): void {
  const d = world.driver;
  const story = d.story;
  const f = story?.facts.find((x) => x.id === factId);
  if (!story || !f || !contradicted(f) || !TALKABLE.includes(d.state) || d.slump) return;
  if (!ready(world)) return;
  const def = world.incident.story?.facts.find((x) => x.id === f.id);
  const text = storyText(story, def?.callout ?? "That's not what this says. It says {truth}.", f);
  say(world, { type: 'ask', id: `callout:${f.id}`, text });
  caught(world, f, false);
}

/** "Are you lying to me?": a rattled liar may own up; an honest person takes offence. */
export function accuse(world: World): void {
  const d = world.driver;
  const story = d.story;
  if (!story || !TALKABLE.includes(d.state) || d.slump || !ready(world)) return;
  say(world, { type: 'ask', id: 'accuse', text: COMMON.accuse.text });
  const lie = story.facts.find((f) => f.said && f.lying && !f.caught);
  if (!lie) {
    bump(world, 'anger', 15);
    world.events.push({ t: world.t, type: 'accused', honest: true });
    driverSay(
      world,
      withStoryRng(story, (rng) => rng.pick(COMMON.lines.accuseHonest)),
      true,
    );
    return;
  }
  world.events.push({ t: world.t, type: 'accused', honest: false });
  const rattled = d.tell && world.t < d.tell.until + 4 ? 0.25 : 0;
  const owns = withStoryRng(story, (rng) => rng.next() < 0.3 + rattled + d.mood.fear / 200);
  if (owns) caught(world, lie, true);
  else {
    bump(world, 'anger', 5);
    d.tell = { kind: 'eyes', until: world.t + TELL_S };
    driverSay(
      world,
      withStoryRng(story, (rng) => rng.pick(COMMON.lines.accuseDenies)),
      true,
    );
  }
}

/** One question, call-out or accusation at a time, like any order. */
export function ready(world: World): boolean {
  const m = world.mission;
  if (world.t < m.cmdReadyAt || !world.officer.alive || !officerMayTalk(world)) return false;
  m.cmdReadyAt = world.t + 1.1;
  m.cmdTotal += 1;
  world.driver.lastCmd = world.t;
  return true;
}

/**
 * A lie found out. Who they are decides what happens: the compliant one owns up, the runner may
 * bolt, the fighter gets angry (and closer to doing something stupid). `pressed` = owned up to "are
 * you lying?" rather than evidence.
 */
function caught(world: World, f: StoryFact, pressed: boolean): void {
  const d = world.driver;
  const story = d.story!;
  f.caught = true;
  const def = world.incident.story?.facts.find((x) => x.id === f.id);
  const loose = d.state === 'standing' || d.state === 'hands_up' || d.state === 'holding';
  const roll = withStoryRng(story, (rng) => rng.next());
  if (d.intent === 'flee' && loose && !d.fledOnce && roll < 0.55) {
    d.fledOnce = true;
    dropPhone(world);
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
    world.events.push({ t: world.t, type: 'caught', fact: f.id, label: f.label, how: 'run' });
    driverSay(
      world,
      withStoryRng(story, (rng) => rng.pick(COMMON.lines.caughtRun)),
      true,
    );
    return;
  }
  if (d.intent === 'fight' && !pressed && roll < 0.6) {
    bump(world, 'anger', 25);
    // Cornered: whatever he was going to do, he does it sooner.
    if (!d.beatDone && d.beatAt > world.t + 3) d.beatAt = world.t + 3;
    world.events.push({ t: world.t, type: 'caught', fact: f.id, label: f.label, how: 'angry' });
    driverSay(
      world,
      withStoryRng(story, (rng) => rng.pick(COMMON.lines.caughtAngry)),
      true,
    );
    return;
  }
  const lines = def?.confess ?? ["Fine. It's {truth}. Happy?"];
  const prefix = pressed ? withStoryRng(story, (rng) => rng.pick(COMMON.lines.accuseLiar)) + ' ' : '';
  driverSay(world, prefix + withStoryRng(story, (rng) => storyText(story, rng.pick(lines), f)), true);
  f.claim = f.truth;
  d.compliance = Math.min(100, d.compliance + 15);
  bump(world, 'anger', -10);
  world.events.push({ t: world.t, type: 'caught', fact: f.id, label: f.label, how: 'confess' });
}

/** Each tick: a held-back answer comes out, a tell fades, and close up the officer notices things. */
export function updateDialogue(world: World): void {
  const d = world.driver;
  if (!d.story) return;
  if (d.pending && world.t >= d.pending.at) {
    driverSay(world, d.pending.text, true);
    d.pending = null;
  }
  if (d.tell && world.t > d.tell.until) d.tell = null;
  if (dist2d(world.officer.pos, d.pos) < NEAR_M && d.state !== 'down') gainEvidence(world, 'near');
}

/** Whether this bystander saw something and hasn't been asked yet. */
export function canAskWitness(world: World, c: Civilian): boolean {
  const lines = world.incident.story?.witnesses?.[c.id];
  return !!lines && !!world.driver.story && civActive(c) && !world.driver.askedQ.includes(`witness:${c.id}`);
}

/** "What did you see?" to the bystander in front of the officer: their account goes in the notebook. */
export function askWitness(world: World): void {
  const t = commandTarget(world);
  const story = world.driver.story;
  if (t.kind !== 'civilian' || !story || !canAskWitness(world, t.civ) || !ready(world)) return;
  say(world, { type: 'ask', id: 'witness', text: COMMON.witness.text });
  world.driver.askedQ.push(`witness:${t.civ.id}`);
  const lines = world.incident.story!.witnesses![t.civ.id]!;
  civSay(
    world,
    t.civ,
    withStoryRng(story, (rng) => storyText(story, rng.pick(lines))),
    true,
  );
  gainEvidence(world, 'witness');
}

/** A story line from the player's input: a question id, "accuse", "witness", "callout:<fact>" or "back:<answer>". */
export function talkInput(world: World, id: string, firm = false): void {
  // Hiding, he is not going to answer.
  if (world.driver.hide?.phase === 'down' && id !== 'witness') return;
  if (id.startsWith('check:')) checkin(world, id.slice(6) as Turn);
  else if (id.startsWith('chat:')) chatInput(world, id.slice(5));
  else if (id === 'witness') askWitness(world);
  else if (id === 'accuse') accuse(world);
  else if (id.startsWith('callout:')) callOut(world, id.slice(8));
  else if (id.startsWith('back:')) answerBack(world, Number(id.slice(5)));
  else askQuestion(world, id, firm);
}

export const CHAT_KINDS = ['insult', 'thanks', 'sorry', 'small'] as const;
export type ChatKind = (typeof CHAT_KINDS)[number];
const CHAT_MOMENT = {
  insult: 'chatInsult',
  thanks: 'chatThanks',
  sorry: 'chatSorry',
  small: 'chatSmall',
} as const;

/** Whether the officer can say a chat line to the person in front of them right now. */
export function canChat(world: World): boolean {
  return world.officer.alive && !world.officer.down && TALKABLE.includes(world.driver.state);
}

/**
 * Mic mode talk that is not an order or a question: an insult, thanks, an apology, small talk. The
 * officer says it, and the person answers in their own words (their type's pool, plus their hook for
 * small talk), moved a little by how it was said.
 */
function chatInput(world: World, kind: string): void {
  if (!(CHAT_KINDS as readonly string[]).includes(kind) || !canChat(world)) return;
  const k = kind as ChatKind;
  const d = world.driver;
  const m = world.mission;
  if (world.t < m.cmdReadyAt || !officerMayTalk(world)) return;
  m.cmdReadyAt = world.t + 1.1;
  d.lastCmd = world.t;
  const recall = callback(world, k);
  const mine = COMMON.chat.officer[k];
  say(world, { type: 'ask', id: `chat:${k}`, text: mine[Math.floor(world.rng.next() * mine.length)]! });
  if (d.slump) return;
  if (k === 'insult') {
    aggression(world, 'insulted the person');
    bump(world, 'anger', 10);
  } else if (k === 'thanks') {
    bump(world, 'anger', -6);
    bump(world, 'fear', -4);
  } else if (k === 'sorry') {
    bump(world, 'anger', -8);
  }
  const own = defOf(d)?.lines[CHAT_MOMENT[k]] ?? [];
  const hook = k === 'small' ? (hookOf(d)?.small ?? []) : [];
  const pool = [...own, ...hook];
  const text = pool.length ? pickFresh(d, pool) : null;
  const fallback = COMMON.chat.reply[k][d.temper.kind];
  const regular = text ?? fallback[Math.floor(world.rng.next() * fallback.length)]!;
  driverSay(world, recall ?? chatVariant(world, k) ?? regular, true);
}
