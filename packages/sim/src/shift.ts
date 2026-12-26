import { deedOf, HEARD_MAX, type Deed, type HeardOf } from './dialogue/heardOf';
import { endPatrolEms } from './ems';
import { moveFleet } from './fleet';
import { moveMess } from './mess';
import { PASSING, STOP_CAR } from './points';
import responses from '../../../content/dialogue/afterCall.json' with { type: 'json' };
import {
  runsAt,
  shiftTime,
  wrapAngle,
  type Equipment,
  type TimeOfDay,
  type Incident,
  type Level,
  type RagdollStyle,
  type Vec3,
} from '@ci/shared';
import { createRng, type Rng } from './rng';
import { addOfficer, createWorld, isFinished, matchingSites, stepAll } from './world';
import { carBlocked, newCar } from './vehicle';
import { BACKUP_CAR } from './backup';
import { pickViolator, pulledOver, spawnAmbient } from './traffic';
import { moveSite, withStoppedCar, type Site } from '@ci/shared';
import { toRecording, type Recording } from './recorder';
import { computeReview, type Grade } from './review';
import { DEFAULT_EQUIPMENT } from './equipment';
import {
  FOG_CORRECTION,
  fogTold,
  hasMod,
  modEquipment,
  partnerQuip,
  type ModId,
  type Told,
} from './modifiers';
import { BANTER_EVERY, banterLine } from './banter';
import { lineSeconds } from './dialogue/floor';
import { rideAlongTick } from './rideAlong';
import { dozerTick, firstShiftOptions } from './firstShift';
import { EN_ROUTE_UPDATES, enRouteLine } from './drives';
import { FILL_AFTER, fillLine, toneOf, toneOptions } from './laughs';
import { callKind, districtOf, paceOptions } from './pacing';
import { updateSights, type SightNow } from './sights';
import { hireWorkers, needsWorks, rollRoadwork } from './roadwork';
import { spawnResidents } from './residents';
import { streetSlot, streetTalk, type StreetState } from './streetTalk';
import {
  FREE_ROAM_LENGTH,
  gasCall,
  ROAM_CARS,
  ROAM_FIRST,
  ROAM_GAP,
  ROAM_PEOPLE,
  ROAM_VIDEOS,
  signedOff,
  ANSWERED_S,
  updateGasFire,
} from './freeRoam';
import { AFTERMATH_KIND, aftermathCall } from './aftermath';
import {
  bigNext,
  headingHome,
  HOME_LINE,
  inFinale,
  isHome,
  isShaped,
  REST,
  shapeOptions,
} from './shiftShape';
import { PERSONALITIES } from './driver/personality';
import { backOnDuty, upSoon } from './officerDown';
import { chaseEnding, chaseFacts, type ChaseEnding, type ChaseFacts } from './chase';
import { PURSUIT_S, runnerFor, spikePoints, startPursuit } from './pursuit';
import { DT, type DriverMode, type Officer, type PlayerInput, type TwistMode, type World } from './types';

/**
 * Patrol Shift: one map, the officers on it, a clock, and the calls dispatch sends. Between calls
 * the officers patrol a quiet world; an accepted call runs as an ordinary call world at its site
 * (so the AI, review and video work exactly as in a story mission), then they are back on patrol.
 * Deterministic from the seed and the inputs, like a call, so co-op can run it in lockstep.
 */

/** Why an on-view stop was made (the traffic stop's `reason` var). */
export const ON_VIEW_REASON = 'doing 58 in a 35';

export type ShiftCallState = 'offered' | 'enRoute' | 'onScene' | 'done' | 'handedOff';

export type ShiftCall = {
  /** 1, 2, 3… in the order dispatch offered them. */
  n: number;
  incidentId: string;
  siteId: string;
  /** An on-view stop's scene, made where the car pulled over (the map doesn't list it). */
  site?: Site;
  /** "Domestic disturbance" (the incident title without its story place). */
  kind: string;
  /** The K9 turned up on this one (he comes to one call a shift at most). */
  k9?: true;
  /** An officer radioed for him on this one (once a shift, whatever dispatch said). */
  k9Asked?: true;
  /** "Alder Court" (from the site id). */
  place: string;
  /** Where dispatch sends you: the site's street address or landmark (else its place name). */
  address: string;
  /** Dispatch has repeated an unanswered offer once. */
  repeated?: boolean;
  seed: number;
  /** Story vars pinned for this call (an on-view stop is for speeding). */
  storyVars?: Record<string, string>;
  state: ShiftCallState;
  offeredAt: number;
  acceptedAt?: number;
  /** En-route updates dispatch has passed on during the drive. */
  updates?: number;
  exchange?: { key: keyof typeof responses; at: number; replied?: boolean };
  /** The call's details, for dispatch to give on the drive (then `briefed`: the scene skips them). */
  brief?: string;
  briefed?: boolean;
  startedAt?: number;
  endedAt?: number;
  /** When everyone was first (or last told they were) far from the open call, and whether dispatch has said so. */
  awaySince?: number;
  awayTold?: boolean;
  /** Where to go: the site's start point. */
  at: Vec3;
  /** The shift's big one, its finale (see shiftShape.ts). */
  big?: true;
  /** Fog of Paperwork: what dispatch said, when it was not quite the truth (`kind` and `address` are real). */
  told?: Told;
  /**
   * How it went. `ia`: Internal Affairs' verdict and the department's cover story, shown the moment
   * the call ends on patrol (Dec 20, Eric: the payoff used to wait for the shift report).
   */
  result?: {
    grade: Grade;
    score: number;
    outcome: string;
    ia?: { consequence: string; memo: string; cover?: string };
  };
  /** The call's recording, for its incident video. */
  recording?: Recording;
  /**
   * What happened on the call, kept apart from `recording` because a co-op snapshot drops
   * recordings: a player who joins later must still hear the same after-call radio.
   */
  happened?: Happened[];
  /** What people will have heard about it, and whether somebody has brought it up (dialogue/heardOf.ts). */
  deed?: Deed;
  broughtUp?: true;
  /** The first-shift call is set up to be easy and funny: a pinned driver, always compliant. */
  pinned?: { personality: string; record: string };
  /** A pursuit to stop with a spike strip: it plays out on the patrol map (see `pursuit.ts`). */
  pursuit?: boolean;
  /** A car on the patrol map this call is staged around: it leaves the map when the call starts. */
  carId?: string;
};

/** What dispatch and the officers say on the radio during the shift (not during a call). */
export type ShiftLine = {
  t: number;
  who: 'dispatch' | 'officer' | 'notice' | 'partner' | 'sergeant' | 'local';
  text: string;
  /** For a passer-by's line (`local`): what the captions call them. */
  name?: string;
  /** Where a passer-by stood as they said it, and the slot whose voice and mouth it is (streetTalk.ts). */
  at?: Vec3;
  slot?: string;
};

