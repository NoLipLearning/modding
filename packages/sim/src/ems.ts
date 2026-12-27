import { getsUp } from './bleed';
import { onFoot, reeling } from './carHit';
import { solidsNearPoint } from './colliderGrid';
import { collide } from './player';
import { geometryNow } from './stopCar';
import { FALLS, bodyFrame, clearPerson, dropPerson, hitAgain, type Blow, type Weapon } from './bodies';
import { aboutPerson, dist2d, wrapAngle, type Vec3, type Zone } from '@ci/shared';
import { makeRoom } from './personalSpace';
import { BODY_SCALE, hipHeight, POSES } from './skeleton';
import { STAND_UP_LINE, standUp } from './cotPath';
import { BACKUP_CAR, planLane, walkInPoint, type Lane } from './backup';
import { doorDistance } from './doors';
import { findPath } from './nav';
import { assess, carePlan, DECK_HIGH, DECK_LOW, medicSay, takeGurney, work } from './emsCare';
import {
  ahead,
  animate,
  besideGurney,
  ARRIVE,
  doing,
  goTo,
  cotLift,
  GURNEY_REACH,
  besideCot,
  cotDepth,
  cotIn,
  inGurney,
  newMedic,
  settle,
  sideStep,
  standable,
  clearance,
  pressOn,
  steerCot,
  stepRound,
  towards,
  type Medic,
} from './emsCrew';
import {
  civOf,
  clearOfBodies,
  layOn,
  lying,
  officerOf,
  patientPos,
  takeAway,
  pickPatient,
  sceneSafe,
  sexOf,
  stations,
  suspectOf,
  upAgain,
  type Stations,
  cotFits,
} from './emsPatient';
import { CARRIED, ease, liftPose, medicHolds, medicPose, mix, ON_COT } from './emsPose';
import {
  alongside,
  ASIDE,
  AT_BACK,
  follow,
  getOut,
  hopping,
  isMoving,
  loadUp,
  ride,
  roadAhead,
  rollOut,
  seat,
  tookThem,
  unload,
} from './emsVan';
import { CAB_OPEN, letFall, swing } from './emsDoors';
import { rollBoom } from './emsBoom';
import { radio } from './mission';
import { eyeOf } from './player';
import { lineOfSight } from './raycast';
import { AMBULANCE_HALF, carPoint, clearOfPeople, collideCars, newCar, outOf } from './vehicle';
import { DT, type Frame, type Vehicle, type World } from './types';

/**
 * E.M.S.: calling for it on the radio (or starting first aid, which asks for it) sends an ambulance. It
 * drives up with its lights on (or, where no car fits, its two medics walk in pushing the stretcher),
 * waits back until the scene is safe, and then the two of them get to work, each at their own job:
 *
 * - Medic 0 is in charge of the patient: straight over with the jump bag, and starts on them at once.
 * - Medic 1 drives: round to the back, opens the doors, brings the stretcher, and lends a hand.
 *
 * What they do for whom is in `emsCare.ts`; the ambulance itself, its doors and the stretcher through them
 * in `emsVan.ts`; who they go to in `emsPatient.ts`; how it looks in `emsPose.ts`.
 *
 * Like backup, it is worked out inside the tick from the world alone, so every co-op player sees the same
 * crew. While a patient is on the stretcher the suspect (or bystander) code leaves them be.
 */

export { type Medic } from './emsCrew';
export { sceneSafe } from './emsPatient';

export const MEDIC_NAME = 'Medic 7';
/** Id of the ambulance in `world.cars`. */
export const AMBULANCE = 'ambulance';
/** Seconds from the radio call to the ambulance pulling up. */
export const EMS_ETA = 14;
const DRIVE_SPEED = 11;
const BRAKE_DECEL = 5;
/** The most people one ambulance sees to before it leaves. */
const MOST = 4;

export type EmsOutcome = 'transport' | 'release' | 'narcan' | 'dead' | 'fine';

export type EmsCall = {
  calledAt: number;
  dueAt: number;
  phase: 'enRoute' | 'driving' | 'approach' | 'treat' | 'load' | 'wheel' | 'board' | 'leaving' | 'gone';
  /** When the current phase began. */
  since: number;
  /** The road in, worked out once (null: the crew walks in). Missing until planned. */
  lane?: Lane | null;
  /** 0 is in charge of the patient; 1 drives, and has the stretcher. */
  medics: Medic[];
  /** `up`: how far its wheels are off the ground. `deck`: how high the mattress is above them. `tilt`: stood on its foot end this far, till `stay` at least. */
  gurney: { pos: Vec3; yaw: number; visible: boolean; up: number; deck: number; tilt?: number; stay?: number; said?: true }; // prettier-ignore
  /** Medic 1 has hold of the stretcher: it goes where they go. */
  grip: boolean;
  /** Who they are seeing to: 'driver' (the main suspect), 'extra1', a civilian's id, 'walker:3'... */
  patient: string | null;
  outcome: EmsOutcome | null;
  /** The patient is in their hands or on the stretcher: they move them, and nothing else does. */
  held: boolean;
  /** How far off the ground they hold them (m). */
  lifted: number;
  /** Everyone they are done with, and everyone an ambulance has taken off this call. */
  seen: string[];
  taken: string[];
  /** The dead, under a sheet. */
  covered: string[];
  /** What has happened with this patient so far (see `Step.until`). */
  done: string[];
  /** The open bag on the ground, and what is on the patient. */
  kit?: NonNullable<Frame['ems']>['kit'];
  on?: NonNullable<Frame['ems']>['on'];
  /** Where the crew goes back to: behind the ambulance, or the way they walked in. */
  base: Vec3;
  /** Waiting back for the scene to be made safe (and told dispatch so). */
  staged: boolean;
  /** Times the first one could not get by, and went again. */
  squeezed?: number;
  /** Where the patient was when they planned their way over, and where each of them goes. */
  plannedAt: Vec3 | null;
  plan: Stations | null;
  /** How far medic 1 is with the back of the ambulance, or both are with the lift, and since when. */
  part: number;
  partAt: number;
  /** Where the patient and the two of them were as they took hold. */
  /** `was`: how the patient lay until then, if that has to be straightened out. */
  lift: { from: Vec3; a: Vec3; b: Vec3; was?: { yaw: number; pose: number[] } } | null;
  /** Medic 1 has the stretcher out. */
  out: boolean;
  /** Which side medic 1 steps out to, clear of the back of the ambulance, for the other one to get in. */
  clear?: 1 | -1;
  /** Told the officer the door is locked. */
  knocked: boolean;
  /** Dispatch has been asked for another one while this one was pulling away. */
  again?: true;
  /** Somebody else has been driving their ambulance about since then; and they have given up on it. */
  strayAt?: number;
  onFoot?: true;
  /** Their ambulance blew up under them (see `emsBoom.ts`): when, and which line they have about it. */
  blown?: { at: number; say: number; said?: true };
};

