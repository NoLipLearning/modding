import { clamp, damp } from '@ci/shared';
import { DT } from './types';

/**
 * People who are hurt, terrified or on something: an unsteady walk and twitches, laid over whatever pose they
 * are in. For any person in any call (docs/staging.md, `stagger` and `twitch`). Pure: the same person at the
 * same time is always in the same place in it, so co-op and the replay agree, and nothing here rolls the
 * world's dice.
 */

/** A number from 0 to 1 that belongs to these three and never changes. */
function luck(seed: number, which: number, n: number): number {
  const v = Math.sin(seed * 12.9898 + which * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
}
/** Goes from one chance place to the next every `every` seconds, quickly, and hangs there: -1 to 1. */
function lurch(seed: number, which: number, t: number, every: number): number {
  const at = t / every + which * 0.37;
  const n = Math.floor(at);
  const k = Math.min(1, (at - n) / 0.6);
  const e = k * k * (3 - 2 * k);
  const [a, b] = [luck(seed, which, n) * 2 - 1, luck(seed, which, n + 1) * 2 - 1];
  return a + (b - a) * e;
}

/** Someone's own number, from their id. */
export const seedOf = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

/** How fast, against their usual pace, somebody this unsteady goes right now: they stop, then rush on. */
export function surge(seed: number, t: number, amt: number): number {
  return clamp(1 + amt * (0.05 + 0.8 * lurch(seed, 1, t, 0.55)), 0.2, 1.8);
}
/** How far off the straight line they head (radians). */
export const weave = (seed: number, t: number, amt: number): number => amt * 0.75 * lurch(seed, 2, t, 0.7);

/** Goes into a stagger, or out of one, over half a second. Returns how far in they are. */
export function swayTo(p: { sway?: number }, amt: number): number {
  const now = damp(p.sway ?? 0, amt, 4, DT);
  if (now > 0.02) return (p.sway = now);
  if (amt > 0) p.sway = now;
  else delete p.sway;
  return 0;
}

/**
 * Keeping their balance while they go: arms flung out to the sides, one up as the other drops, the chest
 * thrown forward and round. `amt` is 0 (steady) to 1 (barely on their feet), `up` how long they have been going.
 */
export function staggerPose(out: number[], seed: number, t: number, amt: number, up = 9): void {
  const l = lurch(seed, 3, t, 0.42);
  const r = lurch(seed, 4, t, 0.47);
  const [front, twist] = [lurch(seed, 5, t, 0.5), lurch(seed, 6, t, 0.62)];
  const mix = (i: number, to: number) => (out[i] = out[i]! + (to - out[i]!) * Math.min(1, amt * 1.1));
  mix(6, -0.25 + 0.45 * lurch(seed, 7, t, 0.5));
  mix(7, 1.1 + 0.55 * l);
  mix(8, -0.6 + 0.5 * r);
  mix(9, -0.25 + 0.45 * lurch(seed, 8, t, 0.44));
  mix(10, -1.1 - 0.55 * r);
  mix(11, -0.6 + 0.5 * l);
  // Only just up off the ground: still bent double.
  const bent = Math.max(0, 1 - up / 1.6);
  out[2]! += amt * (0.2 + 0.22 * front + 0.55 * bent);
  out[4]! -= amt * (0.12 * front + 0.3 * bent);
  out[3]! += amt * 0.34 * twist;
  out[5]! -= amt * 0.25 * twist;
  // Now and then a knee nearly goes.
  out[0]! -= amt * (0.05 + 0.1 * Math.max(0, lurch(seed, 9, t, 0.8)) + 0.12 * bent);
}

/** One jerk, `s` seconds in: there in a twentieth of a second, held for a moment, and let go. */
const jerk = (s: number): number =>
  s < 0 ? 0 : s < 0.05 ? s / 0.05 : s < 0.15 ? 1 : Math.exp(-(s - 0.15) / 0.09);

/** [pose angle, how far it goes, about how often it may (seconds)], and what goes along with it. */
const TICS: readonly (readonly [
  angle: number,
  size: number,
  every: number,
  also?: readonly [number, number],
])[] = [
  [5, 0.75, 1.1], // the head snaps round
  [4, -0.4, 1.7, [2, 0.1]], // and back, or down
  [7, 0.55, 1.3, [6, -0.35]], // the left shoulder
  [10, -0.55, 1.5, [9, -0.35]], // the right one
  [8, -1.0, 0.9], // the hands
  [11, -1.0, 1.05],
  [3, 0.35, 2.1, [2, 0.14]], // the whole back
];

/** Twitches: jerks of the head, shoulders, hands and back that come in fits. `amt` 0 to 1. */
export function twitchPose(out: number[], seed: number, t: number, amt: number): void {
  if (amt <= 0) return;
  // A fit of them, then a moment's peace. Someone really bad hardly gets any.
  const often = amt * Math.sqrt(amt);
  const fit = 0.5 + 0.5 * lurch(seed, 20, t, 1.9);
  TICS.forEach(([i, size, every, also], c) => {
    const at = t / every + c * 0.41;
    const n = Math.floor(at);
    if (luck(seed, 30 + c, n) > often * (0.35 + 0.65 * fit)) return;
    const s = (at - n) * every - luck(seed, 40 + c, n) * every * 0.4;
    // Often it goes twice.
    const v = jerk(s) + (luck(seed, 50 + c, n) < 0.5 ? 0.8 * jerk(s - 0.24) : 0);
    // A head goes either way; the rest have one way to go.
    const way = i === 5 || i === 3 || i === 4 ? (luck(seed, 60 + c, n) < 0.5 ? -1 : 1) : 1;
    const k = v * way * (0.6 + 0.4 * amt);
    out[i]! += size * k;
    if (also) out[also[0]]! += also[1] * Math.abs(k) * Math.sign(size * also[1]) * Math.sign(size);
  });
  // Underneath it they never stop shaking.
  const shake = amt * 0.05;
  out[8]! += shake * Math.sin(t * 31 + seed);
  out[11]! += shake * Math.sin(t * 28 + seed * 2);
  out[4]! += shake * 0.5 * Math.sin(t * 24 + seed);
}

/**
 * Knocked off balance (a car's tap, a shove): the top half is left behind for a moment, then they catch
 * themselves, arms going round. `reel` is how long since, and how much of it is left (1 to 0).
 */
export function reelPose(
  out: number[],
  seed: number,
  t: number,
  reel: readonly [since: number, left: number, blind?: 1],
): void {
  const [since, left, blind] = reel;
  const amt = Math.min(1, since / 0.08) * Math.sqrt(clamp(left, 0, 1));
  if (amt <= 0) return;
  // Faster than somebody who is only unsteady: they have a moment to save it.
  staggerPose(out, seed, t * 1.9, amt);
  if (blind) {
    // Bent over with the heels of both hands in their eyes, rubbing, coughing.
    const k = Math.min(1, since / 0.25) * Math.min(1, left * 1.5);
    const rub = 0.16 * Math.sin(t * 11 + seed);
    const to = [-2.3, 0.4 + rub, -2.05, -2.3, -0.4 + rub, -2.05];
    for (let i = 0; i < 6; i++) out[6 + i]! += (to[i]! - out[6 + i]!) * k;
    const cough = Math.max(0, Math.sin(t * 2.3 + seed)) * Math.sin(t * 17);
    out[2]! += k * (0.3 + 0.1 * cough);
    out[4]! += k * (0.22 + 0.08 * cough);
    return;
  }
  const whip = Math.exp(-since / 0.16) * amt;
  out[2]! -= 0.65 * whip;
  out[4]! += 0.55 * whip;
  // Big windmills, one arm behind the other.
  const w = since * 13 + seed;
  out[6]! += amt * 1.3 * Math.sin(w);
  out[9]! += amt * 1.3 * Math.sin(w + 2.4);
}
