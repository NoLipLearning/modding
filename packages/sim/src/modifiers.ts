import type { Equipment } from '@ci/shared';
import { createRng } from './rng';
import type { Mood } from './types';

/**
 * Shift modifiers: small, deterministic twists on a Patrol Shift. The Daily Shift rolls two of
 * them from the date; any normal shift can switch some on as "mutators". They live in the shift's
 * options (`ShiftOpts.mods`), so a co-op shift and a replay from the same seed get the same ones.
 * Nothing here reads a clock or `Math.random`: every effect is a pure function of the mods, the
 * seed and the world's own time.
 */

export type ModId = 'fullMoon' | 'rookie' | 'taser5' | 'heatwave' | 'budget' | 'fog' | 'donut' | 'manual';

export type ModDef = {
  id: ModId;
  name: string;
  /** One line, in the department's voice. */
  blurb: string;
  /** The daily roll never picks two modifiers from one group. */
  group: 'weather' | 'dispatch' | 'gear' | 'xp';
};

export const MODIFIERS: readonly ModDef[] = [
  {
    id: 'fullMoon',
    name: 'Full Moon',
    blurb: 'Everyone is a little weirder. Suspects run, argue and howl more often.',
    group: 'weather',
  },
  {
    id: 'heatwave',
    name: 'Heatwave',
    blurb: 'Suspects tire fast and snap faster. The whole night looks like a fever dream.',
    group: 'weather',
  },
  {
    id: 'rookie',
    name: 'Rookie Partner',
    blurb: 'Rides along and narrates. Has never once been helpful.',
    group: 'dispatch',
  },
  {
    id: 'fog',
    name: 'Fog of Paperwork',
    blurb: 'Dispatch details are vague, outdated or flat wrong.',
    group: 'dispatch',
  },
  {
    id: 'taser5',
    name: 'Taser at 5%',
    blurb: 'One shot, no spare cartridges. Do not spend it on a bystander.',
    group: 'gear',
  },
  {
    id: 'budget',
    name: 'Budget Cuts',
    blurb: 'One spare magazine, and backup is a rumour. The money went to a mural.',
    group: 'gear',
  },
  {
    id: 'donut',
    name: 'Donut Run',
    blurb: 'Bonus XP for clearing calls fast. The donuts are getting cold.',
    group: 'xp',
  },
  {
    id: 'manual',
    name: 'Nobody Reads the Manual',
    blurb: 'Key hints are off. +50% XP for figuring it out yourself.',
    group: 'xp',
  },
];

const IDS = MODIFIERS.map((m) => m.id);
export const isModId = (v: unknown): v is ModId => IDS.includes(v as ModId);
export const modById = (id: ModId): ModDef => MODIFIERS.find((m) => m.id === id)!;
export const hasMod = (mods: readonly ModId[] | undefined, id: ModId): boolean => !!mods?.includes(id);

/** Keeps known, distinct ids in the catalogue's order (anything else a save or a peer sent is dropped). */
export function cleanMods(raw: unknown): ModId[] {
  const list = Array.isArray(raw) ? raw : [];
  return IDS.filter((id) => list.includes(id));
}

/** 32-bit FNV-1a of a string, as a seed the sim accepts (0 to 2^31-1). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h & 0x7fffffff;
}

/** The Daily Shift's seed: the same for every player on one UTC date ("YYYY-MM-DD"). */
export const dailySeed = (date: string): number => hashSeed(`paid-leave-pd-daily:${date}`);

const GROUPS: readonly ModDef['group'][] = ['weather', 'dispatch', 'gear', 'xp'];

/** Today's two modifiers: two different groups, one modifier from each, rolled from the date alone. */
export function dailyMods(date: string): ModId[] {
  const rng = createRng(hashSeed(`paid-leave-pd-mods:${date}`));
  const first = Math.floor(rng.next() * GROUPS.length);
  const second = (first + 1 + Math.floor(rng.next() * (GROUPS.length - 1))) % GROUPS.length;
  const pick = (g: ModDef['group']) => rng.pick(MODIFIERS.filter((m) => m.group === g)).id;
  const chosen = [pick(GROUPS[first]!), pick(GROUPS[second]!)];
  return IDS.filter((id) => chosen.includes(id));
}

/** "Full Moon + Rookie Partner". */
export const modNames = (mods: readonly ModId[]): string => mods.map((m) => modById(m).name).join(' + ');

// ---- effects -------------------------------------------------------------------------------

/** The loadout for a shift's mods: Taser at 5% has no spare cartridge, Budget Cuts one spare magazine. */
export function modEquipment(eq: Equipment, mods: readonly ModId[] | undefined): Equipment {
  if (!mods?.length) return eq;
  return {
    ...eq,
    pistol: hasMod(mods, 'budget') ? { ...eq.pistol, mags: Math.min(eq.pistol.mags, 1) } : eq.pistol,
    taser: hasMod(mods, 'taser5') ? { ...eq.taser, spareCartridges: 0 } : eq.taser,
  };
}

/**
 * The odds a suspect fights or complies, shifted: under a full moon fewer people stay calm, and
 * the ones who don't split between fighting and running. Odds are `fight`, `comply`; the rest flee.
 */
export function modIntentOdds(
  odds: { fight: number; comply: number },
  mods: readonly ModId[] | undefined,
): { fight: number; comply: number } {
  if (!hasMod(mods, 'fullMoon')) return odds;
  const comply = Math.max(0, odds.comply - 0.26);
  return { fight: Math.min(1, odds.fight + 0.1), comply };
}