/** The radio call: send an ambulance (or say it's already coming). */
export function requestEms(world: World, quiet = false): void {
  const e = world.ems;
  if (quiet) {
    if (!e) sendOne(world);
    return;
  }
  if (e) {
    if (e.phase === 'enRoute' || e.phase === 'driving') {
      const left = Math.max(5, Math.round((e.dueAt - world.t) / 5) * 5);
      radio(world, `Copy, Unit 12. ${MEDIC_NAME} is still en route, about ${left} seconds out.`);
    } else if (e.blown && e.phase !== 'gone' && !e.again) {
      radio(world, 'Copy, Unit 12. Sending the other ambulance. There are two. There were two.');
      e.again = true;
    } else if (e.again) radio(world, 'Copy, Unit 12. Another unit is already starting.');
    else if (e.phase === 'leaving' || e.phase === 'gone')
      radio(world, `Copy, Unit 12. ${MEDIC_NAME} has cleared. Starting another unit.`);
    else radio(world, `Unit 12, ${MEDIC_NAME} is on scene with you.`);
    // This one drives off first: it is still in the road.
    if (e.phase === 'leaving') e.again = true;
    if (e.phase !== 'gone') return;
  }
  sendOne(world);
  if (!e) radio(world, `Copy, Unit 12. ${MEDIC_NAME} is en route to you.`);
}
function sendOne(world: World): void {
  const e = world.ems;
  world.ems = {
    calledAt: world.t,
    dueAt: world.t + EMS_ETA,
    phase: 'enRoute',
    since: world.t,
    medics: [],
    gurney: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, visible: false, up: 0, deck: DECK_LOW },
    grip: false,
    patient: null,
    outcome: null,
    held: false,
    lifted: 0,
    seen: e?.seen ?? [],
    taken: e?.taken ?? [],
    covered: e?.covered ?? [],
    done: [],
    base: { x: 0, y: 0, z: 0 },
    staged: false,
    plannedAt: null,
    plan: null,
    part: 0,
    partAt: world.t,
    lift: null,
    out: false,
    knocked: false,
  };
}

/** One tick of the ambulance and its crew. */
export function updateEms(world: World): void {
  const e = world.ems;
  if (!e || e.phase === 'gone') return;
  const theirs = world.cars.find((c) => c.id === AMBULANCE);
  if (theirs?.loading) {
    if (theirs.seats[0]! >= 0 && theirs.input?.throttle && !e.done.includes('whoa')) {
      e.done.push('whoa');
      medicSay(world, 'Whoa, whoa, whoa! The doors are open!');
    }
    delete theirs.loading;
  }
  if (theirs) letFall(theirs, e.medics);
  // Shoved, punched, clipped by a car or sprayed: whatever they had hold of, they let go of it.
  const off = e.medics.filter((m, i) => !m.gone && !m.seat && !m.down && reeling(world, `medic:${i}`));
  for (const m of off) letGoOfAll(world, m);
  if (e.medics.some((m) => m.down)) {
    helpPartner(world, e, theirs);
    return;
  }
  if (off.length) {
    // The other one waits until they are steady again; nothing is loaded or driven off meanwhile.
    rollOut(e, theirs);
    if (e.held && e.patient && e.gurney.visible) onCot(world, e);
    for (const m of e.medics)
      if (m.seat) ride(world, theirs, m);
      else if (!m.gone && !hopping(world, m)) animate(world, m, false);
    return;
  }
  if (!e.onFoot && theirs) stolen(world, e, theirs);
  const car = e.onFoot ? undefined : theirs;
  const [a, b] = e.medics as [Medic, Medic];
  const stood = a && { ...a.pos };
  switch (e.phase) {
    case 'enRoute':
      arrive(world, e);
      break;
    case 'driving':
      drive(world, e, car);
      break;
    case 'approach':
      approach(world, e, car);
      break;
    case 'treat':
      treat(world, e);
      break;
    case 'load':
      load(world, e, car);
      break;
    case 'wheel':
      wheel(world, e, car);
      break;
    case 'board':
      if (!car) walkOff(world, e);
      else if (loadUp(world, e, car, a, b)) setOff(world, e, car);
      break;
    case 'leaving':
      leave(world, e, car);
      break;
  }
  // Off this call once the doors are shut on them, and not before: on the stretcher and off the call at once,
  // they were lifted twice on a level with hills, and floated along 74 cm above it (Eric, Dec 24).
  if (e.done.includes('took') && e.patient && !e.taken.includes(e.patient)) e.taken.push(e.patient);
  const was = e.medics[1] && { pos: { ...e.medics[1].pos }, yaw: e.medics[1].yaw };
  const were = e.medics.map((m) => ({ ...m.pos }));
  for (const m of e.medics)
    if (hopping(world, m)) continue;
    else if (m.seat) ride(world, car, m);
    else if (!m.gone && !m.busy) animate(world, m, e.grip && m === e.medics[1]);
    else if (!m.gone && m.todo.length)
      settle(m, medicPose(m.act, world.t - m.since), m.act === 'cpr' ? 18 : 10);
  const pusher = e.medics[1];
  const go = !!pusher && e.phase === 'wheel' && e.grip && pressOn(world, pusher);
  if (
    pusher &&
    was &&
    !go &&
    e.grip &&
    e.out &&
    !pusher.busy &&
    !pusher.seat &&
    !pusher.gone &&
    e.phase !== 'board' &&
    !(pusher.cot?.way && pusher.cot.goal === pusher.goal)
  )
    steerCot(world, pusher, was, e.gurney.tilt);
  if (pusher && was && e.gurney.visible) standUp(world, pusher, was);
  if (e.gurney.tilt && e.held && !e.gurney.said) {
    e.gurney.said = true;
    medicSay(world, STAND_UP_LINE);
  }
  if (pusher) follow(e, pusher, car);
  // Their partner is in the way of it as it swings: they hold it there until they have stepped clear.
  // Nor is it pushed into the partner's back: from there it is near enough (Eric, Dec 24: they stood in each other).
  const nose = (p: Vec3) => dist2d(p, e.medics[0]!.pos);
  // Only for one in front of them: side by side, both waited for the other and nobody got anywhere.
  const front = (p: Vec3, yaw: number) => {
    const o = e.medics[0]!.pos;
    return (o.x - p.x) * Math.sin(yaw) + (o.z - p.z) * Math.cos(yaw) > 0.7 * nose(p);
  };
  const into =
    !!was &&
    nose(e.medics[1]!.pos) < 0.6 &&
    nose(e.medics[1]!.pos) < nose(was.pos) &&
    front(was.pos, was.yaw);
  if (
    was &&
    !go &&
    e.grip &&
    // (Three looks, or a good while, and still no way past each other: on, then, rather than stand there for good.)
    (e.medics[1]!.goal?.moved.stuck ?? 0) < 3 &&
    world.t - (e.medics[1]!.goal?.at ?? world.t) < WAIT_PAST_S &&
    !e.medics[0]!.gone &&
    !e.medics[0]!.seat &&
    (into || (e.phase !== 'load' && e.phase !== 'board' && inGurney(e.medics[0]!.pos, e.gurney)))
  ) {
    // prettier-ignore
    Object.assign(e.medics[1]!, was);
    // In a narrow aisle neither gets by: back a little with it, to let them out.
    const back = ahead(was.pos, was.yaw, -0.8 * DT);
    const roomy = standable(world, back) && world.cars.every((q) => clearance(q, back) > 0.25);
    if (!into && roomy && cotIn(world, ahead(back, was.yaw, GURNEY_REACH), was.yaw) < 0.02)
      e.medics[1]!.pos = back;
    follow(e, e.medics[1]!, car);
  }
  // Both sent to the same corner of a tight room, they stood inside each other (Eric, Dec 24).
  const [m0, m1] = e.medics;
  if (
    m0 &&
    m1 &&
    !e.grip &&
    !e.lift &&
    [m0, m1].every((m) => !m.gone && !m.seat && !m.down && !m.up && !m.busy)
  )
    makeRoom(world, m0.pos, m1.pos, 0.6);
  // One close behind the other, against a rail or a wall: the second one round, or back.
  // (Only the free one while the other has the stretcher: that one goes where it goes.)
  if (m0 && m1 && !go && !e.lift && [m0, m1].every((m) => !m.gone && !m.seat && !m.down && !m.up && !m.busy))
    stepRound(world, m0.pos, m1.pos, PASSING);
  // Nor does the free one walk on into the one with the stretcher: a step behind, till there is room.
  if (m0 && m1 && stood && !go && e.grip && !e.lift && !m0.seat && !m0.busy) {
    const near = dist2d(m0.pos, m1.pos);
    if (near < 0.55 && near < dist2d(stood, m1.pos) && !front(m1.pos, m1.yaw)) Object.assign(m0.pos, stood);
  }
  if (e.held && e.patient && !e.lift && e.gurney.visible) onCot(world, e);
  offPatient(world, e);
  if (!go) roundPeople(world, e);
  // Nobody walks through the stretcher (Eric, Dec 23: "why is the medic in the bed").
  if (e.gurney.visible)
    e.medics.forEach((m, i) => {
      if (m.gone || m.seat || m.busy || (i === 1 && e.grip)) return;
      if (m.act !== 'walk' && m.act !== 'stand' && m.act !== 'drip') return;
      besideGurney(world, m, e.gurney);
      // On top of their own walking it would be a leap.
      const [dx, dz] = [m.pos.x - were[i]!.x, m.pos.z - were[i]!.z];
      const over = Math.hypot(dx, dz) / (QUICK_STEP * DT);
      if (over > 1 && !m.hop) m.pos = { x: were[i]!.x + dx / over, y: 0, z: were[i]!.z + dz / over };
      // No room to get out of its way: he waits rather than walk on into it.
      if (i === 0 && stood && cotDepth(m.pos, e.gurney) > Math.max(0, cotDepth(stood, e.gurney)))
        Object.assign(m.pos, stood);
      collideCars(world, m.pos, 0.2);
    });
}

