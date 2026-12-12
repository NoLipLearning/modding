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

export type ModId =
  | 'fullMoon'
  | 'rookie'
  | 'taser5'
  | 'heatwave'
  | 'rain'
  | 'budget'
  | 'fog'
  | 'viral'
  | 'donut'
  | 'manual'
  | 'surplus'
  | 'audit';

export type ModDef = {
  id: ModId;
  name: string;
  /** One line, in the department's voice. */
  blurb: string;
  /** The daily roll never picks two modifiers from one group. */
  group: 'weather' | 'dispatch' | 'gear' | 'xp';
  /**
   * The first UTC date ("YYYY-MM-DD") the daily roll may pick it. Modifiers added later carry one,
   * so the days already played keep the modifiers they had.
   */
  since?: string;
};

/** The day the second batch of modifiers joined the daily roll. */
const BATCH_2 = '2026-12-02';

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
    id: 'rain',
    name: 'Rain Night',
    blurb: 'Wet, dark and hard to see. Nobody wants to fight in the rain. Everybody wants to run home.',
    group: 'weather',
    since: BATCH_2,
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
    id: 'viral',
    name: 'Going Viral',
    blurb: "Everyone is filming. Half the things people pull out are phones. Don't shoot a phone.",
    group: 'dispatch',
    since: BATCH_2,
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
    id: 'surplus',
    name: 'Taser Surplus',
    blurb: 'Procurement ordered 400 tasers by mistake. Three spare cartridges, one spare magazine.',
    group: 'gear',
    since: BATCH_2,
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
  {
    id: 'audit',
    name: 'Audit Week',
    blurb:
      'Internal Affairs is reading every report. S and A grades pay extra. Everything else pays in paperwork.',
    group: 'xp',
    since: BATCH_2,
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
  const pick = (g: ModDef['group']) =>
    rng.pick(MODIFIERS.filter((m) => m.group === g && (!m.since || m.since <= date))).id;
  const chosen = [pick(GROUPS[first]!), pick(GROUPS[second]!)];
  return IDS.filter((id) => chosen.includes(id));
}

/** "Full Moon + Rookie Partner". */
export const modNames = (mods: readonly ModId[]): string => mods.map((m) => modById(m).name).join(' + ');

// ---- effects -------------------------------------------------------------------------------

/**
 * The loadout for a shift's mods: Taser at 5% has no spare cartridge, Budget Cuts one spare magazine,
 * and the Taser Surplus three more cartridges but one spare magazine.
 */
export function modEquipment(eq: Equipment, mods: readonly ModId[] | undefined): Equipment {
  if (!mods?.length) return eq;
  return {
    ...eq,
    pistol:
      hasMod(mods, 'budget') || hasMod(mods, 'surplus')
        ? { ...eq.pistol, mags: Math.min(eq.pistol.mags, 1) }
        : eq.pistol,
    taser: hasMod(mods, 'taser5')
      ? { ...eq.taser, spareCartridges: 0 }
      : hasMod(mods, 'surplus')
        ? { ...eq.taser, spareCartridges: eq.taser.spareCartridges + 3 }
        : eq.taser,
  };
}

/**
 * The odds a suspect fights or complies, shifted: under a full moon fewer people stay calm, and
 * the ones who don't split between fighting and running; in the rain fewer fight and more run.
 * Odds are `fight`, `comply`; the rest flee.
 */
export function modIntentOdds(
  odds: { fight: number; comply: number },
  mods: readonly ModId[] | undefined,
): { fight: number; comply: number } {
  let { fight, comply } = odds;
  if (hasMod(mods, 'fullMoon')) {
    comply = Math.max(0, comply - 0.26);
    fight = Math.min(1, fight + 0.1);
  }
  if (hasMod(mods, 'rain')) fight = Math.max(0, fight - 0.1);
  return fight === odds.fight && comply === odds.comply ? odds : { fight, comply };
}

/**
 * Going Viral: what a suspect who meant to fight actually pulls out. On about half the calls
 * (picked from the seed, so every peer and replay agrees) the gun is a phone, and he films instead.
 */
export function modReachItem<T extends string>(
  mods: readonly ModId[] | undefined,
  seed: number,
  item: T,
): T | 'phone' {
  if (item !== 'gun' || !hasMod(mods, 'viral')) return item;
  return hashSeed(`viral:${seed}`) % 2 === 0 ? 'phone' : item;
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
export const QUIPS: readonly string[] = [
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
const RAIN_LINES: readonly string[] = [
  'Be advised, heavy rain tonight. Suspects are running for cover. So is dispatch.',
  'All units, it is raining. Your cruiser windows are not, in fact, closed.',
  'Rain advisory: the department umbrella has been checked out. By the chief. In 2021.',
];
const VIRAL_LINES: readonly string[] = [
  'Heads up, everyone out there is filming tonight. Smile, and check what is in their hand before you do anything.',
  'All units, the press office reminds you a phone is not a weapon. It just feels like one.',
  "Be advised, last night's stop has two million views. Do not make tonight's.",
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

/** Dispatch's word on the rain and the cameras, a couple of seconds after a call starts (once each). */
export function weatherLine(
  mods: readonly ModId[] | undefined,
  seed: number,
  t: number,
  dt: number,
  night = true,
): string | null {
  const due = (at: number) => t >= at && t - dt < at;
  // By day, only the lines that don't say "tonight".
  const fit = (lines: readonly string[]) =>
    night ? lines : lines.filter((l) => !/\btonight\b|\blast night\b/i.test(l));
  const pick = (lines: readonly string[]) => fit(lines)[seed % fit(lines).length]!;
  if (hasMod(mods, 'rain') && due(4.5)) return pick(RAIN_LINES);
  if (hasMod(mods, 'viral') && due(7)) return pick(VIRAL_LINES);
  return null;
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

/** Audit Week's bonus by grade, as a share of the call's own XP. */
const AUDIT_BONUS: Record<string, number> = { S: 0.6, A: 0.3 };

/**
 * Extra XP a modifier pays on a call that was worth `base` XP: a line each, in the department's
 * voice. `seconds` is accept-to-clear (null when unknown); `grade` is the call's grade.
 */
export function modCallXp(
  mods: readonly ModId[] | undefined,
  base: number,
  seconds: number | null,
  grade?: string,
): [string, number][] {
  const parts: [string, number][] = [];
  if (hasMod(mods, 'donut') && seconds !== null) {
    const tier = DONUT_TIERS.find(([s]) => seconds <= s);
    if (tier) parts.push(['Donut Run: quick clear', tier[1]]);
  }
  if (hasMod(mods, 'manual') && base > 0) parts.push(['Never read the manual', Math.round(base * 0.5)]);
  const audit = grade ? AUDIT_BONUS[grade] : undefined;
  if (hasMod(mods, 'audit') && audit && base > 0)
    parts.push(['Audit Week: survived', Math.round(base * audit)]);
  return parts;
}

/** What finishing the day's official Daily Shift pays, on top of its calls. */
export const DAILY_BONUS_XP = 25;
