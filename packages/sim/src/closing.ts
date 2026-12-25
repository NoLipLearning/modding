import { dist2d, type Incident } from '@ci/shared';
import { requestEms } from './ems';
import { endMission, officerSay, radio, raiseFlag } from './mission';
import { sceneBusy } from './scene';
import { extraSuspects, mainSuspect, unresolved } from './suspects';
import type { Driver, World } from './types';

/**
 * Every call ends, whatever the player does (Eric, Dec 24). The scripts end their own calls; this is for the
 * officer who does something none of them were written for: walks off in the middle, never gets out, breaks a
 * Real Call's talk up and stands there, or shoots the man on the first line. Dispatch asks, and then the call
 * is closed. The flag `walkedOff` goes up when somebody was left standing there, for the call's own ending.
 */
export type Closing = {
  /** Since when nobody is with the people of the call (-1: somebody is), and the furthest they have got. */
  since: number;
  far: number;
  /** An officer has been up to them. */
  met: boolean;
  /** How many times dispatch has asked. */
  asked: number;
  /** Since when a Real Call has had nothing left in its script (-1: it has). */
  over: number;
  /** Since when its main person is hurt or dead with nobody's lines written for it (-1: no), and what was said. */
  hurt: number;
  told: number;
};

/** Everybody further than this is left behind: a Real Call is one conversation, the others roam a little. */
const GONE_M = { real: 14, other: 25 };
const MET_M = 8;
/** Seconds on his own before dispatch asks, asks again, and closes it. */
const ASKS = { real: [25, 50, 70], other: [45, 75, 100] };
const QUESTIONS = ['Twelve, are you okay?', 'Unit 12, do you copy?'];
const BACK = "Twelve, you're back in service.";
/** Seconds without the officer before Code 4 is offered, and after a Real Call's script has run out. */
const LEAVE_S = 3;
const OVER_S = 6;
/** With nobody doing anything at all, a Real Call is closed after this long. */
const IDLE_S = 180;
const HURT_ASK = 2.5;
const HURT_ANSWER = 5;
/** Long enough for the ambulance to come and go. */
const HURT_CLOSE = 110;

const calm = (d: Driver): boolean =>
  !unresolved(d) ||
  (!d.gunOut &&
    !d.knifeOut &&
    d.hide?.phase !== 'down' &&
    !['armed', 'flee', 'reaching', 'struggling', 'rising', 'exiting', 'tased'].includes(d.state));
const allCalm = (w: World): boolean => calm(mainSuspect(w)) && extraSuspects(w).every(calm);

/** The call has lines of its own for when he is hurt. */
const writtenFor = (i: Incident): boolean =>
  !!i.scenes?.some((s) => [s.if ?? []].flat().some((x) => x === 'down' || x === 'shot'));

/**
 * How far the nearest player is from the nearest person of the call. A Real Call is with one person (and
 * whoever a scene is with): the people in the background don't count as company.
 */
function apart(w: World): number {
  const real = !!w.incident.real;
  const people = [
    mainSuspect(w),
    ...extraSuspects(w),
    ...w.civilians.filter(
      (c) =>
        c.state !== 'gone' && c.hp > 0 && (!real || w.incident.scenes?.[w.scene?.on ?? -1]?.with === c.id),
    ),
  ];
  let near = 999;
  for (const o of w.officers)
    if (!o.ai && !o.away) for (const p of people) near = Math.min(near, dist2d(o.pos, p.pos));
  return near;
}

const off = (w: World): boolean =>
  !!w.opts.patrol ||
  !!w.opts.horde ||
  !!w.mission.tut ||
  !!w.incident.tutorial ||
  !!w.incident.fpv ||
  !!w.incident.swarm;

export function updateClosing(w: World): void {
  const m = w.mission;
  if (off(w) || m.ended || !w.officer.alive || w.officer.down) return;
  const real = !!w.incident.real;
  const c = (m.closing ??= { since: -1, far: 0, met: false, asked: 0, over: -1, hurt: -1, told: 0 });
  const d = mainSuspect(w);
  const busy = sceneBusy(w);
  // The raccoons finish what they started.
  const flood = !!w.critters?.flood && !w.critters.cleared && !w.critters.left;

  // Somebody is on the ground and the script had not thought of it: the radio asks, the officer calls it in.
  if (real && !busy && (d.hp <= 0 || d.state === 'down') && !writtenFor(w.incident)) {
    if (c.hurt < 0) c.hurt = w.t;
    if (!c.told && w.t - c.hurt >= HURT_ASK) {
      c.told = 1;
      if (!w.proc.emsCalled && !w.ems) radio(w, 'Twelve, is everybody okay? Twelve?');
    }
    if (c.told === 1 && w.t - c.hurt >= HURT_ANSWER) {
      c.told = 2;
      if (!w.proc.emsCalled && !w.ems) {
        officerSay(w, 'Twelve, I need medical here now.', true);
        w.proc.emsCalled = true;
        requestEms(w);
      }
    }
    if (!flood && w.t - c.hurt >= HURT_CLOSE) return close(w);
  }
  if (flood) return;

  const quiet = w.t - (m.nudge?.since ?? 0);
  c.over = real && !busy && !!w.scene?.done.length && allCalm(w) ? (c.over < 0 ? w.t : c.over) : -1;
  if (real && !busy && quiet >= IDLE_S && allCalm(w)) return close(w);

  const gap = apart(w);
  if (gap < MET_M || busy) c.met = true;
  const limit = real ? GONE_M.real : GONE_M.other;
  const left = !busy && allCalm(w) && (c.met ? gap > limit : real && quiet > ASKS.real[2]!);
  if (!left) {
    c.since = -1;
    return;
  }
  // On the way back to them: the clock starts again.
  if (c.since < 0 || gap < c.far - 3) [c.since, c.far] = [w.t, gap];
  c.far = Math.max(c.far, gap);
  const asks = real ? ASKS.real : ASKS.other;
  const t = w.t - c.since;
  if (c.asked < QUESTIONS.length && t >= asks[c.asked]!) radio(w, QUESTIONS[c.asked++]!);
  if (t >= asks[2]!) close(w);
}

/** Closed over the radio. */
function close(w: World): void {
  radio(w, BACK);
  leaveIt(w);
  endMission(w, 4.5, 'cleared');
}

/** Raises the flag for a call left as it was: nobody hurt, nobody cuffed, nothing settled. */
export function leaveIt(w: World): void {
  if (unresolved(mainSuspect(w)) && !w.scene?.rough) raiseFlag(w, 'walkedOff');
}

/** The people of the call have been left, or its script has run out: Code 4 can close it as it stands. */
export function mayLeave(w: World): boolean {
  const c = w.mission.closing;
  if (!c || !allCalm(w) || sceneBusy(w)) return false;
  if (c.met && c.since >= 0 && w.t - c.since >= LEAVE_S) return true;
  const now = w.incident.objectives?.some(
    (o, i) => o.now && w.mission.objectives[i] === 'active' && w.mission.flags.includes(o.now),
  );
  return c.over >= 0 && w.t - c.over >= OVER_S && !now;
}

/** Somebody has just been hurt in a Real Call, and nobody has said so yet. */
export const hurtUnsaid = (w: World): boolean => {
  const c = w.mission.closing;
  if (!w.incident.real || !c || off(w) || writtenFor(w.incident)) return false;
  const d = mainSuspect(w);
  return (d.hp <= 0 || d.state === 'down') && c.told < 2 && (c.hurt < 0 || w.t - c.hurt < HURT_ANSWER + 1);
};