/**
 * Seconds the stretcher waits for the other medic to get out from in front of it. Shuffling back and forth
 * counts as getting somewhere, so looks alone never ran out: they stood there for good between two posts.
 */
const WAIT_PAST_S = 12;

/** Round whoever is standing in the way, not through them. The patient is theirs to get close to. */
const PASSING = 0.45;
function roundPeople(world: World, e: EmsCall): void {
  const people = onFoot(world).filter((p) => p.kind !== 'medic');
  const patient = e.patient && patientPos(world, e.patient);
  for (const m of e.medics) {
    if (m.gone || m.seat || m.up || m.down || m.busy) continue;
    for (const p of people) if (p.pos !== patient) stepRound(world, m.pos, p.pos, PASSING);
  }
}

/** Beside whoever is on the ground, never on top of them: sent somewhere they could not get to, they were. */
const BESIDE = 0.5;
function offPatient(world: World, e: EmsCall): void {
  if (e.held || !e.patient || (e.phase !== 'treat' && e.phase !== 'approach') || !lying(world, e.patient))
    return;
  const p = patientPos(world, e.patient);
  for (const m of e.medics) {
    if (m.gone || m.seat || m.up || m.down || m.busy) continue;
    const d = dist2d(m.pos, p);
    if (d >= BESIDE) continue;
    const yaw = d > 0.01 ? towards(p, m.pos) : e.gurney.yaw;
    const by = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI].map((r) => ahead(p, yaw + r, BESIDE + 0.05));
    const to = by.find((q) => standable(world, q) && world.cars.every((c) => clearance(c, q) > 0.2));
    if (!to) continue;
    const far = dist2d(m.pos, to);
    const k = Math.min(1, (2 * DT) / Math.max(far, 0.001));
    m.pos.x += (to.x - m.pos.x) * k;
    m.pos.z += (to.z - m.pos.z) * k;
  }
}

/** Whoever is on the stretcher goes where it goes. */
function onCot(world: World, e: EmsCall): void {
  const g = e.gurney;
  const a = g.tilt ?? 0;
  if (!a) return layOn(world, e.patient!, g.pos, g.up + g.deck, wrapAngle(g.yaw + Math.PI), ON_COT);
  // Stood up with it: turned about its foot wheels, belts and all.
  const pose = ON_COT.slice();
  pose[1]! += a;
  const r = g.deck + hipHeight(ON_COT[0]!) * BODY_SCALE;
  const at = ahead(g.pos, g.yaw, (0.22 - r) * Math.sin(a));
  const up = cotLift(g.deck, a) + r * Math.cos(a) - hipHeight(ON_COT[0]!) * BODY_SCALE;
  layOn(world, e.patient!, at, up, wrapAngle(g.yaw + Math.PI), pose);
}

function setPhase(world: World, e: EmsCall, phase: EmsCall['phase'], part = 0): void {
  e.phase = phase;
  e.since = world.t;
  e.part = part;
  e.partAt = world.t;
}

// ---------------------------------------------------------------- arriving

/** The road in for the ambulance. A backup car still driving up counts as parked where it is going to stop. */
function planIn(world: World, target: Vec3): Lane | null {
  const car = world.cars.find((c) => c.id === BACKUP_CAR);
  const stop = world.officers.find((o) => o.ai?.phase === 'driving')?.ai?.stop;
  const at = car?.pos;
  if (car && stop) car.pos = { ...stop };
  const lane = planLane(world, target, AMBULANCE_HALF) ?? planLane(world, undefined, AMBULANCE_HALF);
  if (car && at) car.pos = at;
  return lane;
}

