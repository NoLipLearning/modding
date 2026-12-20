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
] as const;
export type Outfit = (typeof OUTFITS)[number];

/** Hats that come off on a head hit. */
export const HATS = ['cap', 'visor', 'beanie', 'hardhat', 'headlamp'] as const;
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
};
export const HAT_WORDS: Record<Hat, string> = {
  cap: 'cap',
  visor: 'visor',
  beanie: 'beanie',
  hardhat: 'hard hat',
  headlamp: 'headlamp',
};
