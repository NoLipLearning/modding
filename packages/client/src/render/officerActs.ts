import { POSES } from '@ci/sim';
import type { SimEvent } from '@ci/shared';

/** What a partner's body does for the hands a line asks for: an arm out at someone, or an open hand. */
const POINTS =
  'point pointHip pointDown pointAway thumbBack outThere thumb stop stopBoth handsUp turnRound wag watching beckon crook shoo dropIt hello'.split(
    ' ',
  );
const PALMS =
  'palm shrug fling chop chops give paper handOut easyNow count self okay thumbsUp crossWrists ticket keyTwist wheel'.split(
    ' ',
  );

/**
 * Plan 13 step 13: what a co-op partner (and your own officer in the incident video) is seen doing
 * with their arms, read from the same events the bodycam hands play from: the pitcher's wind-up and
 * hook, the two-handed shove, a hop, and a reach for anything hands-on (cuffs, a search, first aid,
 * a licence, a trunk, a spike strip, a climb, getting a partner up).
 */
export type OfficerAct = {
  kind: 'windup' | 'hook' | 'shove' | 'reach' | 'jump' | 'point' | 'palm' | 'show';
  hand: 'L' | 'R';
  t: number;
  /** What is in that hand meanwhile (carryKit.ts). */
  holds?: string;
};

const HANDS_ON = new Set<SimEvent['type']>([
  'search',
  'pulled',
  'critterOff',
  'heave',
  'wiped',
  'cuffed',
  'aid',
  'bandaged',
  'licenseRun',
  'trunkOpened',
  'stripLaid',
  'stripTaken',
  'mantle',
  'officerUp',
]);

/** The act an event starts for the officer it names (`oi`, the host when missing), or null. */
export function actOf(e: SimEvent): { oi: number; act: OfficerAct } | null {
  if (e.type === 'officerUp' && e.self) return null;
  const oi = e.type === 'officerUp' ? e.by : (e.oi ?? 0);
  if (e.type === 'punch') {
    if (e.by !== 'officer') return null;
    return { oi, act: { kind: e.phase === 'windup' ? 'windup' : 'hook', hand: e.hand, t: e.t } };
  }
  if (e.type === 'shove') return { oi, act: { kind: 'shove', hand: 'R', t: e.t } };
  if (e.type === 'jump') return { oi, act: { kind: 'jump', hand: 'R', t: e.t } };
  if (e.type === 'beat') {
    const kind = POINTS.includes(e.hands ?? e.do ?? '')
      ? 'point'
      : PALMS.includes(e.hands ?? e.do ?? '')
        ? 'palm'
        : null;
    // Something held up for him to see: long enough for him to see it.
    if (e.hands === 'plant' || e.hands === 'plantTip')
      return { oi, act: { kind: 'show', hand: 'R', t: e.t, holds: 'deskPlant' } };
    return kind && { oi, act: { kind, hand: 'L', t: e.t } };
  }
  if (HANDS_ON.has(e.type) || (e.type === 'k9' && e.result === 'pet'))
    return { oi, act: { kind: 'reach', hand: 'R', t: e.t } };
  return null;
}

const SHOVE = POSES.offAim.map((v, k) => (k === 8 || k === 11 ? -0.15 : k === 6 || k === 9 ? -1.6 : v));
const JUMP = POSES.offLow.map((v, k) => (k === 6 || k === 9 ? -1.9 : k === 7 ? 0.6 : k === 10 ? -0.6 : v));
const POINT = POSES.offLow.map((v, k) => (k === 6 ? -1.35 : k === 7 ? 0 : k === 8 ? -0.25 : v));
const PALM = POSES.offLow.map((v, k) => (k === 6 ? -0.75 : k === 7 ? 0.35 : k === 8 ? -1.0 : v));
/** The right arm out ahead, for what it holds. */
const SHOW = POSES.offLow.map((v, k) => (k === 9 ? -0.95 : k === 10 ? -0.25 : k === 11 ? -0.6 : v));

export const ACT_LONG: Record<OfficerAct['kind'], number> = {
  windup: 0.6,
  hook: 0.45,
  shove: 0.5,
  reach: 1.1,
  jump: 0.45,
  point: 0.95,
  palm: 1.1,
  show: 3.6,
};

function targetOf(a: OfficerAct): readonly number[] {
  if (a.kind === 'windup') return a.hand === 'R' ? POSES.hookWindR : POSES.hookWindL;
  if (a.kind === 'hook') return a.hand === 'R' ? POSES.hookR : POSES.hookL;
  if (a.kind === 'shove') return SHOVE;
  if (a.kind === 'jump') return JUMP;
  if (a.kind === 'point') return POINT;
  if (a.kind === 'palm') return PALM;
  if (a.kind === 'show') return SHOW;
  return POSES.reach;
}

/** The base pose with the act blended in: in fast, held, out over the last fifth. */
export function actPose(
  base: readonly number[],
  act: OfficerAct | undefined,
  now: number,
): readonly number[] {
  if (!act) return base;
  const k = now - act.t;
  const len = ACT_LONG[act.kind];
  if (k < 0 || k > len) return base;
  const w = Math.min(1, k / 0.08, (len - k) / (len * 0.2));
  const to = targetOf(act);
  return base.map((v, i) => v + ((to[i] ?? v) - v) * w);
}