function arrive(world: World, e: EmsCall): void {
  if (world.mission.ended) return;
  const target = patientPos(world, pickPatient(world, e.seen));
  // Pull up as near the patient as a straight run allows (playtest: the crew parked 20 m off and
  // took ages on foot); else behind your car, like backup.
  if (e.lane === undefined) e.lane = planIn(world, target);
  const travel = e.lane ? e.lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
  if (world.t < e.dueAt - travel) return;
  // Sent with the first shot, before anybody was hurt or backup had parked: looked at again as it sets off.
  if (e.lane && world.t - e.calledAt > 1) e.lane = planIn(world, target) ?? e.lane;
  const lane = e.lane;
  // One an officer drove off in keeps its place in the world, under another name.
  const old = world.cars.find((c) => c.id === AMBULANCE);
  if (old) old.id = `${AMBULANCE}:${Math.round(e.calledAt * 30)}`;
  if (lane) {
    const car = newCar(AMBULANCE, lane.start, lane.yaw, false);
    car.ambulance = true;
    car.crewed = true;
    car.half = { ...AMBULANCE_HALF };
    car.lights = true;
    car.siren = true;
    car.color = 0xeeeeea;
    world.cars.push(car);
    e.medics = [newMedic(car.pos, car.yaw), newMedic(car.pos, car.yaw)];
    seat(world, car, e.medics[0]!, 'side');
    seat(world, car, e.medics[1]!, 'wheel');
    for (const m of e.medics) {
      delete m.hop;
      ride(world, car, m);
    }
    setPhase(world, e, 'driving');
    return;
  }
  // No road to the door: the crew walks in from the way into the building, pushing the stretcher.
  const at = walkInPoint(world, target);
  e.base = { ...at };
  // Facing the way they are going, with room in front for the stretcher.
  const first = findPath(world.level, at, target)?.find((p) => dist2d(at, p) > 0.8) ?? target;
  const go = towards(at, first);
  const turns = Array.from({ length: 17 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8));
  const yaw = go + (turns.find((r) => cotFits(world, ahead(at, go + r, GURNEY_REACH), go + r)) ?? 0);
  e.medics = [newMedic(sideStep(at, yaw, 0.8), yaw), newMedic(at, yaw)];
  e.gurney = { pos: ahead(at, yaw, GURNEY_REACH), yaw, visible: true, up: 0, deck: DECK_HIGH };
  e.grip = true;
  e.out = true;
  onScene(world, e);
}

function drive(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const lane = e.lane;
  if (!car || !lane) {
    setPhase(world, e, 'gone');
    return;
  }
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const left = (lane.stop.x - car.pos.x) * fx + (lane.stop.z - car.pos.z) * fz;
  // Anyone who walks into the road ahead: it brakes and waits for them, like any other car.
  const body = clearOfBodies(world, car, 1) - 0.6;
  const room = Math.min(left, body, clearOfPeople(world, car, 1) - 1);
  const want = room > 0.3 ? Math.min(DRIVE_SPEED, Math.sqrt(2 * BRAKE_DECEL * room)) : 0;
  let throttle = Math.max(-1, Math.min(1, (want - car.speed) * 0.7));
  if (want === 0 && car.speed > 0.2) throttle = -1;
  const stopped = (Math.min(left, body) <= 0.3 && Math.abs(car.speed) < 0.3) || world.t - e.since > 25;
  car.input = { throttle: stopped ? 0 : throttle, steer: 0 };
  if (!stopped) return;
  car.siren = false;
  car.speed = 0;
  delete car.crewed;
  e.base = carPoint(car, { x: 0, z: AT_BACK });
  getOut(world, car, e.medics[0]!, -1);
  getOut(world, car, e.medics[1]!, 1);
  onScene(world, e);
}

function onScene(world: World, e: EmsCall): void {
  e.medics[0]!.bag = true;
  world.events.push({ t: world.t, type: 'emsArrived' });
  const who = pickPatient(world, e.seen) ?? 'driver';
  medicSay(world, aboutPerson(world.rng.pick(ARRIVE), sexOf(world, who)));
  setPhase(world, e, 'approach');
}

// ---------------------------------------------------------------- going over

/** Medic 1, until there is something else for them to do: the stretcher out, and hold of it. */
function fetch(world: World, e: EmsCall, car: Vehicle | undefined): boolean {
  const b = e.medics[1]!;
  // (Left where it is, when there was no getting by it.)
  if (e.out) return !!e.squeezed || takeGurney(world, e, b);
  // Somebody has driven off in it with the stretcher inside.
  if (!car || isMoving(car)) return false;
  if (!unload(world, e, car, b)) return false;
  e.out = true;
  return true;
}

function approach(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const [a, b] = e.medics as [Medic, Medic];
  noticeTheft(world, e, car);
  const ready = fetch(world, e, car);
  if (!sceneSafe(world)) {
    // Stand off down the street until the officer has the scene under control.
    if (!e.staged) {
      e.staged = true;
      radio(world, `Unit 12, ${MEDIC_NAME} is staging nearby. Advise when the scene is secure.`);
    }
    const p = patientPos(world, e.patient ?? pickPatient(world, e.seen));
    e.plannedAt ??= { ...p };
    const from = e.plannedAt;
    const far = dist2d(e.base, from) > 12 ? e.base : ahead(from, towards(from, e.base), 12);
    goTo(world, a, sideStep(far, towards(far, from), 1.1), towards(far, from));
    if (ready) goTo(world, b, far, towards(far, from));
    return;
  }
  if (e.staged) {
    e.staged = false;
    e.plannedAt = null;
    e.since = world.t;
    medicSay(world, 'Okay, we are coming in.');
  }
  e.patient ??= pickPatient(world, e.seen) ?? (world.opts.patrol ? null : 'driver');
  // Called out on patrol, and nobody is hurt (any more).
  if (!e.patient) {
    if (!e.seen.length) medicSay(world, 'Walking it off. Okay. Less paperwork.');
    onward(world, e);
    return;
  }
  // Up again before anybody got to them, or never standing still: they are not chased round the block.
  if ((e.out || e.part === 0) && (upAgain(world, e.patient) || world.t - e.since > 90)) {
    if (!e.seen.length) medicSay(world, 'Walking it off. Okay. Less paperwork.');
    onward(world, e);
    return;
  }
  const p = patientPos(world, e.patient);
  if (!e.plan || !e.plannedAt || dist2d(e.plannedAt, p) > 0.4) {
    e.plannedAt = { ...p };
    e.plan = stations(world, e);
  }
  const there = goTo(world, a, e.plan.treat, e.plan.treatFace, 40);
  if (ready && e.squeezed) goTo(world, b, ahead(e.plan.treat, e.plan.head, -0.75), e.plan.treatFace, 40);
  else if (ready) goTo(world, b, e.plan.push, e.plan.gurneyYaw, 40);
  // A locked door in the way: they wait for the officer to open it.
  const locked = world.doors.findIndex(
    (st, i) => st.locked && e.medics.some((m) => doorDistance(world, i, m.pos) < 1.2),
  );
  if (locked >= 0) {
    for (const m of e.medics) if (m.goal) m.goal.at = world.t;
    if (!e.knocked) {
      e.knocked = true;
      medicSay(world, "Door's locked, officer. Can you get it open?");
    }
    return;
  }
  if (!there) return;
  // Pinned beside the stretcher in a narrow hallway: it is left there, and in they go. (Sent with every shot now,
  // they came to more hallways, and looked people over from four metres off. Dec 26.)
  if (dist2d(a.pos, e.plan.treat) > 1 && (e.squeezed ?? 0) < 2 && e.out) {
    e.squeezed = (e.squeezed ?? 0) + 1;
    e.grip = false;
    delete a.goal;
    return;
  }
  // The first one there starts: the stretcher can catch up.
  delete e.squeezed;
  setPhaseOnly(world, e, 'treat');
  e.outcome = assess(world, e.patient);
  e.done = [];
  delete e.on;
  [a.todo, b.todo] = carePlan(world, e, e.patient, e.outcome);
  world.events.push({ t: world.t, type: 'emsTreat', patient: e.patient, outcome: e.outcome });
}
/** Like `setPhase`, with medic 1 still in the middle of something at the back of the ambulance. */
function setPhaseOnly(world: World, e: EmsCall, phase: EmsCall['phase']): void {
  e.phase = phase;
  e.since = world.t;
}

