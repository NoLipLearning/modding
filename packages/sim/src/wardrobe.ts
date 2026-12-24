import type { Look } from './looks';

/**
 * What the people in each call wear, dressed by hand (Eric, Dec 23): who somebody is should show before
 * they speak, and nobody in a call may match anybody else. It goes over the look in the call's own file,
 * which came from a shared set of bystanders, so the same olive top used to turn up in six calls.
 * People are named as scripts name them (`driver`, `extra1`, a bystander's id). The suspect is dressed in
 * the call's file, because dispatch describes him.
 */
type Wear = Partial<Omit<Look, 'skin' | 'sex'>>;

export const WARDROBE: Record<string, Record<string, Wear>> = {
  'domestic-3b': {
    kara: { outfit: 'tank', top: 0x2fa39a, bottom: 0x2b3552, hairdo: 'long' },
    neighbor: { outfit: 'robe', top: 0xe39ab4, bottom: 0x8a7a8a, hairdo: 'bun', glasses: true },
    mom: { outfit: 'cardigan', top: 0xc7922e, bottom: 0x4a2f3a, hairdo: 'set', old: true },
  },
  'gas-station-armed': {
    pizza: { outfit: 'polo', top: 0xf2c230, bottom: 0x2a3f66, hat: 'cap', hairdo: 'short' },
  },
  shoplifter: {
    extra1: { outfit: 'biker', top: 0x26221f, bottom: 0x31445e },
    clerk: { outfit: 'apron', top: 0x2f8a55, bottom: 0x24262c, hairdo: 'bun' },
    shopper: { outfit: 'cardigan', top: 0xb0568a, bottom: 0xb8a888, hairdo: 'bob' },
    streamer: { outfit: 'tank', top: 0x35b5e0, bottom: 0xe4e0d8, hairdo: 'long' },
  },
  'person-in-crisis': { jogger: { outfit: 'jogger', top: 0xe0592f, bottom: 0x24262c } },
  'bar-fight': {
    otherMan: { outfit: 'western', top: 0x3f6fb5, bottom: 0x6a5238, hairdo: 'short' },
    bartender: { outfit: 'bartender', top: 0xe8e6e0, bottom: 0x18181c, hairdo: 'buzz' },
    patron: { outfit: 'tank', top: 0xe08a2c, bottom: 0x3a3226, hairdo: 'bob' },
    patron2: { outfit: 'sweatshirt', top: 0x8a3fa0, bottom: 0x6b7f9a, hairdo: 'curly' },
    lawyer: { outfit: 'suit', top: 0x7c8390, bottom: 0x7c8390, glasses: true, hairdo: 'crop' },
  },
  'barricaded-man': {
    sister: { outfit: 'cardigan', top: 0xc9d13e, bottom: 0x2f4a6a, hairdo: 'curly', glasses: true },
  },
  'noise-complaint': {
    kara: { outfit: 'tank', top: 0xffb020, bottom: 0x2f8f9a, hairdo: 'curly' },
    neighbor: { outfit: 'robe', top: 0x8fb7a0, bottom: 0x5a6a60, hairdo: 'bun' },
    mom: { outfit: 'quilted', top: 0x35507a, bottom: 0x3e2723, hairdo: 'bald', old: true },
  },
  'drunk-disorderly': {
    otherMan: { outfit: 'suit', top: 0x4d7fb8, bottom: 0x4d7fb8, hairdo: 'crop' },
    bartender: { outfit: 'bartender', top: 0xb9b4a8, bottom: 0x18181c, hairdo: 'bun' },
    patron: { outfit: 'polo', top: 0xe0a03a, bottom: 0x5a5140, hairdo: 'bald' },
    patron2: { outfit: 'cardigan', top: 0xfbf8f2, bottom: 0xf4efe6, hairdo: 'long' },
  },
  'alley-prowler': {
    clerk: { outfit: 'robe', top: 0x6f9ad0, bottom: 0xc8c0b0, hairdo: 'short' },
    pizza: { outfit: 'hivis', top: 0xd98a2b, bottom: 0x4a5a3a, hat: 'beanie' },
  },
  'pump-dispute': {
    clerk: { outfit: 'workwear', top: 0x2f9a5a, bottom: 0x2b2f3a, hairdo: 'bun' },
    pizza: { outfit: 'tank', top: 0xe8e2d2, bottom: 0x35507a, hat: 'cap' },
    waiting: { outfit: 'suit', top: 0x9a5fc0, bottom: 0x4a3a5a, hairdo: 'bob' },
  },
  'park-streaker': { jogger: { outfit: 'jogger', top: 0xe0592f, bottom: 0x24262c } },
  'hedge-feud': {
    sister: { outfit: 'cardigan', top: 0xf09ab0, bottom: 0x4a5a7a, hairdo: 'set', glasses: true, old: true },
  },
  'gamer-welfare': { roommate: { outfit: 'tank', top: 0xc9c15a, bottom: 0x8a4a3a, hairdo: 'buzz' } },
  'free-refill': {
    otherMan: { outfit: 'quilted', top: 0x3f74b0, bottom: 0x4a4e56, hat: 'cap' },
    bartender: { outfit: 'apron', top: 0xf2a0c0, bottom: 0x3a3a44, hairdo: 'bun' },
  },
  'donut-heist': {
    clerk: { outfit: 'apron', top: 0x7fb8a8, bottom: 0x2b2d33, hairdo: 'bun' },
    pizza: { outfit: 'polo', top: 0xe0382e, bottom: 0x2a3f66, hat: 'cap' },
  },
  'checkout-time': { sister: { outfit: 'cardigan', top: 0x7a4ab0, bottom: 0x2a2c34, glasses: true } },
  'room-four': {
    grandson: { outfit: 'hoodie', top: 0xd8b83a, bottom: 0x3a4a5a, hat: 'beanie', glasses: true },
  },
  'motel-noise': {
    neighbor: { outfit: 'robe', top: 0x9ad0c0, bottom: 0x5a7a7a, hairdo: 'curly' },
    mom: { outfit: 'polo', top: 0x3a5aa0, bottom: 0xb8a070, hairdo: 'bald', glasses: true },
  },
  'report-an-officer': {
    neighbor: { outfit: 'workwear', top: 0x2f4a78, bottom: 0x23304a, hairdo: 'crop' },
  },
  'evidence-return': {
    clerk: { outfit: 'workwear', top: 0x2f4a78, bottom: 0x23304a, hairdo: 'buzz' },
    shopper: { outfit: 'jogger', top: 0xf07030, bottom: 0x3a3a44, hat: 'hardhat' },
  },
  'end-of-the-pier': {
    jogger: { outfit: 'quilted', top: 0xd98a20, bottom: 0x2f4058, hat: 'cap', old: true },
  },
  'grill-incident': {
    otherMan: { outfit: 'tank', top: 0xe8e2d2, bottom: 0x4a6a9a, hat: 'cap' },
    bartender: { outfit: 'polo', top: 0x2fa090, bottom: 0xc8b48a, hat: 'visor', hairdo: 'bob' },
    patron: { outfit: 'robe', top: 0xb04a4a, bottom: 0x5a5a60, hairdo: 'bald', old: true },
    patron2: { outfit: 'western', top: 0x8a5fc0, bottom: 0x3a3226, hairdo: 'short' },
  },
  'bake-sale': {
    clerk: { outfit: 'apron', top: 0xf0b8c8, bottom: 0x6a4a5a, hairdo: 'set', glasses: true, old: true },
    pizza: { outfit: 'suit', top: 0x9a7a4a, bottom: 0x9a7a4a, hairdo: 'bald' },
  },
  'unit-13': {
    clerk: { outfit: 'western', top: 0xc03a2a, bottom: 0x3a4a6a, hairdo: 'short' },
    pizza: { outfit: 'cardigan', top: 0xe0c050, bottom: 0x3a3a44, hairdo: 'bun' },
  },
  'flamingo-violation': {
    sister: { outfit: 'suit', top: 0xe890a8, bottom: 0xe890a8, hairdo: 'set', glasses: true, old: true },
  },
  'case-mailbox-bandit': {
    clerk: { outfit: 'apron', top: 0x2f8a55, bottom: 0x24262c, hairdo: 'short' },
    shopper: { outfit: 'hivis', top: 0xe08a30, bottom: 0x3a4a6a, hairdo: 'bald' },
    streamer: { outfit: 'tank', top: 0x35b5e0, bottom: 0xe4e0d8, hairdo: 'long' },
  },
  'case-karaoke-night': {
    otherMan: { outfit: 'tee', top: 0x3f8fd0, bottom: 0x6a5238, hairdo: 'curly' },
    bartender: { outfit: 'bartender', top: 0xe8e6e0, bottom: 0x18181c, hairdo: 'buzz' },
    patron: { outfit: 'western', top: 0xc8642c, bottom: 0x3a3226, hat: 'cap' },
    patron2: { outfit: 'cardigan', top: 0x9a3fa8, bottom: 0x5a4a6a, hairdo: 'curly' },
    lawyer: { outfit: 'suit', top: 0x7c8390, bottom: 0x7c8390, glasses: true, hairdo: 'crop' },
  },
  'case-hoa-standoff': {
    sister: { outfit: 'cardigan', top: 0xc9d13e, bottom: 0x2f4a6a, hairdo: 'curly', glasses: true },
  },
  'case-duck-pond-accords': {
    jogger: { outfit: 'suit', top: 0x8a3f4a, bottom: 0x8a3f4a, hairdo: 'crop', glasses: true },
  },
  'case-pump-three': {
    clerk: { outfit: 'workwear', top: 0x2f9a9a, bottom: 0x2b2f3a, hairdo: 'short' },
    pizza: { outfit: 'hivis', top: 0xe0702c, bottom: 0x35507a, hat: 'beanie' },
  },
  'case-captains-father': { clerk: { outfit: 'robe', top: 0x6f9ad0, bottom: 0xc8c0b0, hairdo: 'short' } },
  'case-union-party': {
    kara: { outfit: 'tank', top: 0xffb020, bottom: 0x2f8f9a, hairdo: 'long' },
    neighbor: { outfit: 'robe', top: 0x8fb7a0, bottom: 0x5a6a60, hairdo: 'bun' },
    mom: { outfit: 'suit', top: 0x5a4a3a, bottom: 0x5a4a3a, hairdo: 'bald', old: true },
    dutch: { outfit: 'western', top: 0x3f74c0, bottom: 0x4a3d2c, hairdo: 'short' },
  },
  'case-last-cruller': { clerk: { outfit: 'apron', top: 0xe88ab0, bottom: 0x2b2d33, hairdo: 'bun' } },
  'case-do-not-disturb': { sister: { outfit: 'cardigan', top: 0x7a4ab0, bottom: 0x2a2c34, glasses: true } },
  'case-bake-sale-cartel': {
    clerk: { outfit: 'apron', top: 0xf0c84a, bottom: 0x7a4a5a, hairdo: 'set', old: true },
    pizza: { outfit: 'suit', top: 0xa03a5a, bottom: 0x3a3a44, hairdo: 'crop' },
  },
  'case-complaint-unit-12': {
    neighbor: { outfit: 'workwear', top: 0x2f4a78, bottom: 0x23304a, hairdo: 'bun' },
  },
  'robbery-in-progress': { clerk: { outfit: 'apron', top: 0x3aa08a, bottom: 0x2b2d33, hairdo: 'bob' } },
  'birch-produce': {
    clerk: { outfit: 'apron', top: 0x5a9a3a, bottom: 0x4a3d2c, hairdo: 'curly' },
    pizza: { outfit: 'quilted', top: 0x3f6fa8, bottom: 0x3a3a44, hat: 'cap' },
  },
  'spin-cycle': {
    clerk: { outfit: 'tee', top: 0xe8b83a, bottom: 0x4a4e6a, hairdo: 'bun' },
    pizza: { outfit: 'robe', top: 0xd86a8a, bottom: 0x6a5a6a, hairdo: 'curly' },
  },
  'cartel-shootout': {
    extra1: { outfit: 'polo', top: 0xe88a90, bottom: 0xc8b48a, hat: 'visor', glasses: false },
    extra2: { outfit: 'western', top: 0x2f9a9a, bottom: 0x4a3d2c, hairdo: 'short' },
    extra3: { outfit: 'jogger', top: 0xd8b030, bottom: 0x5a4a20, hairdo: 'buzz' },
    hoa: { outfit: 'cardigan', top: 0xc8a0e0, bottom: 0xd8d0c0, hairdo: 'set', old: true },
    lawyer: { outfit: 'suit', top: 0x9aa0a8, bottom: 0x9aa0a8, glasses: true, hairdo: 'crop' },
  },
  'bank-heist': {
    extra1: { outfit: 'biker', top: 0x1a1a1a, bottom: 0x2a2a2a, hairdo: 'buzz', hat: 'skiMask' },
    extra2: { outfit: 'hoodie', top: 0x1c3060, bottom: 0x2c2c2c, hairdo: 'buzz', hat: 'skiMask' },
    ride: { outfit: 'polo', top: 0x3a7ab8, bottom: 0x3a3a44, hat: 'cap' },
    teller: { outfit: 'cardigan', top: 0xe8a0b8, bottom: 0x2b2d33, hairdo: 'long' },
    manager: { outfit: 'suit', top: 0x2f7a80, bottom: 0x2f7a80, hairdo: 'bun', glasses: true },
    customer: { outfit: 'quilted', top: 0x9a5ab0, bottom: 0x8a8478, hairdo: 'set', old: true },
  },
};