/** A suspect's starting mood, nudged: a full moon and a heatwave both make people grumpier. */
export function modMood(mood: Mood, mods: readonly ModId[] | undefined): Mood {
  const anger = (hasMod(mods, 'fullMoon') ? 12 : 0) + (hasMod(mods, 'heatwave') ? 18 : 0);
  if (!anger) return mood;
  return { ...mood, anger: Math.min(100, mood.anger + anger) };
}

/** How fast a suspect can still run `t` seconds into a call: a heatwave wears them out. */
export function modStamina(t: number, mods: readonly ModId[] | undefined): number {
  return hasMod(mods, 'heatwave') ? Math.max(0.5, 1 - t / 110) : 1;
}

// ---- the rookie, the moon and the paperwork -----------------------------------------------

export const PARTNER = 'Dale';
const QUIPS: readonly string[] = [
  'Is it weird that I can hear my own pulse? Asking for me.',
  'I am 90 percent sure I locked the car. The other 10 percent is doing a lot of work.',
  'Should I be writing this down? What if I write it down wrong?',
  'I brought snacks. They are mine.',
  'Want me to hold the thing? I can hold the thing.',
  'Stay calm, everyone. I am mostly saying that for me.',
  'Quick question: which one is the siren?',
  'That guy is staring at us. Oh. It is a mailbox.',
  'My training officer said "trust your gut." My gut said "lunch."',
  'I could take him. I have not been asked to. But I could.',
  'Do we say "ten four" or "copy"? I have been saying both.',
  'I think I left the stove on. At the academy. In 2019.',
];
const MOON_LINES: readonly string[] = [
  'Be advised, full moon tonight. Every caller is exactly as normal as they sound.',
  'All units, full moon. Please do not engage with the owl.',
  'Dispatch notes the moon is full and the staff are not. Stay safe.',
];

const mix = (a: number, b: number): number => hashSeed(`${a}:${b}`);

/**
 * The rookie partner's remark for a clock reading, or null. He talks every `every` seconds of the
 * world he is in; which line is a function of the seed and the count, so it needs no saved state.
 */
export function partnerQuip(
  mods: readonly ModId[] | undefined,
  seed: number,
  t: number,
  dt: number,
  every: number,
): string | null {
  if (!hasMod(mods, 'rookie')) return null;
  const n = Math.floor(t / every);
  if (n < 1 || n === Math.floor((t - dt) / every)) return null;
  return QUIPS[mix(seed, n) % QUIPS.length]!;
}

/** Dispatch's remark when a call starts under a full moon (once, shortly after it begins). */
export function moonLine(
  mods: readonly ModId[] | undefined,
  seed: number,
  t: number,
  dt: number,
): string | null {
  if (!hasMod(mods, 'fullMoon')) return null;
  const at = 2.5;
  if (t < at || t - dt >= at) return null;
  return MOON_LINES[seed % MOON_LINES.length]!;
}

/** What dispatch says (and the MDT shows) about a call, and what is really there. */
export type Told = { kind: string; address: string };

const VAGUE_KINDS: Record<string, string> = {
  'traffic stop': 'Vehicle matter',
  'domestic disturbance': 'Noise, possibly yelling',
  'welfare check': 'Somebody is a concern',
  'person in crisis': 'A feeling, reported',
  shoplifter: 'Retail incident',
  'slumped driver': 'Parking irregularity',
  'barricaded man': 'Door situation',
  'fight at the anchor bar': 'Hospitality dispute',
  'armed man at the gas station': 'Gas station, something',
};

/**
 * Fog of Paperwork: dispatch gets the call's details wrong now and then. `roll` is a draw in 0-1
 * from the shift's own stream. Returns what was said, or null when dispatch got it right.
 */
export function fogTold(kind: string, address: string, roll: number, roll2: number): Told | null {
  if (roll < 0.25) return null;
  const vague = VAGUE_KINDS[kind.toLowerCase()] ?? `${kind}, probably`;
  if (roll < 0.62) return { kind: vague, address };
  // Same street, wrong number.
  const m = /^(\d+)(\s.*)$/.exec(address);
  const wrong = m ? `${Number(m[1]) + 2 + Math.floor(roll2 * 40)}${m[2]}` : `across from ${address}`;
  return { kind, address: wrong };
}

export const FOG_CORRECTION = (kind: string, address: string): string =>
  `Correction: it is a ${kind.toLowerCase()} at ${address}. The paperwork regrets the error.`;

// ---- XP -------------------------------------------------------------------------------------

/** Seconds from taking a call to clearing it, for the Donut Run bonus tiers. */
const DONUT_TIERS: readonly [number, number][] = [
  [180, 20],
  [300, 10],
];

/**
 * Extra XP a modifier pays on a call that was worth `base` XP: a line each, in the department's
 * voice. `seconds` is accept-to-clear (null when unknown).
 */
export function modCallXp(
  mods: readonly ModId[] | undefined,
  base: number,
  seconds: number | null,
): [string, number][] {
  const parts: [string, number][] = [];
  if (hasMod(mods, 'donut') && seconds !== null) {
    const tier = DONUT_TIERS.find(([s]) => seconds <= s);
    if (tier) parts.push(['Donut Run: quick clear', tier[1]]);
  }
  if (hasMod(mods, 'manual') && base > 0) parts.push(['Never read the manual', Math.round(base * 0.5)]);
  return parts;
}

/** What finishing the day's official Daily Shift pays, on top of its calls. */
export const DAILY_BONUS_XP = 25;