/** An officer has got in and driven off with it. */
function noticeTheft(world: World, e: EmsCall, car: Vehicle | undefined): void {
  if (!car || car.seats[0]! < 0 || !isMoving(car) || e.done.includes('theft')) return;
  e.done.push('theft');
  medicSay(world, "Hey! That's our ambulance!");
}

// ---------------------------------------------------------------- treating

/** They got up, or were moved: nobody treats an empty patch of ground. */
const lostThem = (world: World, e: EmsCall): boolean =>
  upAgain(world, e.patient) ||
  // A bystander who was only winded.
  (e.outcome === 'transport' && civOf(world, e.patient) !== undefined && !lying(world, e.patient)) ||
  (!!e.plannedAt && dist2d(e.plannedAt, patientPos(world, e.patient)) > 3);

/** After them, if they are lying somewhere else now; else on to the next. */
function letGo(world: World, e: EmsCall): void {
  if (upAgain(world, e.patient) || !lying(world, e.patient)) {
    onward(world, e);
    return;
  }
  for (const m of e.medics) finishUp(m);
  packUp(e, e.medics[0]!);
  e.plan = null;
  e.plannedAt = null;
  setPhaseOnly(world, e, 'approach');
}

function treat(world: World, e: EmsCall): void {
  const [a, b] = e.medics as [Medic, Medic];
  const car = world.cars.find((c) => c.id === AMBULANCE);
  noticeTheft(world, e, car);
  // (With the stretcher half out of the back, that is seen to first.)
  if (lostThem(world, e)) {
    finishUp(a);
    if (e.out || e.part === 0) letGo(world, e);
    else if (fetch(world, e, car)) letGo(world, e);
    return;
  }
  if (work(world, e, a) && !e.done.includes('treated')) e.done.push('treated');
  // Medic 1 gets the stretcher out first, unless it turns out nobody needs it.
  let idle = false;
  if (e.out || (e.outcome !== 'transport' && e.part === 0) || fetch(world, e, car)) idle = work(world, e, b);
  // The ambulance is gone, stretcher and all: they carry on without.
  else if (world.t - e.since > 45) b.todo = [];
  if (!e.done.includes('treated') || (!idle && b.todo.length)) return;
  if (e.outcome === 'transport' && e.out) {
    setPhase(world, e, 'load');
    return;
  }
  onward(world, e);
}
const finishUp = (m: Medic) => {
  m.todo = [];
  m.busy = false;
};

/** Done with this one. Anybody else? */
function onward(world: World, e: EmsCall): void {
  const car = world.cars.find((c) => c.id === AMBULANCE);
  const [a, b] = e.medics as [Medic, Medic];
  packUp(e, a);
  finishUp(a);
  finishUp(b);
  // An officer who is back on their feet can go down again.
  if (e.patient && !(officerOf(world, e.patient) && upAgain(world, e.patient))) e.seen.push(e.patient);
  const next = e.seen.length < MOST ? pickPatient(world, e.seen) : null;
  if (next && !e.held) {
    e.patient = next;
    e.outcome = null;
    e.plan = null;
    e.plannedAt = null;
    setPhase(world, e, 'approach');
    return;
  }
  setPhase(world, e, 'wheel');
  // The stretcher never came out: straight to their own doors.
  if (car && !e.out && !isMoving(car)) setPhase(world, e, 'board', 3);
}
function packUp(e: EmsCall, a: Medic): void {
  delete e.kit;
  a.bag = true;
}

// ---------------------------------------------------------------- onto the stretcher

/** Nobody on the crew sidesteps faster than this (m/s). */
const QUICK_STEP = 3.6;
/** Seconds: take hold, up, across, down. */
const HOLD_S = 0.8;
const UP_S = 0.75;
const ACROSS_S = 1.0;
const DOWN_S = 0.55;
const HELD_AT = 0.62;