/** The people who can wander into any call (`content/incidents/walk-ons.json`). */
export const WALK_ON_WARDROBE: Record<string, Wear> = {
  delivery: { outfit: 'polo', top: 0x8a5a2c, bottom: 0x5a3a20, hat: 'cap' },
  podcaster: { outfit: 'cardigan', top: 0x4aa0a0, bottom: 0x2d3138, glasses: true, hairdo: 'bob' },
  appMom: { outfit: 'quilted', top: 0xd85a80, bottom: 0x2b3552, hairdo: 'bob' },
  sovereign: { outfit: 'western', top: 0x9a2f2f, bottom: 0x4a3d2c, hairdo: 'long' },
  detector: { outfit: 'workwear', top: 0xb09a62, bottom: 0x7a6a48, hat: 'visor', glasses: true },
  candidate: { outfit: 'suit', top: 0x2a4a9a, bottom: 0x2a4a9a, hairdo: 'crop' },
  tourist: { outfit: 'polo', top: 0xff8a50, bottom: 0xd8c8a0, hat: 'visor' },
  hoaPresident: { outfit: 'polo', top: 0xa8d0e8, bottom: 0xc8b48a, hat: 'visor', glasses: true },
  cryptoBro: { outfit: 'quilted', top: 0x5a4ae0, bottom: 0xc8c0b0, hairdo: 'crop' },
  conspiracyUncle: { outfit: 'hoodie', top: 0x5a6a30, bottom: 0x4a4636, hairdo: 'bald', old: true },
  influencer: { outfit: 'tank', top: 0xf0f0a0, bottom: 0xf0f0f0, hairdo: 'curly' },
  manager: { outfit: 'cardigan', top: 0xd0b0a0, bottom: 0x5a5048, hairdo: 'short', glasses: true },
  stoner: { outfit: 'hoodie', top: 0x6ab04a, bottom: 0x5a4a6a, hat: 'beanie' },
  gymGuy: { outfit: 'tank', top: 0x30d080, bottom: 0x24262c, hairdo: 'buzz', build: 'stocky' },
  nosyNeighbor: { outfit: 'robe', top: 0xb088d0, bottom: 0x8a7a8a, hairdo: 'set', old: true },
  unionRep: { outfit: 'suit', top: 0x4a2a30, bottom: 0x4a2a30, hairdo: 'bun' },
};

