/**
 * What people wear (character plan C8): four builds, twelve outfits and the small things that can
 * come off (hats, glasses). The rules roll them from the run's seed so both co-op players and the
 * replay see the same person; the client draws them.
 */

/** Body builds: widths, belly and head only. Height stays the same for everyone. */
export const BUILDS = ['slim', 'average', 'heavy', 'stocky'] as const;
export type Build = (typeof BUILDS)[number];

/** Man or woman: sets the body shape, the voice and the grunts (Eric, Dec 20). */
export const SEXES = ['m', 'f'] as const;
export type Sex = (typeof SEXES)[number];

/** Outfits: a set of add-on shapes plus a colour scheme. `tee` (plain tee and jeans) is the default. */
export const OUTFITS = [
  'tee',
  'apron',
  'bartender',
  'tank',
  'jogger',
  'polo',
  'hoodie',
  'robe',
  'suit',
  'hivis',
  'biker',
  'cardigan',
  // Only worn when a call asks for them (the rolled people never do).
  'western',
  'workwear',
  'sweatshirt',
  'quilted',
  'turnout',
  'medic',
  'judge',
] as const;
/** A hairstyle a call can ask for; otherwise it comes from the person's colours. */
export const HAIRDOS = ['short', 'long', 'buzz', 'bald', 'bun', 'curly', 'set', 'crop', 'bob'] as const;
export type Hairdo = (typeof HAIRDOS)[number];
export type Outfit = (typeof OUTFITS)[number];

/** Hats that come off on a head hit. */
export const HATS = [
  'cap',
  'visor',
  'beanie',
  'hardhat',
  'headlamp',
  'fireHelmet',
  'chiefHelmet',
  'santa',
  'skiMask',
] as const;
export type Hat = (typeof HATS)[number];

/** How dispatch says it ("red cap", "a bathrobe"), for descriptions. */
export const OUTFIT_WORDS: Record<Outfit, string> = {
  tee: 'T-shirt and jeans',
  apron: 'work apron',
  bartender: 'white shirt and black vest',
  tank: 'stained tank top',
  jogger: 'running gear',
  polo: 'polo shirt',
  hoodie: 'hoodie',
  robe: 'bathrobe and slippers',
  suit: 'suit',
  hivis: 'hi-vis vest',
  biker: 'leather biker vest',
  cardigan: 'cardigan',
  western: 'western shirt and a big belt buckle',
  workwear: 'tan work clothes',
  sweatshirt: 'old sweatshirt',
  quilted: 'quilted vest over a work shirt',
  turnout: 'firefighter gear',
  medic: 'white medic uniform',
  judge: "black judge's robe",
};
export const HAT_WORDS: Record<Hat, string> = {
  cap: 'cap',
  visor: 'visor',
  beanie: 'beanie',
  hardhat: 'hard hat',
  santa: 'Santa hat',
  skiMask: 'ski mask',
  headlamp: 'headlamp',
  fireHelmet: 'fire helmet',
  chiefHelmet: 'white fire helmet',
};