function load(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const [a, b] = e.medics as [Medic, Medic];
  const t = world.t - e.partAt;
  const plan = e.plan!;
  const g = e.gurney;
  const next = () => {
    e.part++;
    e.partAt = world.t;
  };
  switch (e.part) {
    case 0: {
      if (lostThem(world, e)) {
        letGo(world, e);
        return;
      }
      // One at the shoulders, one at the knees: side by side across from the stretcher, or, where there is
      // no room for that, at either end.
      const p = e.plannedAt!;
      const ends = dist2d(plan.treat, g.pos) < dist2d(p, g.pos);
      const spots = ends
        ? [ahead(p, plan.head, 1.15), ahead(p, plan.head, -1.15)]
        : [ahead(plan.treat, plan.head, 0.05), ahead(plan.treat, plan.head, -0.72)];
      const faces = ends ? [plan.head + Math.PI, plan.head] : [plan.treatFace, plan.treatFace];
      const set = [a, b].map((m, i) => goTo(world, m, spots[i]!, faces[i]!, 5) && Math.abs(wrapAngle(m.yaw - faces[i]!)) < 0.25); // prettier-ignore
      if (!set.every(Boolean)) return;
      packUp(e, a);
      const from = { ...patientPos(world, e.patient) };
      // Off the ground and straightened out.
      const d = suspectOf(world, e.patient);
      const flat = suspectOf(world, e.patient) ?? civOf(world, e.patient);
      const limp = !!d?.ragdoll || !!world.bodies?.[e.patient!]?.rd;
      if (d) d.ragdoll = null;
      else clearPerson(world, e.patient!);
      e.held = true;
      e.lift = {
        from: { ...from, y: 0 },
        a: { ...a.pos },
        b: { ...b.pos },
        ...(flat && !limp && flat.pose[1]! < 0.4 ? { was: { yaw: flat.yaw, pose: flat.pose.slice() } } : {}),
      };
      medicSay(world, 'On the cot. On three. One, two, three.');
      next();
      return;
    }
    case 1: {
      const l = e.lift!;
      const up = ease((t - HOLD_S) / UP_S);
      const over = ease((t - HOLD_S - UP_S) / ACROSS_S);
      const down = ease((t - HOLD_S - UP_S - ACROSS_S) / DOWN_S);
      const [dx, dz] = [(g.pos.x - l.from.x) * over, (g.pos.z - l.from.z) * over];
      const h = HELD_AT * up + (g.deck - HELD_AT) * down;
      const cot = wrapAngle(g.yaw + Math.PI);
      const held = mix(ON_COT, CARRIED, up * (1 - down));
      // Sat up or lying crooked until now: they are straightened out while the two take hold.
      const set = l.was ? ease(t / HOLD_S) : 1;
      const yaw = l.was ? wrapAngle(l.was.yaw + wrapAngle(cot - l.was.yaw) * set) : cot;
      const pose = l.was && set < 1 ? mix(l.was.pose, held, set) : held;
      layOn(world, e.patient!, { x: l.from.x + dx, y: 0, z: l.from.z + dz }, h, yaw, pose);
      for (const [m, at] of [
        [a, l.a],
        [b, l.b],
      ] as const) {
        m.busy = true;
        doing(world, m, 'lift');
        // To the edge of the stretcher with them, never into it, whichever way round it stands.
        const side = besideCot({ x: at.x + g.pos.x - l.from.x, y: 0, z: at.z + g.pos.z - l.from.z }, g);
        m.pos = { x: at.x + dx + side.x * over, y: 0, z: at.z + dz + side.z * over };
        // Backed up against a wall with them: along it, not into it.
        collide(
          m.pos,
          0.28,
          solidsNearPoint(geometryNow(world).solids, m.pos.x, m.pos.z, 0.4),
          world.level.bounds,
        );
        settle(m, liftPose(up), 14);
      }
      if (t < HOLD_S + UP_S + ACROSS_S + DOWN_S + 0.1) return;
      e.lift = null;
      a.busy = b.busy = false;
      doing(world, a, 'strap');
      next();
      return;
    }
    default: {
      // Straps; and round to the handles to pump it up to pushing height.
      if (!takeGurney(world, e, b)) return;
      if (e.part === 2) {
        doing(world, b, 'lower');
        next();
        return;
      }
      g.deck = DECK_LOW + (DECK_HIGH - DECK_LOW) * ease((t - 0.25) / 0.7);
      if (t < 1.1) return;
      doing(world, b, 'push');
      e.seen.push(e.patient!);
      void car;
      setPhase(world, e, 'wheel');
    }
  }
}

// ---------------------------------------------------------------- and away

/** Back to the ambulance (or out the way they came), with or without somebody. */
function wheel(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const [a, b] = e.medics as [Medic, Medic];
  noticeTheft(world, e, car);
  // Wherever it is by now.
  if (car && !isMoving(car)) e.base = carPoint(car, { x: 0, z: AT_BACK });
  const has = e.out ? takeGurney(world, e, b) : true;
  if (e.done.includes('back')) {
    // At the doors with them: out of the way of whoever has the stretcher.
  } else if (e.held) {
    doing(world, a, 'drip');
    alongside(world, e, a, b);
  } else if (car) goTo(world, a, carPoint(car, { x: -1.75, z: 1.3 }), car.yaw);
  else alongside(world, e, a, b);
  if (!has) return;
  const there = goTo(world, b, e.base, car ? car.yaw : null, 45);
  if (car && isMoving(car)) return;
  if (car && dist2d(b.pos, e.base) > 1.5) {
    // Something in the way of the last few steps: near enough. Any further off, they give up on it.
    if (world.t - e.since < 90) {
      // Got stuck on the way and stopped there: another go at it, rather than stand about with them.
      if (there && b.goal && world.t - b.goal.moved.t > 2) delete b.goal;
      return;
    }
    if (dist2d(b.pos, e.base) > 6) giveUp(world, e);
    if (e.onFoot) return;
  }
  if (!there || Math.abs(wrapAngle(b.yaw - (b.face ?? b.yaw))) > 0.12) return;
  if (!car) {
    setPhase(world, e, 'board');
    return;
  }
  if (!e.done.includes('back')) e.done.push('back');
  // Without the stretcher ever having come out there is nothing to put away.
  // The other one waits beside the stretcher, on the side they came up on.
  const left = (a.pos.x - car.pos.x) * Math.cos(car.yaw) - (a.pos.z - car.pos.z) * Math.sin(car.yaw) > 0;
  if (e.held && !goTo(world, a, carPoint(car, { ...ASIDE, x: left ? ASIDE.x : -ASIDE.x }), car.yaw, 3))
    return;
  setPhase(world, e, 'board');
  if (!e.out) e.part = 3;
}

/** Those who walked in walk out again with him: all the way to the door, not to where they were first seen. */
function walkOff(world: World, e: EmsCall): void {
  if (world.t - e.since < 0.6) return;
  // From an ambulance that isn't there any more, it is the way they would have come without one.
  const out = e.onFoot ? e.base : walkInPoint(world);
  const [a, b] = e.medics as [Medic, Medic];
  // Held up on the way (by each other, in a narrow hall), they have another go at it.
  const late = world.t - e.since > 45;
  // With nobody to be held up by, as near as they can get is near enough: they tried for 45 s from 1.7 m away.
  const alone = e.medics.some((m) => m.gone || m.seat);
  const there = (m: Medic) => {
    if (!goTo(world, m, out, null, 40)) return late;
    if (dist2d(m.pos, out) > (alone ? 2.5 : 1)) delete m.goal;
    return late || !!m.goal;
  };
  if (!a.gone && !a.seat && there(a)) a.gone = true;
  if (!b.gone && !b.seat && !there(b)) return;
  // Out with the stretcher and whoever is on it first: in a narrow hall the other one can't get past it.
  if (e.gurney.visible) {
    tookThem(world, e);
    e.gurney.visible = false;
    b.gone = true;
  }
  if (!a.gone && !a.seat && !late) return;
  for (const m of e.medics) m.gone = true;
  finish(world, e);
}