export type ShiftOpts = {
  seed: number;
  /** The calls dispatch can send; each runs at any site of the map that fits its kind. */
  incidents: Incident[];
  /** Shift length in seconds (default 30 minutes, 15 on a first shift). */
  length?: number;
  /**
   * A new player's first Patrol Shift (solo, never a Daily): the first call comes within seconds,
   * is always an easy and funny traffic stop, and the shift is 15 minutes long.
   */
  firstShift?: boolean;
  /** One of a new player's first three shifts: shorter gaps between calls (plan W6). */
  early?: boolean;
  /** Officer names, host first (default one officer, "Unit 12"). */
  names?: string[];
  driverMode?: DriverMode;
  twists?: TwistMode;
  equipment?: Equipment;
  ragdoll?: RagdollStyle;
  /** Modifiers in force for the whole shift (see `modifiers.ts`). */
  mods?: ModId[];
  /** The UTC date ("YYYY-MM-DD") when this is a Daily Shift; only a label for the sim. */
  daily?: string;
  /** The time of day, when the player picked one; otherwise it is rolled from the seed. */
  time?: TimeOfDay;
  /**
   * The ride-along: this incident's tutorial steps run the shift (see rideAlong.ts). Dispatch sends
   * only its one call, nothing else happens on the radio, and the shift ends when that call does.
   */
  tutorial?: Incident;
  /** The spike-strip pursuit: `always` asks for it as the first call, `never` leaves it out (default: now and then). */
  spike?: 'always' | 'never';
  /**
   * The Spike Strip mission: the pursuit comes out within seconds, nothing else is sent, and the
   * shift ends once the chase (and the driver after it) is dealt with, with a named ending.
   */
  pursuitRun?: boolean;
  /** No clock and nothing you have to do (see freeRoam.ts). Always in the evening for now. */
  freeRoam?: boolean;
};

export type Shift = {
  t: number;
  tick: number;
  seed: number;
  rng: Rng;
  level: Level;
  opts: ShiftOpts;
  /** Day, dusk or night, fixed for the whole shift (both co-op players share it). */
  time: TimeOfDay;
  length: number;
  /** The quiet world between calls. */
  patrol: World;
  /** The call under way, when the officers are on scene. */
  call: World | null;
  calls: ShiftCall[];
  nextCallAt: number;
  /** When the next car speeds past (an on-view stop you can choose to make). */
  nextOnViewAt: number;
  /** The speeder out there now, and when it gets away. */
  speeder: { id: string; until: number } | null;
  /** On-view moments (plan P8, see sights.ts): the one showing now, when the next comes, and those seen. */
  sight?: SightNow | null;
  nextSightAt?: number;
  sightsSeen?: string[];
  sightsDone?: number;
  /** What people on the street have said (see streetTalk.ts). */
  street?: StreetState;
  radio: ShiftLine[];
  ended: boolean;
  endReason: string;
  /** Spike Strip mission: what the chase left, the ending it earned, and when to wrap up. */
  chase?: ChaseFacts;
  chaseEnding?: ChaseEnding;
  wrapAt?: number;
  /** The last call is done and they are on their way back to the station, since `at` (see shiftShape.ts). */
  home?: { at: number };
  /** Free roam: when they were asked whether they mean to sign off, and the call that goes wrong. */
  bye?: { at: number; by: number };
  gasFire?: { at: number; told?: number; lit?: true };
  /** Ride-along: seconds the skip key has been held. */
  skipHeld?: number;
  /** First shift: the moments Sgt. Dozer has already spoken to. */
  dozer?: string[];
  /** Filler radio lines played so far (plan W6). */
  fills?: number;
  /** Banter whose moment came while the radio was busy: it waits for the next quiet stretch in its window. */
  banterDue?: { text: string; until: number };
};

/** Seconds dispatch waits for an answer before giving the call to another unit. */
export const OFFER_FOR = 30;
/** Seconds an accepted call can stay unreached before dispatch gives it to another unit. */
export const EN_ROUTE_FOR = 240;
/** How close (metres) an officer must get to the call's site for it to start. */
export const ARRIVE_RADIUS = 15;
/** When the first call comes, and the gap after each call ends or is handed off (seconds). */
const FIRST_CALL: [number, number] = [12, 20];
/** The gap after a call in a new player's first three shifts (plan W6). */
const EARLY_GAP: [number, number] = [15, 30];
/**
 * The bottom of the call table (plan W11): one or two endings in the bot's runs, so a new player
 * would likely see them end the same flat way. Not offered in a player's first three shifts.
 */
export const LATER_CALLS: ReadonlySet<string> = new Set([
  'room-four',
  'checkout-time',
  'motel-noise',
  'report-an-officer',
]);
const nextGap = (shift: Shift) => {
  if (shift.opts.freeRoam) return shift.rng.range(ROAM_GAP[0], ROAM_GAP[1]);
  if (bigNext(shift, 30) && shift.calls.at(-1)?.state !== 'handedOff')
    return shift.rng.range(REST[0], REST[1]);
  const g = shift.opts.early || shift.opts.firstShift ? EARLY_GAP : patrolGap(shift.calls);
  return shift.rng.range(g[0], g[1]);
};
/** The same on a first shift: a new player should not stand around. */
const FIRST_SHIFT_CALL: [number, number] = [8, 12];
/** A shift is 15 minutes (Eric, Dec 25), or 30 if you pick the long one. */
export const FIRST_SHIFT_LENGTH = 15 * 60;
export const SHIFT_LENGTH = 15 * 60;
export const LONG_SHIFT_LENGTH = 30 * 60;
/** The ride-along has no clock to beat; this is only a backstop. */
export const RIDE_ALONG_LENGTH = 60 * 60;
/** The first call's driver: one of the funny ones, never a violent record. */
const FIRST_SHIFT_PERSONALITIES = ['chief', 'stoner', 'streamer', 'traveler'];
const FIRST_SHIFT_RECORDS = ['clean', 'expired', 'suspended'];
/** The traffic stop incident a first shift opens with. */
const FIRST_SHIFT_INCIDENT = 'traffic-stop';
/** Sgt. Dozer's welcome on a first shift. */
export const FIRST_SHIFT_LINE = "Car's right there. F to get in. Take your time, I'm not in a rush.";
// A breather after a long scene. A handoff or a run of quick calls brings dispatch back sooner.
export function patrolGap(
  calls: readonly Pick<ShiftCall, 'state' | 'startedAt' | 'endedAt' | 'kind'>[],
): [number, number] {
  const last = calls.at(-1);
  if (!last || last.state === 'handedOff') return [15, 20];
  const duration = (last.endedAt ?? 0) - (last.startedAt ?? 0);
  if (duration > 120 || last.kind === 'Pursuit') return [24, 30];
  return duration < 45 ? [15, 20] : [18, 26];
}
/** No new calls this close to the end of the shift. */
const LAST_CALL_BEFORE_END = 90;
/** Gap between speeders, and how long one stays catchable (seconds). */
const ON_VIEW_GAP: [number, number] = [60, 150];
const SPEEDER_FOR = 45;
/** Ambient cars and pedestrians on the map. */
/** Cars and passers-by out on the town: busiest by day, fewest at night (one cap on people, the costly part). */
const TRAFFIC_CARS: Record<TimeOfDay, number> = { day: 10, dusk: 9, night: 8 };
const PEDESTRIANS: Record<TimeOfDay, number> = { day: 12, dusk: 11, night: 10 };

