import { hashSeed } from './modifiers';

/**
 * Livelier drives: while the unit is on its way to a call, dispatch passes on what the caller says
 * next. Lines are picked from the shift's seed and the call's number, never its dice, so both co-op
 * players hear the same ones and the calls play out as before.
 */

/** Seconds after accepting a call that each en-route update may come (if the unit is still driving). */
export const EN_ROUTE_UPDATES = [32, 80] as const;

/** What the caller says next. `{address}` becomes the call's address. */
export const EN_ROUTE_LINES: readonly string[] = [
  "Update on {address}. She called back, she wants to know if you're close.",
  "Update on {address}. They're asking can you turn the siren off when you get there. The baby's asleep.",
  "Update on {address}. Caller's outside filming it now. I told her to go back in.",
  'Update on {address}. He says it calmed down. I can still hear it, though.',
  'Update on {address}. Caller hung up on me.',
  "Update on {address}. Second caller. This one says it's the first caller's fault.",
  'Update on {address}. I lost her, she put the phone down somewhere. I can hear yelling.',
  "Update on {address}. She says it's fine now. She said that last time, too.",
  "Update on {address}. Caller won't give a description. She says you'll know when you see him.",
  'Update on {address}. He wants to know if this is gonna cost him anything.',
  "Update on {address}. Caller wants your badge number. I didn't give it to her.",
  "Update on {address}. There's a crowd out front. Somebody brought chairs.",
  "Update on {address}. There's a dog. I don't know if it's a nice dog.",
  'Update on {address}. Now he says he never called us.',
  "Update on {address}. I asked if anybody's hurt and she said not yet.",
  "Update on {address}. Caller says it's the same guy as last time. I don't know what last time was.",
  "Update on {address}. I've got her on hold. She doesn't like being on hold.",
  "Update on {address}. He's getting in his car. No, he's getting back out.",
  "Heads up, there's a mattress in the road on Route Nine. Nobody's picked it up yet.",
  "Heads up, that light at Main and Cedar's stuck again. Just be careful through there.",
  "Heads up, there's a guy on a mobility scooter in the right lane on Harbor. He's got a flag on it.",
  'Heads up, that goose is on Harbor Road now.',
  'Unit twelve, Fourteen says you drove right past him. He was waving.',
  "Heads up, they painted the lines wrong on Elm. Go slow, everybody's all over the place.",
];

/** The en-route update for call `n`'s `k`-th window, or null. Every line plays before any repeats. */
export function enRouteLine(seed: number, n: number, k: number, address: string): string {
  const len = EN_ROUTE_LINES.length;
  const i = (hashSeed(`enroute:${seed}`) + n * EN_ROUTE_UPDATES.length + k) % len;
  return EN_ROUTE_LINES[i]!.replace('{address}', address);
}