/** How long they put up with somebody else driving it about (s). */
const STRAY_S = 20;
/** Keeps an eye on it while they pack up to go. */
function stolen(world: World, e: EmsCall, car: Vehicle): void {
  if (e.phase !== 'wheel' && e.phase !== 'board') return;
  const on = e.medics.find((m) => !m.seat && !m.gone);
  if (on && car.seats[0]! >= 0 && (isMoving(car) || dist2d(car.pos, on.pos) > 15)) e.strayAt ??= world.t;
  else delete e.strayAt;
  const stuck = e.phase === 'board' && e.part >= 3 && world.t - e.partAt > 45;
  if (stuck || (e.strayAt !== undefined && world.t - e.strayAt > STRAY_S)) giveUp(world, e);
}
/** On foot from here, the way they would have come without one. */
function giveUp(world: World, e: EmsCall): void {
  const m = e.medics.find((x) => !x.seat && !x.gone);
  if (!m) return;
  e.onFoot = true;
  // Whoever is sat in it already goes where it goes.
  for (const x of e.medics) {
    if (x.seat) x.gone = true;
    x.busy = false;
  }
  e.base = { ...walkInPoint(world, m.pos) };
  e.done = e.done.filter((x) => x !== 'back');
  setPhase(world, e, e.out && e.gurney.visible ? 'wheel' : 'board');
  radio(world, `All units, ${MEDIC_NAME} reports their ambulance stolen. By police. They are walking.`);
}

function setOff(world: World, e: EmsCall, car: Vehicle): void {
  const took = e.done.includes('took');
  if (took) rollBoom(world, e, car);
  if (car.seats[0]! >= 0) {
    // The officer is driving: it is a car like any other from here, with two people in the back seat of it.
    for (const m of e.medics) m.gone = true;
    finish(world, e);
    return;
  }
  // Nobody gets a lift to the hospital by accident.
  if (car.seats[1]! >= 0) {
    medicSay(world, 'Out, officer. This is not a taxi. A taxi is cheaper.');
    outOf(world, car, 1);
  }
  car.crewed = true;
  car.siren = took;
  // On down the road, or back the way it came in; and over nobody, whichever way that is.
  const [on, back] = [clearOfBodies(world, car, 1), clearOfBodies(world, car, -1)];
  e.part = (on > 45 || on > back) && roadAhead(world, car, 45) >= 45 ? 1 : 0;
  e.phase = 'leaving';
  e.since = world.t;
}

function leave(world: World, e: EmsCall, car: Vehicle | undefined): void {
  if (!car || !e.lane) {
    for (const m of e.medics) m.gone = true;
    finish(world, e);
    return;
  }
  if (world.t - e.since < 1) return;
  // On down the road if it is clear, or back out the way it came: that was clear on the way in.
  const dir = e.part ? 1 : -1;
  const gone = dist2d(car.pos, e.lane.stop);
  const room = Math.min(clearOfPeople(world, car, dir), clearOfBodies(world, car, dir));
  const wait = room < 1 + (car.speed * car.speed) / (2 * BRAKE_DECEL);
  car.input = { throttle: wait ? (Math.abs(car.speed) > 0.2 ? -Math.sign(car.speed) : 0) : dir, steer: 0 };
  const far = e.part ? 44 : e.lane.length - 0.5;
  const been = world.t - e.since;
  if (gone < far && been < 22) return;
  // As far as this road goes, and it still has to blow up: here, then, and not once it is out of the game.
  if (car.fuse) {
    car.fuse.end = true;
    return;
  }
  // Not taken off the road in front of somebody: on it goes while there is road and they can see it, and at
  // the end of the road it stands there until they look away.
  if (been < 45 && !e.again && inSight(world, car.pos, 90)) {
    const stop = 3 + (car.speed * car.speed) / (2 * BRAKE_DECEL);
    if (wait || roadAhead(world, car, stop, dir) >= stop - 1) return;
    car.input.throttle = Math.abs(car.speed) > 0.2 ? -Math.sign(car.speed) : 0;
    if (inSight(world, car.pos, 90, 1)) return;
  }
  world.cars.splice(world.cars.indexOf(car), 1);
  for (const m of e.medics) m.gone = true;
  finish(world, e);
}

/**
 * Out of an ambulance that has just blown up, one at each of these spots. On foot from here, when they are back
 * on their feet, and the call goes on until they have left.
 */
export function thrownOut(world: World, e: EmsCall, spots: readonly Vec3[]): void {
  e.medics.forEach((m, i) => {
    m.pos = { ...spots[i]!, y: 0 };
    delete m.seat;
    delete m.up;
    delete m.hop;
    delete m.out;
    delete m.door;
    delete m.climbFrom;
    delete m.goal;
    m.path = [];
    m.busy = m.gone = false;
  });
  e.gurney.visible = false;
  e.grip = false;
  e.onFoot = true;
  e.base = { ...walkInPoint(world, spots[0]) };
  setPhase(world, e, 'board');
}

/** Any officer can see something as tall as an ambulance there (`within`: this near to where they look, rad). */
export const inSight = (world: World, p: Vec3, far: number, within = Math.PI): boolean =>
  world.officers.some(
    (o) =>
      o.alive &&
      !o.away &&
      dist2d(o.pos, p) < far &&
      Math.abs(wrapAngle(Math.atan2(o.pos.x - p.x, o.pos.z - p.z) - o.yaw)) < within &&
      [0.8, 2].some((y) => lineOfSight(world, eyeOf(o), { x: p.x, y: p.y + y, z: p.z })),
  );

/** A call starts: an ambulance at work between calls has its patient aboard by the time anyone looks again. */
export function endPatrolEms(world: World): void {
  const e = world.ems;
  if (!e) return;
  if (e.held && e.patient) takeAway(world, e.patient, { ...e.gurney.pos });
  // One that an officer is sitting in is theirs now.
  world.cars = world.cars.filter((c) => c.id !== AMBULANCE || (!c.crewed && c.seats.some((s) => s >= 0)));
  delete world.ems;
}

function finish(world: World, e: EmsCall): void {
  setPhase(world, e, 'gone');
  world.events.push({ t: world.t, type: 'emsLeft' });
  if (e.again) sendOne(world);
}

/** True while the crew has this patient in hand, or has taken them (whatever else moves them leaves them alone). */
export const onGurney = (world: World, id: string): boolean => {
  const e = world.ems;
  return !!e && ((e.held && e.patient === id) || !!e.taken?.includes(id));
};

// ---------------------------------------------------------------- what the screen gets

const cm = (v: number) => Math.round(v * 100) / 100;