const placeName = (siteId: string) =>
  siteId
    .split(/[-:]/)
    .map((w) => (w === 'st' ? 'St' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

/** The loadout the shift's worlds start with: the options' own, with the modifiers' changes. */
function equipmentOf(opts: ShiftOpts) {
  return opts.mods?.length ? modEquipment(opts.equipment ?? DEFAULT_EQUIPMENT, opts.mods) : opts.equipment;
}

export function createShift(level: Level, opts: ShiftOpts): Shift {
  if (!opts.incidents.length) throw new Error('a shift needs at least one kind of call');
  const rng = createRng((opts.seed ^ 0x2c1b3c6d) >>> 0);
  const time =
    opts.time ??
    (opts.freeRoam ? 'dusk' : undefined) ??
    shiftTime(opts.seed, { ...(opts.mods ? { mods: opts.mods } : {}), firstShift: !!opts.firstShift });
  const tut = opts.tutorial;
  const patrol = createWorld(level, tut ?? opts.incidents[0]!, {
    seed: opts.seed,
    time,
    driverMode: 'comply',
    patrol: true,
    ...(tut ? { rideAlong: true } : {}),
    ...(opts.freeRoam ? { freeRoam: true } : {}),
    ...(opts.mods?.length ? { mods: opts.mods } : {}),
    ...(equipmentOf(opts) ? { equipment: equipmentOf(opts)! } : {}),
    ...(opts.ragdoll ? { ragdoll: opts.ragdoll } : {}),
  });
  const names = opts.names?.length ? opts.names : ['Unit 12'];
  patrol.officer.name = names[0]!;
  for (const name of names.slice(1)) addOfficer(patrol, name);
  // One patrol car for the unit, parked where the map says (else beside the start point).
  const p0 = level.points.playerStart;
  const carAt = level.points.patrolCarStart ?? { ...p0, x: p0.x - 1.6 };
  patrol.cars.push(newCar('unit', carAt, 0));
  secondCar(patrol);
  // Everyone starts the shift looking at the car they are about to get into.
  for (const o of patrol.officers) o.yaw = wrapAngle(Math.atan2(-(carAt.x - o.pos.x), -(carAt.z - o.pos.z)));
  const works = tut || opts.firstShift || opts.pursuitRun ? undefined : rollRoadwork(level, opts.seed);
  if (works) patrol.roadwork = works;
  const more = opts.freeRoam ? { cars: ROAM_CARS, people: ROAM_PEOPLE } : { cars: 0, people: 0 };
  spawnAmbient(patrol, TRAFFIC_CARS[time] + more.cars, PEDESTRIANS[time] + more.people);
  spawnResidents(patrol);
  hireWorkers(patrol);
  const first = !!opts.firstShift;
  const shift: Shift = {
    t: 0,
    tick: 0,
    seed: opts.seed,
    rng,
    level,
    opts,
    time,
    length:
      opts.length ??
      (opts.pursuitRun
        ? PURSUIT_RUN_LENGTH
        : tut
          ? RIDE_ALONG_LENGTH
          : first
            ? FIRST_SHIFT_LENGTH
            : opts.freeRoam
              ? FREE_ROAM_LENGTH
              : SHIFT_LENGTH),
    patrol,
    call: null,
    calls: [],
    nextCallAt: tut
      ? Infinity
      : opts.pursuitRun
        ? PURSUIT_RUN_CALL
        : rng.range(...(first ? FIRST_SHIFT_CALL : opts.freeRoam ? ROAM_FIRST : FIRST_CALL)),
    nextOnViewAt: tut || opts.pursuitRun ? Infinity : rng.range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]),
    speeder: null,
    radio: [],
    ended: false,
    endReason: '',
  };
  if (first && !tut) say(shift, 'sergeant', FIRST_SHIFT_LINE);
  return shift;
}

/** The world the officers are in right now: the call on scene, else the patrol world. */
export function shiftWorld(shift: Shift): World {
  return shift.call ?? shift.patrol;
}

/** The call dispatch is offering or the officers are driving to, if any. */
export function pendingCall(shift: Shift): ShiftCall | null {
  const c = shift.calls.at(-1);
  return c && (c.state === 'offered' || c.state === 'enRoute') ? c : null;
}

