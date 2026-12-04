import { pendingCall, type Shift, type ShiftLine } from './shift';

/**
 * On-view moments (places-and-calls plan, step P8): between calls, now and then something small
 * happens to a passer-by near the unit. Walk up to them (on foot, within a couple of metres) for a
 * short exchange, or drive past: ignoring one costs nothing. Picked from the shift's seed without
 * touching its dice, so both co-op players see the same ones and the calls stay as they were.
 */
export type Sight = {
  id: string;
  /** The radio notice when it starts. */
  notice: string;
  /** The waypoint label over the person. */
  label: string;
  /** What the passer-by is called in the captions. */
  name: string;
  /** How they stand while it lasts (one of the town's wait poses). */
  pose: string;
  /** The exchange when an officer walks up: you, then them, then (sometimes) dispatch. */
  lines: readonly (readonly [ShiftLine['who'], string])[];
};

export const SIGHTS: readonly Sight[] = [
  {
    id: 'bench-sleeper',
    notice: 'Someone is fast asleep on the bus bench up ahead. Check on them, or let them dream.',
    label: 'ASLEEP',
    name: 'Bench sleeper',
    pose: 'staring',
    lines: [
      ['officer', 'Sir? Wake up. The bus came and went. Twice.'],
      ['local', "I'm not asleep. I'm resting my eyes. Aggressively."],
      ['dispatch', 'Logged as a wellness check. He is well. He is very well rested.'],
    ],
  },
  {
    id: 'lost-tourist',
    notice: 'A passer-by is waving at your unit like they are landing a plane.',
    label: 'WAVING',
    name: 'Tourist',
    pose: 'looking',
    lines: [
      ['officer', 'Everything alright?'],
      ['local', 'Which way to the harbor? My phone says I am in the harbor. I am not wet.'],
      ['officer', 'East. Follow the seagulls and the smell.'],
    ],
  },
  {
    id: 'meter-argument',
    notice: 'Someone is yelling at a parking meter. The meter is winning.',
    label: 'ARGUING',
    name: 'Motorist',
    pose: 'staring',
    lines: [
      ['officer', "Sir, step away from the meter. It can't hear you."],
      ['local', 'It ate four quarters and gave me nine minutes. That is theft, officer. Arrest it.'],
      ['dispatch', 'Public Works says the meter has a clean record.'],
    ],
  },
  {
    id: 'lemonade',
    notice: 'Unlicensed lemonade stand on the corner. Enforce the code, or buy a cup.',
    label: 'LEMONADE',
    name: 'Young entrepreneur',
    pose: 'waiting',
    lines: [
      ['officer', 'Do you have a permit for this stand?'],
      ['local', 'Five dollars a cup. The lemon is organic. The permit is extra.'],
      ['dispatch', 'Unit, the chief says buy two and look the other way.'],
    ],
  },
  {
    id: 'cat-walker',
    notice: 'A person is walking a cat on a leash. Mostly the cat is walking the person.',
    label: 'CAT',
    name: 'Cat owner',
    pose: 'looking',
    lines: [
      ['officer', 'Ma’am, is that cat... okay?'],
      ['local', 'He is fine. He is just choosing not to move. We respect his choices.'],
    ],
  },
  {
    id: 'pigeon-truther',
    notice: 'Someone is reading pamphlets aloud to the pigeons. The pigeons look nervous.',
    label: 'PAMPHLETS',
    name: 'Concerned citizen',
    pose: 'reading',
    lines: [
      ['officer', 'Morning. What are we telling the birds today?'],
      ['local', 'The truth. They are drones, officer. Write that down. Why are you not writing that down?'],
      ['officer', 'I am writing it down.'],
    ],
  },
];

/** Seconds a sight lasts before the person walks on. */
export const SIGHT_FOR = 60;
/** Seconds between sights. */
const SIGHT_GAP: [number, number] = [70, 160];
/** How close an officer on foot must come to start the exchange (metres). */
export const SIGHT_REACH = 2.5;
/** Where a sight may start: not too close to the unit, not out of sight. */
const SIGHT_NEAR = 15;
const SIGHT_FAR = 60;

/** A sight under way: which one, whose walker, and when it ends. */
export type SightNow = { id: string; walker: number; until: number };

/** A whole number from the seed, without the shift's dice. */
function hashed(seed: number, salt: number, n: number): number {
  let h = (seed ^ Math.imul(salt + 7, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

const gap = (shift: Shift, k: number) =>
  SIGHT_GAP[0] + hashed(shift.seed, 500 + k, SIGHT_GAP[1] - SIGHT_GAP[0]);

/** The sight showing now, if any, with where its person is (for the waypoint). */
export function sightNow(shift: Shift): { sight: Sight; pos: { x: number; y: number; z: number } } | null {
  const s = shift.sight;
  if (!s || shift.call) return null;
  const w = shift.patrol.walkers[s.walker];
  const sight = SIGHTS.find((x) => x.id === s.id);
  return w && sight ? { sight, pos: w.pos } : null;
}

/** One patrol tick of on-view moments. `say` puts a line on the shift radio. */
export function updateSights(
  shift: Shift,
  say: (who: ShiftLine['who'], text: string, name?: string) => void,
): void {
  if (shift.opts.tutorial || shift.opts.firstShift) return;
  const seen = (shift.sightsSeen ??= []);
  shift.nextSightAt ??= gap(shift, 0);
  const s = shift.sight;
  const walkers = shift.patrol.walkers;
  if (s) {
    const w = walkers[s.walker];
    const sight = SIGHTS.find((x) => x.id === s.id)!;
    if (!w || w.down || shift.t >= s.until) return endSight(shift, w);
    const near = shift.patrol.officers.some(
      (o) => o.alive && !o.seated && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < SIGHT_REACH,
    );
    if (!near) return;
    for (const [who, text] of sight.lines) say(who, text, who === 'local' ? sight.name : undefined);
    shift.sightsDone = (shift.sightsDone ?? 0) + 1;
    return endSight(shift, w, 4);
  }
  if (shift.t < shift.nextSightAt || pendingCall(shift) || shift.speeder || shift.t >= shift.length - 90)
    return;
  const fresh = SIGHTS.filter((x) => !seen.includes(x.id));
  const o = shift.patrol.officers[0]!;
  const near = walkers
    .map((w, i) => ({ w, i, d: Math.hypot(w.pos.x - o.pos.x, w.pos.z - o.pos.z) }))
    .filter((x) => !x.w.down && x.d >= SIGHT_NEAR && x.d <= SIGHT_FAR);
  if (!fresh.length) {
    shift.nextSightAt = Infinity;
    return;
  }
  if (!near.length) {
    shift.nextSightAt = shift.t + 10;
    return;
  }
  const sight = fresh[hashed(shift.seed, 600 + seen.length, fresh.length)]!;
  const pick = near[hashed(shift.seed, 700 + seen.length, near.length)]!;
  seen.push(sight.id);
  pick.w.waitT = SIGHT_FOR;
  pick.w.pose = sight.pose;
  shift.sight = { id: sight.id, walker: pick.i, until: shift.t + SIGHT_FOR };
  say('notice', sight.notice);
}

function endSight(shift: Shift, w: Shift['patrol']['walkers'][number] | undefined, linger = 0): void {
  if (w && !w.down) w.waitT = linger || 0.01;
  shift.sight = null;
  shift.nextSightAt = shift.t + gap(shift, (shift.sightsSeen ?? []).length);
}