export function emsFrame(world: World, e: EmsCall): NonNullable<Frame['ems']> {
  const grip = e.grip;
  return {
    medics: e.medics.flatMap((m, i) => {
      if (m.gone) return [];
      const item = m.down ? undefined : medicHolds(m.act, !!m.bag);
      return [
        {
          i,
          pos: { ...m.pos },
          yaw: m.yaw,
          pose: m.pose.slice(),
          ...(item && !(grip && i === 1) ? { item } : {}),
          ...(m.up ? { up: cm(m.up) } : {}),
          ...(m.down ? { down: true } : {}),
          ...bodyFrame(world, `medic:${i}`),
        },
      ];
    }),
    gurney: e.gurney.visible
      ? { pos: { ...e.gurney.pos }, yaw: e.gurney.yaw, ...(e.gurney.up ? { up: cm(e.gurney.up) } : {}), ...(e.gurney.tilt ? { tilt: cm(e.gurney.tilt) } : {}), deck: cm(e.gurney.deck ?? DECK_HIGH), ...(e.held && !e.lift ? { load: true } : {}) } // prettier-ignore
      : null,
    ...(e.kit ? { kit: { ...e.kit } } : {}),
    ...(e.on ? { on: { ...e.on } } : {}),
    ...(e.covered?.length ? { covered: e.covered.slice() } : {}),
  };
}

// ---------------------------------------------------------------- friendly fire

/** One of them is down: the other one sees to them, and the rest of the call waits. */
function helpPartner(world: World, e: EmsCall, car: Vehicle | undefined): void {
  rollOut(e, car);
  if (e.held && e.patient && e.gurney.visible) onCot(world, e);
  const hurt = e.medics.find((m) => m.down && !m.gone);
  const m = e.medics.find((x) => !x.down && !x.gone);
  if (!hurt || !m) return;
  // Halfway out of it already: that first.
  if (hopping(world, m)) return;
  // Straight back out of the ambulance.
  if (car && (m.seat || m.up)) {
    delete m.seat;
    delete m.hop;
    delete m.out;
    delete m.door;
    delete m.climbFrom;
    m.pos = carPoint(car, ASIDE);
  }
  delete m.up;
  m.busy = false;
  // The stretcher stays where it is: still "in hand" afterwards, it jumped to them, ambulance or not.
  e.grip = false;
  const side = ahead(hurt.pos, hurt.yaw + Math.PI / 2, 0.62);
  if (goTo(world, m, side, hurt.yaw - Math.PI / 2, 12)) doing(world, m, 'press');
  animate(world, m, false);
}

const MEDIC_SHOT = [
  "You shot my partner! I'm a paramedic! It says it on my back!",
  "Are you kidding me? We're the AMBULANCE!",
  'Officer, I am filing a complaint, right after I stop the bleeding. Which is mine.',
];

/**
 * Friendly fire on the ambulance crew (playtest, Dec 10: "you should be able to shoot everyone").
 * The medic drops where he stands and the crew stops work for the rest of the call: shooting the
 * people who were saving someone is a real cost, not a free gag. The review counts it as a
 * bystander hit through the `civilianHit` event.
 */
export function shootMedic(
  world: World,
  i: number,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon,
  blow?: Blow,
): void {
  const e = world.ems;
  const m = e?.medics[i];
  if (!e || !m || m.gone) return;
  const dead = blow?.dead ?? dmg >= 60;
  if (m.down) return hitAgain(world, `medic:${i}`, zone, weapon, { blow, by, dead });
  const first = !e.medics.some((x) => x.down);
  const van = m.seat && world.cars.find((c) => c.id === AMBULANCE);
  if (van) {
    // Hit in the cab: it stops, the door opens and they fall out of it.
    const side = m.seat!.x > 0 ? 1 : -1;
    getOut(world, van, m, side);
    // No stepping down for them: they come out limp.
    Object.assign(m, m.out && { pos: { ...m.out.pos }, yaw: m.out.yaw });
    delete m.hop;
    delete m.out;
    delete m.up;
    delete m.door;
    swing(van, side > 0 ? 2 : 3, CAB_OPEN);
    van.speed = 0;
    van.input = { throttle: 0, steer: 0 };
    if (e.phase === 'driving') {
      // This is as far as the ambulance gets: the other one gets out here too.
      const mate = e.medics.find((x) => x !== m);
      if (mate?.seat) getOut(world, van, mate, side === 1 ? -1 : 1);
      delete van.crewed;
      van.siren = false;
      e.base = carPoint(van, { x: 0, z: AT_BACK });
      world.events.push({ t: world.t, type: 'emsArrived' });
      setPhase(world, e, 'approach');
    } else if (e.phase === 'leaving') {
      // They all get back in before it goes: it used to reverse off empty with the other one dragged beside it.
      delete van.crewed;
      delete van.fuse;
      setPhase(world, e, 'board');
      e.part = 3;
    }
  }
  // Knocked down and still in one piece: up again, and back to work.
  const up = getsUp(world, `medic:${i}`, zone, weapon, dead, blow);
  dropPerson(world, `medic:${i}`, FALLS[weapon], { zone, blow, dead, up });
  m.down = true;
  // (Up again, they start over on whatever they had in hand.)
  if (!up) m.todo = [];
  letGoOfAll(world, m);
  m.pose = POSES.down.slice();
  m.blend = POSES.down.slice();
  world.events.push({ t: world.t, type: 'civilianHit', id: `medic:${i}`, zone, dead, by, weapon });
  if (!first || (up && weapon !== 'pistol')) return;
  const other = e.medics.find((x) => !x.down && !x.gone);
  if (other) {
    if (!up) {
      other.path = [];
      other.todo = [];
      delete other.goal;
    }
    medicSay(world, world.rng.pick(MEDIC_SHOT));
  }
  if (by === 'officer')
    radio(world, `All units, ${MEDIC_NAME} reports a crew member shot. By police. Again.`);
}

/**
 * A medic knocked off balance or off their feet has hold of nothing any more: not the stretcher, not the
 * patient, not the back step of the ambulance. Steady again, they start over on what they were doing.
 */
export function letGoOfAll(world: World, m: Medic): void {
  const e = world.ems!;
  const car = world.cars.find((c) => c.id === AMBULANCE);
  // Stepping out of it: they land beside their own door. Up in the back: behind it.
  if (m.up && car && !m.down) m.pos = m.out ? { ...m.out.pos } : carPoint(car, ASIDE);
  delete m.up;
  delete m.hop;
  delete m.out;
  delete m.door;
  delete m.climbFrom;
  delete m.goal;
  m.path = [];
  m.busy = false;
  if (m === e.medics[1]) e.grip = false;
  dropPatient(world, e);
}

/** Shot in the middle of a lift: whoever they were lifting goes down with a bump. */
function dropPatient(world: World, e: EmsCall): void {
  if (!e.lift || !e.patient) return;
  const p = patientPos(world, e.patient);
  layOn(world, e.patient, { x: p.x, y: 0, z: p.z }, 0, wrapAngle(e.gurney.yaw + Math.PI), ON_COT);
  e.lift = null;
  e.held = false;
  // From the top, if they both get up again.
  e.plannedAt = { ...p };
  e.part = 0;
}
