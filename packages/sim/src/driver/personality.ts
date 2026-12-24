import { wrapAngle } from '@ci/shared';
import { modReachItem } from '../modifiers';
import {
  clamp,
  HooksFileSchema,
  PersonalitiesFileSchema,
  type HookDef,
  type Intent,
  type PersonalityDef,
  type PersonalityMoment,
  type SeatTell,
} from '@ci/shared';
import personalitiesJson from '../../../../content/dialogue/personalities.json' with { type: 'json' };
import hooksJson from '../../../../content/dialogue/hooks.json' with { type: 'json' };
import { createRng } from '../rng';
import { POSE_KEYS, POSES, type PoseKey } from '../skeleton';
import type { Driver, World } from '../types';
import { driverSay } from './actions';
import { bump } from './mood';

/**
 * Who the driver is as a person (docs/traffic-stop.md, "Personalities"): rolled once per run from
 * its own seeded stream, it nudges his mood and lie odds, speaks for him at the key moments of a
 * stop, and decides which seated tells the officer sees at the window. Everything it keeps is plain
 * data on `driver.personality`, so a co-op snapshot carries it.
 */

export const PERSONALITIES = PersonalitiesFileSchema.parse(personalitiesJson).personalities;
export const HOOKS = HooksFileSchema.parse(hooksJson).hooks;
/** The types added with mic mode. Tests with fixed seeds keep drawing only from the older six. */
export const EXTRA_TYPES: ReadonlySet<string> = new Set(['over', 'bored', 'theater']);
let classicOnly = false;
/** Tests: draw only the older six types, so seeds tuned before the newer ones keep their person. */
export function setClassicTypesOnly(on: boolean): void {
  classicOnly = on;
}
/** How many of his last lines a new pick avoids. */
export const RECENT_KEEP = 5;
/** Chance a person has a hook at all. */
const HOOK_ODDS = 0.7;

/** What a personality is doing right now. */
export type PersonalityState = {
  id: string;
  /** Its own dice, so tells and wording never reshuffle the story or anything else. */
  rng: number;
  /** The officer has reached his window and he has greeted them. */
  greeted: boolean;
  /** Times he has refused the license. */
  refusals: number;
  /** Times the officer has explained the stop to him. */
  explains: number;
  /** A tell showing right now, and when the next one comes (-1: not scheduled yet). */
  seatTell: { kind: SeatTell; until: number } | null;
  nextTell: number;
  /** When he next talks to himself while the officer is away (-1: not scheduled yet). */
  nextIdle: number;
  /** Told to keep his hands on the wheel: no drifting hand until then. */
  calmUntil: number;
  /** The one thing he is a bit obsessed with (content/dialogue/hooks.json), if any. */
  hook?: string;
  /** The last few lines he said from his own pools, so none comes round again too soon. */
  recent?: string[];
};

export const personalityById = (id: string): PersonalityDef | undefined =>
  PERSONALITIES.find((p) => p.id === id);

/** The driver's personality definition (undefined on a call without them). */
export function defOf(d: Driver): PersonalityDef | undefined {
  return d.personality ? personalityById(d.personality.id) : undefined;
}

/** How likely each personality is for this intent and record. */
function weightOf(p: PersonalityDef, intent: Intent, record: string): number {
  return (p.weight.base ?? 1) * (p.weight.intent?.[intent] ?? 1) * (p.weight.record?.[record] ?? 1);
}

/**
 * Rolls the driver's personality from its own stream (null on a call that has none). `record` is
 * the story's cast, so a stoner leans to the drinking cast and a warrant driver is rarely a first-timer.
 */
export function rollPersonality(world: World, intent: Intent, record: string): PersonalityState | null {
  if (!world.incident.personalities) return null;
  const rng = createRng((world.seed ^ 0x7e4501a1) >>> 0);
  const pinned = world.opts?.personality ? personalityById(world.opts.personality) : undefined;
  const pool = classicOnly ? PERSONALITIES.filter((p) => !EXTRA_TYPES.has(p.id)) : PERSONALITIES;
  const weights = pool.map((p) => weightOf(p, intent, record));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rng.next() * total;
  let pick = pool[pool.length - 1]!;
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i]!;
    if (x < 0) {
      pick = pool[i]!;
      break;
    }
  }
  const def = pinned ?? pick;
  return {
    id: def.id,
    rng: rng.state(),
    greeted: false,
    refusals: 0,
    explains: 0,
    seatTell: null,
    nextTell: -1,
    nextIdle: -1,
    calmUntil: 0,
    ...(rng.next() < HOOK_ODDS && HOOKS.length
      ? { hook: HOOKS[Math.floor(rng.next() * HOOKS.length)]!.id }
      : {}),
  };
}

/** The driver's hook, if he has one. */
export const hookOf = (d: Driver): HookDef | undefined =>
  d.personality?.hook ? HOOKS.find((h) => h.id === d.personality!.hook) : undefined;

