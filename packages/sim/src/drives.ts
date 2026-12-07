import { hashSeed } from './modifiers';

/**
 * Livelier drives: while the unit is on its way to a call, dispatch passes on what the caller says
 * next. Lines are picked from the shift's seed and the call's number, never its dice, so both co-op
 * players hear the same ones and the calls play out as before.
 */

/** Seconds after accepting a call that each en-route update may come (if the unit is still driving). */
export const EN_ROUTE_UPDATES = [14, 38, 66, 100] as const;

/** What the caller says next. `{address}` becomes the call's address. */
export const EN_ROUTE_LINES: readonly string[] = [
  'Update on {address}: caller called back to ask if you are coming. We said yes. We said it confidently.',
  'Update on {address}: caller wants to know if you can turn the siren off when you arrive. The neighbours are sleeping.',
  'Update on {address}: caller is now filming the scene and asks that you come in from the left. Better light.',
  'Update on {address}: caller says take your time, it has calmed down. Caller then screamed. Do not take your time.',
  'Update on {address}: caller has asked for "the nice officer from last time". There was no last time.',
  'Update on {address}: caller has made coffee for the responding officer. Do not drink the coffee.',
  'Update on {address}: caller says the situation is "escalating vibes-wise". We do not know what that means either.',
  'Update on {address}: caller has hung up. Caller has called back. Caller has hung up again. Proceed.',
  'Update on {address}: caller asks if this will be on the news. Please do not promise anything.',
  'Update on {address}: caller would like to rate this call. We told her it is still going.',
  'Update on {address}: a second caller now reports the first caller. Proceed with an open mind.',
  'Update on {address}: caller says the subject is "being weird about it". That is all we have.',
  'Update on {address}: caller has gone inside to put on real pants. Expect a short delay in cooperation.',
  'Update on {address}: caller has offered to describe the subject. The description is "a guy".',
  'Update on {address}: caller is asking for your badge number in advance. For the complaint. Just in case.',
  'Update on {address}: caller now says it might be nothing. Caller has said this four times. It is never nothing.',
  'Update on {address}: neighbours are gathering. One of them brought chairs.',
  "Update on {address}: the caller's dog is barking at the scene. The dog has been told to stand by.",
  'Be advised, traffic: a mattress in the road on Route 9. Nobody is claiming it. Do not sleep on it.',
  'Be advised, traffic: the light at Main and Cedar is stuck on yellow. Everyone is going for it. Including us.',
  'Be advised, traffic: a slow-moving parade of one man on a mobility scooter heading east. Pass with respect.',
  'Be advised, traffic: a goose is in the left lane on Harbor Rd. The goose has the right of way. Legally, somehow.',
  'Be advised: Unit 14 says you drove past him and did not wave. He is hurt.',
  'Be advised: the city has repainted the lines on Elm St. They are wrong. Drive between the wrong lines.',
];

/** The en-route update for call `n`'s `k`-th window, or null. Every line plays before any repeats. */
export function enRouteLine(seed: number, n: number, k: number, address: string): string {
  const len = EN_ROUTE_LINES.length;
  const i = (hashSeed(`enroute:${seed}`) + n * EN_ROUTE_UPDATES.length + k) % len;
  return EN_ROUTE_LINES[i]!.replace('{address}', address);
}