/** One tick of the shift, with one input per officer. */
export function stepShift(shift: Shift, inputs: readonly PlayerInput[]): void {
  if (shift.ended) return;
  shift.t += DT;
  shift.tick += 1;
  const tutorial = !!shift.opts.tutorial;
  if (tutorial) inputs = rideAlongTick(shift, inputs);
  dozerTick(shift, (text) => say(shift, 'sergeant', text));
  if (shift.call) {
    stepAll(shift.call, inputs);
    if (isFinished(shift.call)) closeCall(shift);
    else leftTheScene(shift);
    return;
  }
  stepAll(shift.patrol, inputs);
  const alive = shift.patrol.officers.filter((o) => o.alive);
  // Knocked over by a car is a few seconds on the ground, not the end of the shift.
  if (!alive.length && !shift.patrol.officers.some((o) => !o.away && upSoon(o)))
    return endShift(shift, 'Officer down.');
  // A call that is ringing or being answered is the job: a car that pulls over for the lights is not
  // a second one (playtest Dec 13: a stop took over a call that was never accepted).
  const busy = !!pendingCall(shift);
  shift.patrol.noPullover = busy;
  const stopped = pulledOver(shift.patrol);
  const run = !!shift.opts.pursuitRun;
  if (stopped && busy) {
    // It had already pulled over as the call came in: let it carry on.
    stopped.ai!.mode = 'drive';
    stopped.ai!.behindT = 0;
  } else if (stopped && !chaseOn(shift) && !run) return startOnView(shift, stopped.id);
  if (!run) updateSpeeder(shift);
  if (run && shift.wrapAt !== undefined && shift.t >= shift.wrapAt) return endShift(shift, 'Chase over.');
  updateSights(shift, (who, text, name) => say(shift, who, text, name));
  if (!tutorial && !shift.opts.firstShift && !run) {
    radioFollowup(shift);
    const ringing = pendingCall(shift)?.state === 'offered';
    const st = (shift.street ??= { last: -99, said: [], met: [], heard: {} });
    // Nobody minds hearing one again an hour later; a street with nothing left to say is worse.
    if (shift.opts.freeRoam && st.said.length > 60) {
      st.said = [];
      st.met = [];
    }
    const l = streetTalk(shift.patrol, st, DT, shift.seed, radioQuiet(shift), ringing || !!shift.sight);
    if (l)
      shift.radio.push({
        t: shift.t,
        who: 'local',
        text: l.text,
        at: { ...shift.patrol.walkers[l.wi]!.pos },
        slot: streetSlot(l.wi, shift.patrol.walkers[l.wi]!.post?.id ?? shift.patrol.walkers[l.wi]!.job),
      });
  }
  const quip = tutorial ? null : partnerQuip(shift.opts.mods, shift.seed, shift.t, DT, 55);
  if (quip) say(shift, 'partner', quip);
  const c = pendingCall(shift);
  if (shift.opts.freeRoam) {
    updateGasFire(shift, radioQuiet(shift), (who, text) => say(shift, who, text));
    // The press of a partner who answered the same call a moment later is not a goodbye.
    const answered = shift.t - (shift.calls.at(-1)?.acceptedAt ?? -99) < ANSWERED_S;
    const by = c?.state === 'offered' || answered ? -1 : inputs.findIndex((i) => i?.answer);
    if (signedOff(shift, by)) return endShift(shift, 'End of shift.');
  }
  // In the last stretch no call comes out, so an overdue nextCallAt must not hold the radio silent.
  const noMoreCalls = !!shift.home || shift.t >= shift.length - LAST_CALL_BEFORE_END;
  // Idle chatter: only in a quiet stretch, never close to a call coming out or on top of a line.
  const due = banterLine(shift.seed, shift.t, DT, shift.time, shift.patrol.officers.length);
  // Calls come quickly, so a line whose moment lands on a busy radio waits (until its window ends).
  if (due) shift.banterDue = { text: due, until: (Math.floor(shift.t / BANTER_EVERY) + 1) * BANTER_EVERY };
  if (shift.banterDue && shift.t >= shift.banterDue.until) delete shift.banterDue;
  const chat = shift.banterDue?.text;
  if (chat && !tutorial && !c && (noMoreCalls || shift.nextCallAt - shift.t > 8) && radioQuiet(shift) > 6) {
    delete shift.banterDue;
    say(shift, 'dispatch', chat);
  }
  // A long quiet stretch on patrol: other units' calls fill the radio (plan W6).
  else if (
    !tutorial &&
    c?.state !== 'offered' &&
    (c?.state === 'enRoute' || noMoreCalls || shift.nextCallAt - shift.t > 6) &&
    radioQuiet(shift) > FILL_AFTER
  )
    say(shift, 'dispatch', fillLine(shift.seed, (shift.fills = (shift.fills ?? 0) + 1) - 1));
  if (c?.state === 'offered') {
    if (inputs.some((i) => i?.answer)) {
      c.state = 'enRoute';
      c.acceptedAt = shift.t;
      if (c.pursuit) {
        startPursuit(shift.patrol, { point: c.siteId, seed: c.seed, countdown: spikeCountdown(shift, c) });
        say(shift, 'officer', `${shift.patrol.officers[0]!.name}, copy. Spikes at ${c.address}.`);
      } else
        say(
          shift,
          'officer',
          `${shift.patrol.officers[0]!.name}, copy. En route to ${(c.told ?? c).address}.`,
        );
    } else if (tutorial) {
      // Dozer waits. He's great at waiting.
    } else if (shift.t >= c.offeredAt + OFFER_FOR) {
      c.state = 'handedOff';
      say(
        shift,
        'dispatch',
        c.pursuit
          ? SPIKE_UNANSWERED
          : `Unit 14, take the ${c.kind.toLowerCase().replace(/^the /, '')} at ${c.address}.`,
      );
      shift.nextCallAt = shift.t + nextGap(shift);
      if (run) {
        shift.chase = { ...chaseFacts(shift.patrol), outcome: 'unanswered' };
        shift.wrapAt = shift.t + 6;
      }
    } else if (!shift.opts.freeRoam && !c.repeated && shift.t >= c.offeredAt + OFFER_FOR / 2) {
      c.repeated = true;
      say(shift, 'dispatch', `${shift.patrol.officers[0]!.name}, do you copy?`);
    }
  } else if (c?.state === 'enRoute' && c.pursuit) {
    // The chase plays out on the patrol map; the call is over when the chase is.
    const p = shift.patrol.pursuit;
    if (p?.phase === 'missed' && !c.repeated) {
      c.repeated = true;
      c.address = 'wherever he ends up';
    }
    if (!p || p.phase === 'over') {
      delete c.exchange;
      c.state = 'done';
      c.endedAt = shift.t;
      if (p?.endedAt) c.at = { ...p.endedAt };
      if (run) shift.chase = chaseFacts(shift.patrol, p?.startedAt ?? 0);
      say(shift, 'dispatch', p?.outcome === 'spiked' ? SPIKE_DONE : SPIKE_MISSED);
      // The driver is still there: the aftermath is the next call (plan K5).
      const after = aftermathCall(shift);
      if (after) {
        shift.calls.push(after.call);
        say(shift, 'dispatch', after.radio);
      } else if (run) shift.wrapAt = shift.t + 8;
      else shift.nextCallAt = shift.t + nextGap(shift);
    }
  } else if (c?.state === 'enRoute') {
    if (alive.some((o) => Math.hypot(o.pos.x - c.at.x, o.pos.z - c.at.z) <= ARRIVE_RADIUS))
      startCall(shift, c);
    else if (tutorial) {
      // No hurry on the ride-along, and no chatter over the Sergeant.
    } else if (c.brief && !c.briefed && shift.t >= (c.acceptedAt ?? 0) + BRIEF_AFTER) {
      // The details come on the drive, so the scene starts with the people in it and not the radio.
      c.briefed = true;
      say(shift, 'dispatch', c.brief);
    } else if (enRouteDue(shift, c)) {
      // A long drive: the caller has more to say (plan W12, livelier drives).
      const k = (c.updates = (c.updates ?? 0) + 1) - 1;
      say(shift, 'dispatch', enRouteLine(shift.seed, c.n, k, c.address));
    } else if (shift.t >= shift.length && !inFinale(shift)) {
      // Time's up and they never got there: dispatch cancels and the shift ends.
      c.state = 'handedOff';
      say(
        shift,
        'dispatch',
        `${shift.patrol.officers[0]!.name}, disregard, Unit 14 will handle. End of shift.`,
      );
      return endShift(shift, 'End of shift.');
    } else if (shift.t >= (c.acceptedAt ?? c.offeredAt) + EN_ROUTE_FOR) {
      c.state = 'handedOff';
      say(
        shift,
        'dispatch',
        `${shift.patrol.officers[0]!.name}, we'll reassign. Unit 14, take the ${c.kind.toLowerCase().replace(/^the /, '')} at ${c.place}.`,
      );
      shift.nextCallAt = shift.t + nextGap(shift);
    }
  } else if (headingHome(shift, shift.length - LAST_CALL_BEFORE_END)) {
    if (!shift.home) {
      shift.home = { at: shift.t };
      say(shift, 'dispatch', HOME_LINE);
    } else if (
      isHome(
        shift,
        inputs.some((i) => i?.answer),
      )
    )
      return endShift(shift, 'End of shift.');
  } else if (shift.t >= shift.length && !tutorial) {
    return endShift(shift, 'End of shift.');
  } else if (shift.t >= shift.nextCallAt && shift.t < shift.length - LAST_CALL_BEFORE_END) {
    offerCall(shift);
  }
}

/** True when an en-route update is due: its time has come and the radio has been quiet a moment. */
function enRouteDue(shift: Shift, c: ShiftCall): boolean {
  const at = EN_ROUTE_UPDATES[c.updates ?? 0];
  if (at === undefined || c.pursuit || c.acceptedAt === undefined) return false;
  return shift.t >= c.acceptedAt + at && radioQuiet(shift) > 3;
}

/** How far from the scene (and the suspect) counts as having left it, and how long before dispatch asks. */
const LEFT_SCENE_M = 70;
const LEFT_SCENE_S = 30;
const LEFT_SCENE_AGAIN_S = 60;

/**
 * Everyone wandered or drove off with the call still open: dispatch says so, and says how to close
 * it, so a new player is never left in limbo. Chasing the suspect is not leaving.
 */