/** Adds the personality's mood offsets to the mood the intent started with. */
export function applyPersonalityMood(d: Driver): void {
  const def = defOf(d);
  if (!def) return;
  for (const k of ['fear', 'anger', 'panic', 'deception'] as const)
    d.mood[k] = clamp(d.mood[k] + (def.mood[k] ?? 0), 0, 100);
}

/** Multiplier on how often he lies. */
export const lieMultiplier = (d: Driver): number => defOf(d)?.lieOdds ?? 1;

type Dice = ReturnType<typeof createRng>;

/** Runs `fn` with the personality's own dice, saving where they got to. */
function withDice<T>(d: Driver, fn: (rng: Dice) => T): T {
  const p = d.personality!;
  const rng = createRng(0);
  rng.setState(p.rng);
  const out = fn(rng);
  p.rng = rng.state();
  return out;
}

const poolOf = (d: Driver, moment: PersonalityMoment) => defOf(d)?.lines[moment];

/** Picks from `lines`, skipping what he said lately (when there is anything else to say). */
export function pickFresh(d: Driver, lines: readonly string[]): string {
  const p = d.personality;
  const recent = p?.recent ?? [];
  const fresh = lines.filter((l) => !recent.includes(l));
  const pool = fresh.length ? fresh : lines;
  const text = withDice(d, (rng) => rng.pick(pool));
  if (p) p.recent = [...recent, text].slice(-RECENT_KEEP);
  return text;
}

/** One of the personality's lines for a moment (null: it has none, use the shared ones). */
export function personalLine(world: World, moment: PersonalityMoment): string | null {
  const d = world.driver;
  const lines = poolOf(d, moment);
  return lines?.length ? pickFresh(d, lines) : null;
}

/** Says the personality's line for a moment; false when it has none. */
export function personalSay(world: World, moment: PersonalityMoment, force = true): boolean {
  const text = personalLine(world, moment);
  if (!text) return false;
  driverSay(world, text, force);
  return true;
}

/** Lower-cases the first letter after a prefix ("Oh no. yeah, that's..."), unless it is an "I". */
const lowerFirst = (s: string): string => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** An opener that ends its own sentence ("Uh-huh.") leaves the answer's capital letter alone. */
const runsOn = (opener: string): boolean => /[,\u2014\u2026-]$|\.\.\.$/.test(opener.trim());
/** The most words a flavoured answer runs to (about five seconds said aloud). */
export const WHY_WORDS = 22;
const wordsIn = (s: string): number => s.split(/\s+/).filter(Boolean).length;

/** Wraps his "why I stopped you" answer in the personality's flavour. */
export function flavourWhy(world: World, answer: string): string {
  const d = world.driver;
  if (!defOf(d)) return answer;
  const pre = withDice(d, (rng) => {
    const l = poolOf(d, 'whyPrefix');
    return l?.length && rng.next() < 0.7 ? rng.pick(l) : null;
  });
  const suf = withDice(d, (rng) => {
    const l = poolOf(d, 'whySuffix');
    return l?.length && rng.next() < 0.45 ? rng.pick(l) : null;
  });
  // Short enough to land before the officer's next line: the closer goes first, then the opener.
  const body = pre && runsOn(pre) ? lowerFirst(answer) : answer;
  const full = [pre, body, suf].filter(Boolean).join(' ');
  if (wordsIn(full) <= WHY_WORDS) return full;
  const noCloser = [pre, body].filter(Boolean).join(' ');
  return wordsIn(noCloser) <= WHY_WORDS ? noCloser : answer;
}

/** The officer asks for the license: does he refuse this time? (Says so and returns true.) */
export function refusesLicense(world: World): boolean {
  const d = world.driver;
  const p = d.personality;
  const def = defOf(d);
  if (!p || !def || p.refusals >= def.refuseLicense || p.explains > 0) return false;
  p.refusals += 1;
  d.compliance = Math.max(0, d.compliance - 2);
  world.proc.followUps = ['explain', 'calm'];
  world.proc.followUntil = world.t + 9;
  return personalSay(world, 'licenseRefuse');
}

/** The lines he hands the license over with: the personality's, giving in if he had refused. */
export function licenseLines(world: World): readonly string[] | null {
  const d = world.driver;
  const def = defOf(d);
  if (!def) return null;
  const relent = (d.personality?.refusals ?? 0) > 0 ? def.lines.licenseRelent : undefined;
  return relent ?? def.lines.licenseOk ?? null;
}

/** The officer explains the stop: his reaction, if the personality has one (first time, then again). */
export function explainSay(world: World): boolean {
  const p = world.driver.personality;
  if (!p) return false;
  p.explains += 1;
  const again = p.explains > 1 && !!poolOf(world.driver, 'explainAgain');
  return personalSay(world, again ? 'explainAgain' : 'explain');
}

/** Dispatch's answer is back: a proud man deflates, a clean one gloats. */
export function recordBack(world: World, bad: boolean): void {
  const d = world.driver;
  const def = defOf(d);
  if (!def || d.state === 'down' || d.state === 'cuffed') return;
  if (bad && def.foldsOnRecord) {
    bump(world, 'anger', -25);
    bump(world, 'fear', 15);
    d.compliance = Math.min(100, d.compliance + 15);
  }
  personalSay(world, bad ? 'recordBad' : 'recordClean');
}

