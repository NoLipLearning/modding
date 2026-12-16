import { clamp } from '@ci/shared';
import { createRng } from '../rng';

/**
 * Plan 16, step N1: the shared NPC brain. Every person (suspect, civilian, ambient walker, backup
 * officer, the K9) gets one when they are made. It is plain JSON on the person, so a co-op snapshot
 * carries it. Nothing reads it for behavior yet; later steps build on it.
 *
 * The brain rolls its dice from its OWN stream, seeded from the world seed and the person's id. It
 * never touches `world.rng`, so adding a brain can never reshuffle traffic, calls or stories.
 */

export const TRAITS = ['bold', 'rude', 'chatty', 'nervous', 'dumb', 'weird'] as const;
export type Trait = (typeof TRAITS)[number];

/** What a person has noticed lately (the last `MEMORY_KEEP` things). */
export type BrainEvent = { kind: string; t: number; who?: string };

export type Brain = {
  /** 0..1 each. 0.5 is "average"; the dice and the person's temper and personality move it. */
  traits: Record<Trait, number>;
  /** This person's own dice (a `createRng` state), so nothing here moves any shared stream. */
  rng: number;
  memory: { events: BrainEvent[] };
};

/** Where a trait should sit for this kind of person (the dice only add `SPREAD` either way). */
export type TraitHint = Partial<Record<Trait, number>>;

/** Mixed into every brain stream so it never lines up with another system's `seed ^ salt`. */
const SALT = 0x6b7a1e3d;
/** How far the dice may move a hinted trait. Small, so a nervous person is always nervous. */
export const SPREAD = 0.15;

/** FNV-1a of a string, for turning a person's id into a number. */
export function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * Makes a person's brain. `hint` says where each trait should sit (from the personality and temper
 * the person already has); a trait with no hint is a free roll over the whole range. All six dice
 * are always drawn in the same order, so a hint on one trait never changes another.
 */
export function makeBrain(seed: number, personId: string, hint?: TraitHint): Brain {
  const rng = createRng((seed ^ hashId(personId) ^ SALT) >>> 0);
  const traits = {} as Record<Trait, number>;
  for (const name of TRAITS) {
    const r = rng.next();
    const center = hint?.[name];
    traits[name] = round3(center === undefined ? r : clamp(center + (r - 0.5) * 2 * SPREAD, 0, 1));
  }
  return { traits, rng: rng.state(), memory: { events: [] } };
}

/** How strongly the person has this trait (0..1). */
export const trait = (brain: Brain, name: Trait): number => brain.traits[name];