function leftTheScene(shift: Shift): void {
  const w = shift.call!;
  const c = shift.calls.find((x) => x.state === 'onScene');
  if (!c || c.pursuit || w.mission.tut || w.mission.ended) return;
  const far = (o: Officer, p: { x: number; z: number }) =>
    Math.hypot(o.pos.x - p.x, o.pos.z - p.z) > LEFT_SCENE_M;
  const crew = w.officers.filter((o) => !o.ai && o.alive);
  if (!crew.length || !crew.every((o) => far(o, c.at) && far(o, w.driver.pos))) {
    delete c.awaySince;
    return;
  }
  c.awaySince ??= shift.t;
  if (shift.t - c.awaySince < (c.awayTold ? LEFT_SCENE_AGAIN_S : LEFT_SCENE_S)) return;
  c.awaySince = shift.t;
  c.awayTold = true;
  say(
    shift,
    'dispatch',
    `Unit 12, your ${c.kind.toLowerCase().replace(/^the /, '')} at ${c.address} is still open. Head back, or call Code 4 to close it out.`,
  );
}

/** Seconds the patrol radio has been quiet, counted from the end of the last line (not its start). */

type Happened = 'shot' | 'force' | 'custody' | 'backup';

/** Sums up a finished call's recording into `happened` (small enough to go in a co-op snapshot). */
export function noteWhatHappened(c: ShiftCall): void {
  const ev = c.recording?.events ?? [];
  const h: Happened[] = [];
  if (ev.some((e) => e.type === 'shot')) h.push('shot');
  if (ev.some((e) => e.type === 'tased' || e.type === 'takedown')) h.push('force');
  if (ev.some((e) => e.type === 'cuffed')) h.push('custody');
  if (ev.some((e) => e.type === 'radio' && /requesting backup/i.test(e.text))) h.push('backup');
  c.happened = h;
}

/** Officer radio calls that mean the moment has turned serious. */
const URGENT_CMDS = new Set(['shotsFired', 'backup', 'ems']);
/** Gunfire, an officer down, a crash or a shots-fired call on the patrol map in the last `secs` seconds. */
function emergencyLately(s: Shift, secs: number): boolean {
  const from = s.patrol.t - secs;
  for (let i = s.patrol.events.length - 1; i >= 0; i--) {
    const e = s.patrol.events[i]!;
    if (e.t < from) break;
    if (
      e.type === 'shot' ||
      e.type === 'officerDown' ||
      e.type === 'stab' ||
      e.type === 'crash' ||
      e.type === 'carCrash' ||
      (e.type === 'cmd' && URGENT_CMDS.has(e.id))
    )
      return true;
  }
  return false;
}

/** Each exchange belongs to one call. Never hold an offer, a briefing or an emergency behind it. */
export function radioFollowup(s: Shift): void {
  const c = s.calls.at(-1);
  if (!c || s.call || s.ended || s.t >= s.length || c.told || (c.state !== 'done' && c.state !== 'enRoute'))
    return;
  const driving = c.state === 'enRoute';
  if (driving && (c.pursuit || (c.brief && !c.briefed))) return;
  if (!driving && (s.nextCallAt - s.t < 8 || c.endedAt === undefined)) return;
  const elapsed = s.t - (driving ? c.acceptedAt : c.endedAt)!;
  if (elapsed < (driving ? 10 : 5) || elapsed > 23 || radioQuiet(s) < 1.25) return;
  if (c.exchange) {
    // A joke after "shots fired" is not a joke (ChatGPT repro, Dec 19): drop the reply for good.
    if (!c.exchange.replied && emergencyLately(s, s.t - c.exchange.at)) c.exchange.replied = true;
    if (
      c.exchange.replied ||
      s.t - c.exchange.at > 8 ||
      !hasMod(s.opts.mods, 'rookie') ||
      s.t - c.exchange.at < 3
    )
      return;
    if (s.radio.at(-1)?.t !== c.exchange.at) return;
    c.exchange.replied = true;
    say(s, 'partner', responses[c.exchange.key][1]!);
    return;
  }
  if (emergencyLately(s, 10)) return;
  let key: keyof typeof responses;
  if (driving) {
    if (s.patrol.officers.some((o) => o.alive && Math.hypot(o.pos.x - c.at.x, o.pos.z - c.at.z) < 65)) return;
    if (c.incidentId === 'birch-produce') key = 'fruit';
    else if (c.incidentId === 'spin-cycle') key = 'laundry';
    else if (c.repeated) key = 'late';
    else if (c.acceptedAt !== undefined && c.acceptedAt - c.offeredAt < 2) key = 'fast';
    else return;
  } else {
    const h = c.happened ?? [];
    if (c.pursuit) key = s.patrol.pursuit?.outcome === 'spiked' ? 'spikes' : 'missed';
    else if (h.includes('shot')) key = 'shots';
    else if (h.includes('force')) key = 'force';
    else if (h.includes('custody')) key = 'custody';
    else if (h.includes('backup')) key = 'backup';
    else key = c.n % 2 ? 'peace' : 'quiet';
  }
  c.exchange = { key, at: s.t };
  say(s, 'dispatch', responses[key][0]!);
}
function radioQuiet(shift: Shift): number {
  const last = shift.radio.at(-1);
  return last ? shift.t - (last.t + lineSeconds(last.text, 'dispatch')) : 99;
}

/** How long after "copy, en route" dispatch gives the call's details. */
const BRIEF_AFTER = 3.5;

function say(shift: Shift, who: ShiftLine['who'], text: string, name?: string): void {
  shift.radio.push({ t: shift.t, who, text, ...(name ? { name } : {}) });
}

function endShift(shift: Shift, reason: string): void {
  shift.ended = true;
  if (shift.opts.pursuitRun) shift.chaseEnding = chaseEnding(shift.chase ?? chaseFacts(shift.patrol));
  shift.endReason = reason;
  for (const c of shift.calls) if (c.state === 'offered' || c.state === 'enRoute') c.state = 'handedOff';
  const bye = shift.time === 'night' ? 'Good night.' : 'Go home.';
  say(shift, 'dispatch', reason === 'End of shift.' ? `All units, shift change. ${bye}` : reason);
}

/** Picks a kind of call and a free site that fits it, and puts it out on the radio. */
/** Whether a pursuit is on its way through the patrol map. */
const chaseOn = (shift: Shift) => !!shift.patrol.pursuit && shift.patrol.pursuit.phase !== 'over';

export const SPIKE_UNANSWERED = 'All units, forget the pursuit. He stopped. He hit a building.';
export const SPIKE_DONE = "All units, pursuit's over, he's stopped. Who was that? That was good.";
export const SPIKE_MISSED = "All units, pursuit's over. He stopped on his own. Fire's on the way.";
/** How the chasing unit asks for help ({name}, {what}, {where}). */
export const SPIKE_REQUEST =
  "{name}, it's Unit 14. We're behind {what}, he won't stop. Can you get spikes across {where}? You got about a minute.";