/** Hands on the wheel: a hand drifting down comes back up, and stays up for a while. */
export function handsOnWheel(world: World): void {
  const p = world.driver.personality;
  if (!p) return;
  if (p.seatTell?.kind === 'drift') p.seatTell = null;
  p.calmUntil = world.t + 15;
}

/** What the officer jotted down about him, once they have met. */
export function vibeNote(world: World): string | null {
  const p = world.driver.personality;
  return p?.greeted ? (defOf(world.driver)?.vibe ?? null) : null;
}

/** A driver with a gun on him or in the car (the real warning sign when his hand drifts). */
export const hasGun = (world: World): boolean => {
  const d = world.driver;
  const reach = modReachItem(world.opts.mods, world.seed, world.incident.reachItem.fight);
  return !d.gunOut && (d.waistGun || (d.intent === 'fight' && reach === 'gun'));
};

/** Which tells he could show now, repeated to weight them. */
function eligibleTells(world: World, def: PersonalityDef): SeatTell[] {
  const d = world.driver;
  const p = d.personality!;
  const out: SeatTell[] = [...def.seatTells, ...def.seatTells];
  const stash = d.story?.facts.find((f) => f.id === 'stash');
  if (stash?.lying && !stash.caught) out.push('glance', 'glance');
  if (hasGun(world)) {
    out.push('glance');
    if (world.t >= p.calmUntil) out.push('drift', 'drift');
  }
  return out;
}

/** Close enough to the window to read his hands. */
const READ_M = 3.4;
/** Further than this and he is on his own at the car. */
const AWAY_M = 5.5;

/**
 * Seated drivers: greets the officer at the window, shows tells on a timer while they're near,
 * and talks to himself while they're away. `fromWindow` is the officer's distance to his door.
 */
export function updateSeated(world: World, fromWindow: number, atWindow: boolean): void {
  const d = world.driver;
  const p = d.personality;
  const def = defOf(d);
  if (!p || !def || d.slump) return;
  const t = world.t;
  if (!p.greeted && atWindow) {
    p.greeted = true;
    personalSay(world, 'greet');
  }
  if (fromWindow < READ_M) {
    const every = def.tellEvery ?? [5, 11];
    if (p.nextTell < 0) p.nextTell = t + withDice(d, (r) => r.range(1.5, 4));
    if (p.seatTell && t > p.seatTell.until) {
      p.seatTell = null;
      p.nextTell = t + withDice(d, (r) => r.range(every[0], every[1]));
    } else if (!p.seatTell && t >= p.nextTell) {
      const kinds = eligibleTells(world, def);
      if (!kinds.length) p.nextTell = t + 8;
      else {
        const kind = withDice(d, (r) => r.pick(kinds));
        p.seatTell = { kind, until: t + withDice(d, (r) => r.range(2.6, 4.4)) };
      }
    }
  } else if (p.seatTell) {
    p.seatTell = null;
    p.nextTell = -1;
  }
  if (!p.greeted) return;
  if (fromWindow < READ_M) p.nextIdle = -1;
  else if (fromWindow > AWAY_M) {
    if (p.nextIdle < 0) p.nextIdle = t + withDice(d, (r) => r.range(7, 12));
    else if (t >= p.nextIdle && t >= d.speakAt && personalSay(world, 'idle', false))
      p.nextIdle = t + withDice(d, (r) => r.range(16, 26));
  }
}

/** The tell showing now, if any. */
export const seatTellKind = (d: Driver): SeatTell | null => d.personality?.seatTell?.kind ?? null;

const SEAT_ADJUST: Record<SeatTell, Partial<Record<PoseKey, number>>> = {
  grip: { shLx: -1.05, shRx: -1.05, elL: -0.65, elR: -0.65, spineX: 0.05 },
  glance: {},
  drift: { shRx: 0.05, elR: -0.15, spineX: 0.08 },
  film: { shRx: -1.45, shRz: 0.15, elR: -1.0 },
  eat: { shRx: -1.05, elR: -1.75, headX: 0.12 },
  clock: { shLx: -0.8, elL: -1.55, headX: 0.15 },
};

/** The seated body for what he is doing: the usual sit, with the tell's arm or head changed. */
export function seatPose(d: Driver): number[] {
  const kind = seatTellKind(d);
  if (!kind) return POSES.sit;
  const adj = SEAT_ADJUST[kind];
  return POSE_KEYS.map((k, i) => adj[k] ?? POSES.sit[i]!);
}

/** Which way he turns: a glance goes across the car, away from the window. Null: no change. */
export function seatLook(d: Driver, faceYaw: number, ahead: number): number | null {
  return seatTellKind(d) === 'glance' ? ahead + (wrapAngle(faceYaw - ahead) >= 0 ? -0.8 : 0.8) : null;
}
