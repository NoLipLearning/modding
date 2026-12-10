import { createRng } from './rng';
import { recordOf, WANTED } from './stop';
import type { World } from './types';

/**
 * What a pat-down turns up (playtest, Dec 10: "when searching a suspect, there should be a message
 * showing what you have found"). The finds follow the suspect: a wanted driver or a hostile one
 * carries more, a calm one with a clean record usually carries nothing but junk. Rolled on the
 * call's seed with its own dice, so a search never moves the main random stream (co-op stays in sync).
 */

export type FindKind = 'gun' | 'knife' | 'drugs' | 'cash' | 'junk';
export type Find = { kind: FindKind; text: string };

const KNIVES = ['a folding knife', 'a butterfly knife he "uses for fruit"', 'a box cutter, no box'];
const DRUGS = [
  'a baggie of white powder ("it\'s baby formula")',
  'six pre-rolled joints in a sunglasses case',
  "a pill bottle with someone else's name on it",
  'a sandwich bag of mushrooms (not the pizza kind)',
];
const CASH = ['$2,300 in small bills', 'a roll of twenties held with a hair tie', '$41 and a casino chip'];
const JUNK = [
  'a Bitcoin seed phrase on a napkin',
  'three phones, all "his"',
  'a parking ticket from 2019',
  'a half-eaten corn dog',
  'a library card (overdue)',
  'a vape shaped like a USB stick',
  'a business card: "Sovereign Citizen, Esq."',
  'a fortune cookie fortune: "You will be searched"',
  'a TV remote, no explanation',
  'a coupon for 10% off bail bonds',
];

/** Rolls what is in his pockets. `gun` is the gun already in his waistband (found for sure). */
export function rollFinds(world: World, gun: boolean): Find[] {
  const rng = createRng((world.seed ^ 0x5ea7c4) >>> 0);
  const wanted = WANTED.includes(recordOf(world));
  const mood = world.driver.temper?.start ?? 'calm';
  const shady =
    (wanted ? 0.35 : 0) +
    (mood === 'hostile' ? 0.25 : mood === 'nervous' ? 0.2 : mood === 'drunk' ? 0.15 : 0);
  const out: Find[] = [];
  if (gun) out.push({ kind: 'gun', text: 'a loaded pistol in the waistband' });
  if (rng.next() < 0.08 + shady * 0.6) out.push({ kind: 'knife', text: rng.pick(KNIVES) });
  if (rng.next() < 0.12 + shady) out.push({ kind: 'drugs', text: rng.pick(DRUGS) });
  if (rng.next() < 0.05 + shady * 0.4) out.push({ kind: 'cash', text: rng.pick(CASH) });
  // Everyone has something stupid in their pockets.
  if (rng.next() < 0.75) out.push({ kind: 'junk', text: rng.pick(JUNK) });
  return out;
}

/** What the officer says out loud about it. */
export function findsLine(finds: Find[]): string {
  const has = (k: FindKind) => finds.some((f) => f.kind === k);
  if (has('gun')) return "Gun! He's got a gun in his waistband. I've got it.";
  if (has('knife') && has('drugs')) return 'Knife, and... yeah, that is not oregano.';
  if (has('knife')) return 'Blade in the pocket. Taking that.';
  if (has('drugs')) return "No weapons. But we're going to talk about what's in this baggie.";
  return "He's clear. No weapons.";
}