/** A whole number from the shift's seed, without touching its dice (so other calls stay as they were). */
function seeded(seed: number, salt: number, n: number): number {
  let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

/**
 * Whether the next call out is the pursuit: at most once a shift, in about one shift in three,
 * never the first call, and not on the ride-along. On a first shift it is the finale (plan K7):
 * the call offered once the shift is in its last few minutes, after a couple of ordinary calls.
 */
function wantsSpike(shift: Shift): boolean {
  const mode = shift.opts.spike;
  if (shift.opts.pursuitRun) return !shift.calls.some((c) => c.pursuit);
  if (mode === 'never' || shift.opts.tutorial || !openPoints(shift).length) return false;
  if (shift.calls.some((c) => c.pursuit)) return false;
  if (mode === 'always') return true;
  if (shift.opts.firstShift) return shift.calls.length >= FINALE_AFTER && shift.length - shift.t <= FINALE_S;
  // One finale in four is the runaway; by day, with fewer big calls to pick from, every other one.
  if (isShaped(shift)) return bigNext(shift) && !seeded(shift.seed, 77, shift.time === 'day' ? 2 : 4);
  return shift.calls.length === spikeCallIndex(shift.seed);
}

/** A first shift's finale: the pursuit comes in the last this-many seconds, after at least this many calls. */
export const FINALE_S = 300;
/** Spike Strip mission: how long it may run at most, and when the pursuit comes out (s). */
export const PURSUIT_RUN_LENGTH = 15 * 60;
export const PURSUIT_RUN_CALL = 4;
export const FINALE_AFTER = 2;

/** Which call of a shift with this seed is the pursuit (0 is the first call), or -1 for none. */
export const spikeCallIndex = (seed: number): number =>
  seeded(seed, 77, 3) === 0 ? 1 + seeded(seed, 78, 2) : -1;

/** Seconds the player gets: about a minute, more when the spot is a long way off. */
function spikeCountdown(shift: Shift, c: ShiftCall): number {
  const o = shift.patrol.officers[0]!.pos;
  const far = Math.hypot(c.at.x - o.x, c.at.z - o.z);
  return Math.min(90, Math.max(PURSUIT_S, far / 6 + 35));
}

/** The roads a chase can come down this shift: not one that is dug up. */
const openPoints = (shift: Shift) =>
  spikePoints(shift.level).filter((p) => !needsWorks(shift.patrol.roadwork, p.path));

/** The chasing units ask for a spike strip at a point near the player. */
function offerSpike(shift: Shift): void {
  const o = shift.patrol.officers[0]!.pos;
  const byDist = openPoints(shift)
    .map((p) => ({ p, d: Math.hypot(p.at.x - o.x, p.at.z - o.z) }))
    .sort((a, b) => a.d - b.d);
  const close = byDist.filter((x) => x.d <= 200);
  const pool = close.length ? close : byDist.slice(0, 1);
  const seed = seeded(shift.seed, 79 + shift.calls.length, 2 ** 31 - 1);
  const point = pool[seeded(seed, 1, pool.length)]!.p;
  shift.calls.push({
    n: shift.calls.length + 1,
    incidentId: 'spike-intercept',
    siteId: point.id,
    kind: 'Pursuit',
    place: point.name,
    address: point.name,
    seed,
    state: 'offered',
    offeredAt: shift.t,
    at: { x: point.at.x, y: 0, z: point.at.z },
    pursuit: true,
    ...(shift.opts.firstShift || bigNext(shift) ? { big: true as const } : {}),
  });
  say(
    shift,
    'dispatch',
    SPIKE_REQUEST.replace('{name}', shift.patrol.officers[0]!.name ?? 'Unit 12')
      .replace('{what}', runnerFor(seed).what)
      .replace('{where}', point.name),
  );
}

function offerCall(shift: Shift): void {
  if (wantsSpike(shift)) return offerSpike(shift);
  if (shift.opts.pursuitRun) return;
  let options: { inc: Incident; siteId: string }[] = [];
  for (const inc of shift.opts.incidents)
    if (runsAt(inc.when, shift.time) && inc.site.kind !== AFTERMATH_KIND)
      for (const s of matchingSites(shift.level, inc)) options.push({ inc, siteId: s.id });
  // A call you have had does not come from dispatch again until the next shift (Eric, Dec 24): the slumped
  // driver came four times in one. Cars you pull over yourself are not dispatch's calls.
  const had = new Set(shift.calls.map((c) => c.incidentId));
  const unseen = options.filter((o) => !had.has(o.inc.id));
  if (unseen.length) options = unseen;
  // A first shift's calls are picked: the easy traffic stop, then one new thing each, close by.
  const opening = !!shift.opts.firstShift && !shift.calls.length;
  if (shift.opts.firstShift) {
    const o = shift.patrol.officers[0]!.pos;
    const dist = options.map((x) => {
      const site = shift.level.sites!.find((s) => s.id === x.siteId)!;
      const p = site.points?.playerStart ?? shift.level.points.playerStart;
      return { ...x, d: Math.hypot(p.x - o.x, p.z - o.z) };
    });
    options = firstShiftOptions(shift, dist).map(({ inc, siteId }) => ({ inc, siteId }));
  }
  // The calls that measure weakest (docs/call-table.md, plan W11) wait until a player's fourth shift.
  if (shift.opts.early || shift.opts.firstShift) {
    const ready = options.filter((o) => !LATER_CALLS.has(o.inc.id));
    if (ready.length) options = ready;
  }
  // A laugh in every shift: a loud call early, never two dry ones in a row (plan W6).
  const tones = shift.calls.map((c) => {
    const inc = shift.opts.incidents.find((i) => i.id === c.incidentId);
    return inc ? toneOf(inc) : 'wry';
  });
  const gas = shift.opts.freeRoam && !had.has('pump-dispute') ? gasCall(shift, options) : [];
  options = shapeOptions(shift, bigNext(shift) || gas.length ? options : toneOptions(tones, options));
  if (gas.length) options = gas;
  // Pacing (plan P8): no kind or place twice running, and spread over the town's districts. A first
  // shift keeps its picked, close-by calls and only avoids the same place twice.
  const last = shift.calls.at(-1)?.siteId;
  const fresh = options.filter((o) => o.siteId !== last);
  const earlier = shift.calls.map((c) => ({
    kind: c.kind,
    siteId: c.siteId,
    district: districtOf(shift.level, c.siteId),
  }));
  // The finale goes where it goes: spreading it over the town sent the same far district every night.
  const pool =
    shift.opts.firstShift || bigNext(shift)
      ? fresh.length
        ? fresh
        : options
      : paceOptions(shift.level, earlier, options);
  if (!pool.length) {
    shift.nextCallAt = shift.t + 60;
    return;
  }
  const { inc, siteId } = shift.rng.pick(pool);
  const site = shift.level.sites!.find((s) => s.id === siteId)!;
  const at = site.points?.playerStart ?? shift.level.points.playerStart;
  const call: ShiftCall = {
    n: shift.calls.length + 1,
    incidentId: inc.id,
    siteId,
    kind: callKind(inc),
    place: placeName(siteId),
    address: site.address ?? placeName(siteId),
    seed: Math.floor(shift.rng.next() * 2 ** 31),
    state: 'offered',
    offeredAt: shift.t,
    at: { ...at },
    ...(bigNext(shift) ? { big: true } : {}),
  };
  if (opening && inc.id === FIRST_SHIFT_INCIDENT) {
    const known = FIRST_SHIFT_PERSONALITIES.filter((id) => PERSONALITIES.some((p) => p.id === id));
    call.pinned = {
      personality: shift.rng.pick(known.length ? known : FIRST_SHIFT_PERSONALITIES),
      record: shift.rng.pick(FIRST_SHIFT_RECORDS),
    };
  }
  if (hasMod(shift.opts.mods, 'fog')) {
    const told = fogTold(call.kind, call.address, shift.rng.next(), shift.rng.next());
    if (told) call.told = told;
  }
  // The briefing can be given on the drive when it needs nothing the scene has yet to roll (a name,
  // a plate) and the fog has not changed what dispatch says.
  const first = inc.dispatch[0]?.text;
  if (first?.includes('{address}') && !call.told && !shift.opts.tutorial) {
    const text = first.replace('{address}', site.address ?? 'your location');
    if (!text.includes('{')) call.brief = text;
  }
  shift.calls.push(call);
  const heard = call.told ?? call;
  say(
    shift,
    'dispatch',
    `${shift.patrol.officers[0]!.name}, ${heard.kind.toLowerCase()} at ${heard.address}. Can you take it?`,
  );
}

/** What an officer carries from one world into the next; timers are per world and start fresh. */
function carry(from: Officer, to: Officer): void {
  to.pos = { ...from.pos };
  to.yaw = from.yaw;
  to.pitch = from.pitch;
  to.crouch = from.crouch;
  to.hp = from.hp;
  // Only winded, they get their feet back on the way in: the new world has no clock for it.
  to.alive = from.alive || upSoon(from);
  // A long gun goes back in the trunk at the end of every call (plan 08, L2).
  to.weapon = from.weapon === 4 ? 0 : from.weapon;
  to.ammo = from.ammo;
  to.mags = from.mags;
  to.taser = from.taser;
  to.taserSpares = from.taserSpares;
  to.pepper = from.pepper;
  to.fl = from.fl;
  if (from.name !== undefined) to.name = from.name;
  if (from.strip) to.strip = true;
  else delete to.strip;
  if (from.away) to.away = true;
  else delete to.away;
}

/** The K9 comes to one call a shift at most, and never on a first shift or the ride-along. */
const noDog = (shift: Shift): boolean =>
  !!shift.opts.firstShift || !!shift.opts.tutorial || shift.calls.some((c) => c.k9);
/** And he can be radioed for once a shift, on top of the visit he makes by himself. */
const noAsking = (shift: Shift): boolean =>
  !!shift.opts.firstShift || !!shift.opts.tutorial || shift.calls.some((c) => c.k9Asked);

/** The latest thing they did that nobody has brought up yet, for somebody at the next call. */
function heardFrom(shift: Shift): { heardOf?: HeardOf } {
  if (shift.calls.filter((c) => c.broughtUp).length >= HEARD_MAX) return {};
  const c = shift.calls.filter((x) => x.deed && !x.broughtUp).at(-1);
  return c ? { heardOf: { deed: c.deed!, call: c.incidentId, n: c.n } } : {};
}

function startCall(shift: Shift, c: ShiftCall): void {
  endPatrolEms(shift.patrol);
  const tut = shift.opts.tutorial?.id === c.incidentId ? shift.opts.tutorial : undefined;
  const inc = tut ?? shift.opts.incidents.find((i) => i.id === c.incidentId)!;
  const w = createWorld(shift.level, inc, {
    seed: c.seed,
    time: shift.time,
    inShift: true,
    ...(c.briefed ? { briefed: true } : {}),
    ...(c.storyVars ? { storyVars: c.storyVars } : {}),
    driverMode: tut ? 'asHappened' : c.pinned ? 'comply' : (shift.opts.driverMode ?? 'random'),
    twists: tut || c.pinned ? 'none' : (shift.opts.twists ?? 'random'),
    ...(c.pinned ? { personality: c.pinned.personality, record: c.pinned.record } : {}),
    ...(tut ? {} : heardFrom(shift)),
    ...(c.site ? { siteDef: c.site } : { site: c.siteId }),
    ...(shift.opts.mods?.length ? { mods: shift.opts.mods } : {}),
    ...(equipmentOf(shift.opts) ? { equipment: equipmentOf(shift.opts)! } : {}),
    ...(shift.opts.ragdoll ? { ragdoll: shift.opts.ragdoll } : {}),
    ...(noDog(shift) ? { k9: false } : {}),
    ...(noAsking(shift) ? { k9Ask: false } : {}),
  });
  // A roadside stop has your car in its scene already (behind the stopped car, light bar on):
  // the unit's car becomes that one, and everyone starts on foot at the stop.
  const staged = !!w.site?.adds?.props?.some((p) => p.id === 'patrol');
  shift.patrol.officers.forEach((o, i) => {
    if (i > 0) addOfficer(w, o.name);
    const to = w.officers[i]!;
    const at = { ...to.pos };
    carry(o, to);
    if (staged) to.pos = at;
  });
  if (!staged)
    w.cars = unitCars(shift).map(({ guns: _back, ...car }) => ({
      ...car,
      pos: { ...car.pos },
      seats: [...car.seats],
      speed: 0,
    }));
  w.officers.forEach((o, i) => (o.seated = w.cars.some((car) => car.seats.includes(i))));
  // A building the pursuit drove into stays smashed through the calls after it (the aftermath is
  // played right in front of it). Times are moved onto the call's clock, so their age carries on.
  if (shift.patrol.crashes?.length)
    w.crashes = shift.patrol.crashes.map((k) => ({ ...k, at: { ...k.at }, t: k.t - shift.patrol.t + w.t }));
  if (shift.patrol.roadwork) w.roadwork = { ...shift.patrol.roadwork };
  moveMess(shift.patrol, w);
  if (shift.patrol.told) w.told = [...shift.patrol.told];
  if (!staged) w.drove = true;
  // A drone on its way comes to the call too, unless the car it is for stays behind.
  if (!staged || !shift.patrol.fleet?.jobs.some((j) => j.kind === 'repair')) moveFleet(shift.patrol, w);
  if (c.carId) shift.patrol.cars = shift.patrol.cars.filter((car) => car.id !== c.carId);
  c.state = 'onScene';
  c.startedAt = shift.t;
  if (c.told) say(shift, 'dispatch', FOG_CORRECTION(c.kind, c.address));
  // The ride-along's steps go on from where the drive left them.
  if (tut && shift.patrol.mission.tut) w.mission.tut = shift.patrol.mission.tut;
  shift.call = w;
}

function closeCall(shift: Shift): void {
  const w = shift.call!;
  const c = shift.calls.find((x) => x.state === 'onScene')!;
  const recording = toRecording(w);
  const review = computeReview(recording);
  delete c.exchange;
  c.state = 'done';
  c.endedAt = shift.t;
  c.recording = recording;
  // With no end to it, the oldest films make room (a co-op copy has none of them anyway).
  if (shift.opts.freeRoam)
    for (const old of shift.calls.filter((x) => x.recording).slice(0, -ROAM_VIDEOS)) delete old.recording;
  if (w.k9 && !w.k9.asked && w.k9.phase !== 'waiting') c.k9 = true;
  if (w.k9Asked) c.k9Asked = true;
  if (w.told) shift.patrol.told = w.told;
  if (w.roadwork) shift.patrol.roadwork!.bits = w.roadwork.bits;
  moveMess(w, shift.patrol);
  noteWhatHappened(c);
  const deed = deedOf(w);
  if (deed) c.deed = deed;
  // He never got round to it: the next one may.
  const from = shift.calls.find((x) => x.n === w.opts.heardOf?.n);
  if (from && w.scene?.heard) from.broughtUp = true;
  c.result = {
    grade: review.grade,
    score: review.score,
    outcome: review.outcome,
    ...(review.ia
      ? { ia: { consequence: review.ia.consequence, memo: review.ia.memo, cover: review.ia.cover } }
      : {}),
  };
  // The backup officer and his car stay at the scene.
  w.officers.forEach((o, i) => !o.ai && shift.patrol.officers[i] && carry(o, shift.patrol.officers[i]));
  // Anyone who went down is back for the next call (medical leave is short, and fully paid).
  for (const o of shift.patrol.officers) backOnDuty(o, 100);
  const traffic = shift.patrol.cars.filter((car) => car.ai);
  // Long guns go back in the trunk at the end of every call (plan 08, L2).
  for (const car of w.cars) delete car.guns;
  // Nor does an ambulance that was about to go up take that with it into the next one.
  for (const car of w.cars) delete car.fuse;
  // The car they had stopped goes with the call, wherever it has rolled to.
  // (An officer still sat in the ambulance keeps it until the next one: somebody has to bring it back.)
  const ours = w.cars.filter(
    (car) =>
      ![BACKUP_CAR, STOP_CAR, PASSING].includes(car.id) &&
      (!car.ambulance || (!car.crewed && car.seats.some((s) => s >= 0))),
  );
  if (ours.length) shift.patrol.cars = [...ours, ...traffic];
  else {
    // Back from a roadside stop: the unit's car is where the scene's patrol car stood.
    const car = unitCars(shift)[0];
    const p = w.level.props.find((x) => x.id === 'patrol');
    if (car && p) {
      car.pos = { ...p.pos };
      car.yaw = p.rotY ?? 0;
      car.speed = 0;
      car.seats = car.seats.map(() => -1);
    }
  }
  shift.patrol.officers.forEach(
    (o, i) => (o.seated = shift.patrol.cars.some((car) => car.seats.includes(i))),
  );
  moveFleet(w, shift.patrol);
  shift.call = null;
  shift.nextCallAt = shift.t + nextGap(shift);
  if (!shift.patrol.officers.some((o) => o.alive)) return endShift(shift, 'Officer down.');
  if (shift.opts.tutorial) return endShift(shift, 'Ride-along done.');
  if (shift.opts.pursuitRun) return endShift(shift, 'Chase over.');
  say(shift, 'officer', `${shift.patrol.officers[0]!.name}, clear from ${c.place}.`);
}

/** A cruiser seats two: from this many officers the unit gets a second one (plan O6). */
export const SECOND_CAR_AT = 3;
export const SECOND_CAR = 'unit2';
/** Where the second cruiser parks, in the first one's frame: behind, ahead, then either side. */
const SECOND_SPOTS = [
  { x: 0, z: -6.2 },
  { x: 0, z: 6.2 },
  { x: 3.2, z: 0 },
  { x: -3.2, z: 0 },
  { x: 0, z: -9 },
  { x: 6.4, z: 0 },
  { x: -6.4, z: 0 },
];

/**
 * With three or more officers, parks a second cruiser beside the unit's car so nobody is left on
 * foot. Does nothing when there is one already, the unit has no car here, or no spot fits.
 */
export function secondCar(w: World): boolean {
  if (w.officers.length < SECOND_CAR_AT || w.cars.some((c) => c.id === SECOND_CAR)) return false;
  const first = w.cars.find(
    (c) => c.police && !c.ai && c.rail === undefined && c.id !== BACKUP_CAR && !c.ambulance,
  );
  if (!first) return false;
  const s = Math.sin(first.yaw);
  const c = Math.cos(first.yaw);
  const probe = newCar(SECOND_CAR, first.pos, first.yaw);
  for (const o of SECOND_SPOTS) {
    probe.pos = { x: first.pos.x + o.x * c + o.z * s, y: first.pos.y, z: first.pos.z - o.x * s + o.z * c };
    const clear = w.cars.every((k) => Math.hypot(k.pos.x - probe.pos.x, k.pos.z - probe.pos.z) > 5.2);
    if (clear && !carBlocked(w, probe)) {
      w.cars.push(probe);
      return true;
    }
  }
  return false;
}

/** The unit's own cars (not the ambient traffic). */
function unitCars(shift: Shift) {
  return shift.patrol.cars.filter((car) => !car.ai && car.rail === undefined);
}

/** Now and then a car speeds past near the unit; it gets away if nobody lights it up in time. */
/** The traffic stop this shift can run for a car you pull over (one that fits its time), if any. */
function roadsideCall(shift: Shift): Incident | undefined {
  return shift.opts.incidents.find((i) => i.site.kind === 'roadside' && runsAt(i.when, shift.time));
}

function updateSpeeder(shift: Shift): void {
  const sp = shift.speeder;
  if (sp) {
    const car = shift.patrol.cars.find((x) => x.id === sp.id);
    if (!car?.ai || car.ai.mode !== 'drive' || !car.ai.violator) shift.speeder = null;
    else if (shift.t >= sp.until) {
      car.ai.violator = false;
      shift.speeder = null;
      shift.nextOnViewAt = shift.t + shift.rng.range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]);
    }
    return;
  }
  if (
    !roadsideCall(shift) ||
    shift.t < shift.nextOnViewAt ||
    pendingCall(shift) ||
    shift.home ||
    shift.t >= shift.length - LAST_CALL_BEFORE_END
  )
    return;
  const o = shift.patrol.officers[0]!;
  const car = pickViolator(shift.patrol, o.pos, 12, 70);
  if (!car) {
    shift.nextOnViewAt = shift.t + 10;
    return;
  }
  shift.speeder = { id: car.id, until: shift.t + SPEEDER_FOR };
  shift.nextOnViewAt = shift.t + shift.rng.range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]);
  say(
    shift,
    'notice',
    'A car just sped past, well over the limit. Turn on your lights (L in the car) to pull it over.',
  );
}