/** Clear tops for somebody rolled from the seed who would match a person already on the call. */
const SPARE = [
  0xe0592f, 0x2fa39a, 0xf2c230, 0x3f74c0, 0xe88ab0, 0x5a9a3a, 0x8a4ab0, 0xe8e2d2, 0x8a3a2a, 0x2d3138,
];

/** How far apart two colours look, near enough: black to white is about 760. */
export function apart(a: number, b: number): number {
  const r = (a >> 16) - (b >> 16);
  const g = ((a >> 8) & 255) - ((b >> 8) & 255);
  const c = (a & 255) - (b & 255);
  const m = ((a >> 16) + (b >> 16)) / 512;
  return Math.sqrt((2 + m) * r * r + 4 * g * g + (3 - m) * c * c);
}
/** Closer than this and two tops read as the same one across a street. */
export const SAME = 95;

/** Gives a rolled person another top if theirs is taken: the spare furthest from everybody else's. */
export function ownTop(look: Look, taken: readonly number[]): void {
  const gap = (c: number) => Math.min(Infinity, ...taken.map((t) => apart(c, t)));
  if (gap(look.top) >= SAME) return;
  const was = look.top;
  look.top = SPARE.reduce((best, c) => (gap(c) > gap(best) ? c : best), look.top);
  if (look.bottom === was) look.bottom = look.top;
}