/**
 * A car pulled over for your lights: an on-view traffic stop. The roadside scene from the map's
 * own roadside site is staged around the stopped car, and the call runs there.
 */
function startOnView(shift: Shift, carId: string): void {
  const inc = roadsideCall(shift);
  const template = shift.level.sites?.find((s) => s.kinds.includes('roadside') && s.points?.suspectCar);
  const i = shift.patrol.cars.findIndex((c) => c.id === carId);
  const car = shift.patrol.cars[i]!;
  shift.patrol.cars.splice(i, 1);
  shift.speeder = null;
  if (!inc || !template) return;
  const pending = pendingCall(shift);
  if (pending) {
    pending.state = 'handedOff';
    say(
      shift,
      'dispatch',
      `Copy your stop. Unit 14, take the ${pending.kind.toLowerCase().replace(/^the /, '')} at ${pending.address}.`,
    );
  }
  const n = shift.calls.length + 1;
  const site = withStoppedCar(moveSite(template, 'suspectCar', car.pos, car.yaw, `onview-${n}`), car.color);
  const call: ShiftCall = {
    n,
    incidentId: inc.id,
    siteId: site.id,
    site,
    kind: 'Traffic stop',
    place: 'on view',
    address: 'on view',
    seed: Math.floor(shift.rng.next() * 2 ** 31),
    // A car you lit up for speeding was stopped for speeding.
    storyVars: { reason: ON_VIEW_REASON, stop: 'patrol' },
    state: 'enRoute',
    offeredAt: shift.t,
    acceptedAt: shift.t,
    at: { ...(site.points!.playerStart ?? car.pos) },
  };
  shift.calls.push(call);
  say(shift, 'officer', `${shift.patrol.officers[0]!.name}, traffic stop.`);
  startCall(shift, call);
}
