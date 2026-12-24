import { FALLS, clearPerson, dropPerson, hitAgain, type Blow } from './bodies';
import { aboutPerson, dist2d, wrapAngle, type Vec3, type Zone } from '@ci/shared';
import { POSES } from './skeleton';
import { tasedNow, tasedPose } from './tased';
import { planLane, walkInPoint, type Lane } from './backup';
import { doorDistance } from './doors';
import {
  ahead,
  animate,
  besideGurney,
  ARRIVE,
  GURNEY_REACH,
  MEDIC_POSES,
  newMedic,
  routeTo,
  sideStep,
  towards,
  TREAT,
  type Medic,
} from './emsCrew';
import { civOf, lying, patientPos, pickPatient, sceneSafe, sexOf, stations } from './emsPatient';
import { radio } from './mission';
import { CAR_HALF, carPoint, clearOfPeople, newCar } from './vehicle';
import type { Vehicle, World } from './types';
import { say } from './dialogue/floor';

/**
 * E.M.S.: calling for it on the radio (or starting first aid, which asks for it) sends an
 * ambulance. It drives up with its lights on (or, where no car fits, its two medics walk in
 * pushing the gurney), waits back until the scene is safe, and then the medics see to whoever
 * needs it most: they patch him up, bring an overdose round, call it on a dead man, or put him on
 * the gurney, roll him to the ambulance and drive off with him.
 *
 * Like backup, it is worked out inside the tick from the world alone, so every co-op player sees
 * the same crew. While the patient is on the gurney the suspect (or bystander) code leaves him be.
 */

export { MEDIC_POSES, type Medic } from './emsCrew';
export { sceneSafe } from './emsPatient';

export const MEDIC_NAME = 'Medic 7';
/** Id of the ambulance in `world.cars`. */
export const AMBULANCE = 'ambulance';
/** Seconds from the radio call to the ambulance pulling up. */
export const EMS_ETA = 25;
/** Where the patient's body sits on the gurney (the root of his skeleton). */
export const GURNEY_Y = 0.74;
const DRIVE_SPEED = 11;
const BRAKE_DECEL = 5;
const TREAT_S = 6;
const LOAD_S = 1.8;
const SLIDE_S = 1.4;
/** Out of sight: where the patient is kept once he is in the ambulance. */
const HIDDEN_Y = -20;

export type EmsOutcome = 'transport' | 'release' | 'narcan' | 'dead' | 'fine';

export type EmsCall = {
  calledAt: number;
  dueAt: number;
  phase: 'enRoute' | 'driving' | 'approach' | 'treat' | 'load' | 'wheel' | 'board' | 'leaving' | 'gone';
  /** When the current phase began. */
  since: number;
  /** The road in, worked out once (null: the crew walks in). Missing until planned. */
  lane?: Lane | null;
  medics: Medic[];
  gurney: { pos: Vec3; yaw: number; visible: boolean };
  /** Who they came for: 'driver' (the main suspect) or a civilian's id. Null until they look. */
  patient: string | null;
  outcome: EmsOutcome | null;
  /** The patient is on the gurney: the sim moves him with it and nothing else does. */
  held: boolean;
  /** Where the crew goes back to: the back of the ambulance, or the way they walked in. */
  base: Vec3;
  /** Waiting back for the scene to be made safe (and told dispatch so). */
  staged: boolean;
  /** Where the patient was when they planned their way to him. */
  plannedAt: Vec3 | null;
  /** Patient's position when they began lifting him. */
  liftFrom: Vec3 | null;
  /** Gurney heading once it's beside the patient. */
  gurneyYaw: number;
  /** Told the officer the door is locked. */
  knocked: boolean;
};

/** The radio call: send an ambulance (or say it's already coming). */
export function requestEms(world: World): void {
  const e = world.ems;
  if (e) {
    if (e.phase === 'enRoute' || e.phase === 'driving') {
      const left = Math.max(5, Math.round((e.dueAt - world.t) / 5) * 5);
      radio(world, `Copy, Unit 12. ${MEDIC_NAME} is still en route, about ${left} seconds out.`);
    } else if (e.phase === 'leaving' || e.phase === 'gone')
      radio(world, `Copy, Unit 12. ${MEDIC_NAME} has cleared. Starting another unit.`);
    else radio(world, `Unit 12, ${MEDIC_NAME} is on scene with you.`);
    if (e.phase !== 'leaving' && e.phase !== 'gone') return;
  }
  world.ems = {
    calledAt: world.t,
    dueAt: world.t + EMS_ETA,
    phase: 'enRoute',
    since: world.t,
    medics: [],
    gurney: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, visible: false },
    patient: null,
    outcome: null,
    held: false,
    base: { x: 0, y: 0, z: 0 },
    staged: false,
    plannedAt: null,
    liftFrom: null,
    gurneyYaw: 0,
    knocked: false,
  };
  if (!e) radio(world, `Copy, Unit 12. ${MEDIC_NAME} is en route to you, about forty-five seconds out.`);
}

/** One tick of the ambulance and its crew. */
export function updateEms(world: World): void {
  const e = world.ems;
  for (const m of e?.medics ?? [])
    if (m.tased) m.pose = m.blend = tasedPose(m.tased.from ?? POSES.idle, world.t - m.tased.at, m.tased.back);
  if (!e || e.phase === 'gone' || e.medics.some((m) => m.down)) return;
  const car = world.cars.find((c) => c.id === AMBULANCE);
  switch (e.phase) {
    case 'enRoute':
      arrive(world, e);
      break;
    case 'driving':
      drive(world, e, car);
      break;
    case 'approach':
      approach(world, e);
      break;
    case 'treat':
      treat(world, e);
      break;
    case 'load':
      load(world, e);
      break;
    case 'wheel':
      wheel(world, e, car);
      break;
    case 'board':
      board(world, e, car);
      break;
    case 'leaving':
      leave(world, e, car);
      break;
  }
  for (const m of e.medics) if (!m.gone && !m.down) animate(world, m);
  carry(world, e);
  const lead = e.medics[0];
  if (lead && !lead.gone && e.gurney.visible && (lead.act === 'walk' || lead.act === 'stand'))
    besideGurney(world, lead, e.gurney);
}

// ---------------------------------------------------------------- arriving

function setPhase(world: World, e: EmsCall, phase: EmsCall['phase']): void {
  e.phase = phase;
  e.since = world.t;
}

function arrive(world: World, e: EmsCall): void {
  if (world.mission.ended) return;
  // Pull up as near the patient as a straight run allows (playtest: the crew parked 20 m off and
  // took ages on foot); else behind your car, like backup.
  if (e.lane === undefined)
    e.lane = planLane(world, patientPos(world, pickPatient(world))) ?? planLane(world);
  const lane = e.lane;
  const travel = lane ? lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
  if (world.t < e.dueAt - travel) return;
  if (lane) {
    const car = newCar(AMBULANCE, lane.start, lane.yaw, false);
    car.ambulance = true;
    car.lights = true;
    car.siren = true;
    car.color = 0xeeeeea;
    world.cars.push(car);
    setPhase(world, e, 'driving');
    return;
  }
  // No road to the door: the crew walks in from the way into the building, pushing the gurney.
  const target = patientPos(world, pickPatient(world));
  const at = walkInPoint(world, target);
  e.base = { ...at };
  const yaw = towards(at, target);
  e.medics = [newMedic(sideStep(at, yaw, 0.7), yaw), newMedic(at, yaw)];
  e.medics[1]!.act = 'push';
  e.gurney.visible = true;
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
  const room = Math.min(left, clearOfPeople(world, car, 1) - 1);
  const want = room > 0.3 ? Math.min(DRIVE_SPEED, Math.sqrt(2 * BRAKE_DECEL * room)) : 0;
  let throttle = Math.max(-1, Math.min(1, (want - car.speed) * 0.7));
  if (want === 0 && car.speed > 0.2) throttle = -1;
  const stopped = (left <= 0.3 && Math.abs(car.speed) < 0.3) || world.t - e.since > 25;
  car.input = { throttle: stopped ? 0 : throttle, steer: 0 };
  if (!stopped) return;
  car.siren = false;
  car.speed = 0;
  // The driver gets out his door (the car's left, +x); his partner pulls the gurney out the back.
  e.base = carPoint(car, { x: 0.3, z: -(CAR_HALF.z + GURNEY_REACH + 0.75) });
  e.medics = [newMedic(carPoint(car, { x: 1.45, z: 0.9 }), car.yaw), newMedic(e.base, car.yaw)];
  e.medics[1]!.act = 'push';
  e.gurney.visible = true;
  onScene(world, e);
}

function onScene(world: World, e: EmsCall): void {
  world.events.push({ t: world.t, type: 'emsArrived' });
  medicSay(world, aboutPerson(world.rng.pick(ARRIVE), sexOf(world, pickPatient(world))));
  setPhase(world, e, 'approach');
}

// ---------------------------------------------------------------- walking in

function approach(world: World, e: EmsCall): void {
  const [a, b] = e.medics as [Medic, Medic];
  if (!sceneSafe(world)) {
    // Stand off down the street until the officer has the scene under control.
    if (!e.staged) {
      e.staged = true;
      e.plannedAt = null;
      radio(world, `Unit 12, ${MEDIC_NAME} is staging nearby. Advise when the scene is secure.`);
      const p = patientPos(world, pickPatient(world));
      const far = dist2d(e.base, p) > 12 ? e.base : ahead(p, towards(p, e.base), 12);
      routeTo(world, a, sideStep(far, towards(far, p), 0.8), null);
      routeTo(world, b, far, null);
    }
    return;
  }
  if (e.staged) {
    e.staged = false;
    medicSay(world, 'Okay, we are coming in.');
  }
  if (!e.patient) e.patient = pickPatient(world);
  const p = patientPos(world, e.patient);
  if (!e.plannedAt || dist2d(e.plannedAt, p) > 1.2) {
    e.plannedAt = { ...p };
    e.since = world.t;
    const s = stations(world, e);
    e.gurneyYaw = s.gurneyYaw;
    routeTo(world, a, s.treat, s.treatFace);
    routeTo(world, b, s.push, s.gurneyYaw);
  }
  // A locked door in the way: they wait for the officer to open it.
  const locked = world.doors.findIndex(
    (st, i) => st.locked && e.medics.some((m) => doorDistance(world, i, m.pos) < 1.2),
  );
  if (locked >= 0) {
    e.since = world.t;
    if (!e.knocked) {
      e.knocked = true;
      medicSay(world, "Door's locked, officer. Can you get it open?");
    }
    return;
  }
  // Can't get any closer (a wall, a car in the way): they work from where they are.
  if ((a.path.length || b.path.length) && world.t - e.since < 40) return;
  a.path = [];
  b.path = [];
  setPhase(world, e, 'treat');
  e.outcome = assess(world, e);
  a.act = e.outcome === 'narcan' || !lying(world, e.patient) ? 'treat' : 'kneel';
  world.events.push({ t: world.t, type: 'emsTreat', patient: e.patient, outcome: e.outcome });
  medicSay(world, aboutPerson(world.rng.pick(TREAT[e.outcome]), sexOf(world, e.patient ?? 'driver')));
}

/** What the crew makes of him, and the first-aid part of it. */
function assess(world: World, e: EmsCall): EmsOutcome {
  const c = civOf(world, e.patient);
  if (c) {
    if (c.hp <= 0) return 'dead';
    return c.state === 'down' ? 'transport' : 'release';
  }
  const d = world.driver;
  if (d.hp <= 0) return 'dead';
  if (d.state === 'in_car') {
    if (d.slump !== 'overdose') return 'fine';
    if (d.reviveAt <= 0) d.reviveAt = world.t + 3;
    return 'narcan';
  }
  const hurt = d.wounded || d.hp < 100 || !!world.incident.roles.driver.startsDown || d.slump === 'overdose';
  return hurt ? 'transport' : 'fine';
}

// ---------------------------------------------------------------- treating and loading

function treat(world: World, e: EmsCall): void {
  if (world.t - e.since < TREAT_S) return;
  const [a, b] = e.medics as [Medic, Medic];
  // Only winded, and back on their feet while the crew was still looking: nobody to carry.
  const up = civOf(world, e.patient);
  if (e.outcome === 'transport' && up && up.state !== 'down') e.outcome = 'release';
  if (e.outcome === 'transport') {
    setPhase(world, e, 'load');
    // The one at the gurney keeps hold of it; the other turns to him.
    a.act = b.act = 'lift';
    a.face = towards(a.pos, patientPos(world, e.patient));
    e.liftFrom = { ...patientPos(world, e.patient) };
    // Off the ground and straightened out for the gurney.
    const d = world.driver;
    if (!civOf(world, e.patient)) d.ragdoll = null;
    else clearPerson(world, e.patient!);
    e.held = true;
    medicSay(world, 'On the cot. On three. One, two, three.');
    return;
  }
  if (e.outcome === 'release') {
    const c = civOf(world, e.patient);
    if (c && c.state !== 'gone') c.stagger = 0;
  }
  goBack(world, e);
}

function load(world: World, e: EmsCall): void {
  if (world.t - e.since < LOAD_S) return;
  e.liftFrom = null;
  goBack(world, e);
}

/** Back to the ambulance (or out the way they came), with or without him. */
function goBack(world: World, e: EmsCall): void {
  const [a, b] = e.medics as [Medic, Medic];
  const car = world.cars.find((c) => c.id === AMBULANCE);
  setPhase(world, e, 'wheel');
  b.act = 'push';
  a.act = 'walk';
  routeTo(world, b, e.base, null);
  routeTo(
    world,
    a,
    car ? carPoint(car, { x: 1.35, z: -(CAR_HALF.z + 1.0) }) : sideStep(e.base, 0, 0.8),
    null,
  );
}

function wheel(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const [a, b] = e.medics as [Medic, Medic];
  if (b.path.length) return;
  if (car) b.face = car.yaw;
  if (Math.abs(wrapAngle(b.yaw - (b.face ?? b.yaw))) > 0.15 && world.t - e.since < 30) return;
  setPhase(world, e, 'board');
  if (car) routeTo(world, a, carPoint(car, { x: 1.45, z: 0.9 }), car.yaw);
  else a.path = [];
}

function board(world: World, e: EmsCall, car: Vehicle | undefined): void {
  const [a, b] = e.medics as [Medic, Medic];
  const k = Math.min(1, (world.t - e.since) / SLIDE_S);
  if (car) {
    // The gurney slides in the back doors; the patient goes with it.
    const from = ahead(b.pos, b.yaw, GURNEY_REACH);
    const to = carPoint(car, { x: 0, z: -0.6 });
    e.gurney.pos = { x: from.x + (to.x - from.x) * k, y: 0, z: from.z + (to.z - from.z) * k };
    e.gurney.yaw = car.yaw;
  }
  if (k < 1) return;
  if (e.gurney.visible) {
    e.gurney.visible = false;
    b.gone = true;
    if (e.held && e.patient) {
      world.events.push({ t: world.t, type: 'emsTransport', patient: e.patient });
      const c = civOf(world, e.patient);
      if (c) c.state = 'gone';
      else world.driver.pos = { ...(car?.pos ?? e.base), y: HIDDEN_Y };
    }
  }
  if (a.path.length && world.t - e.since < 20) return;
  a.gone = true;
  if (!car) {
    finish(world, e);
    return;
  }
  setPhase(world, e, 'leaving');
}

function leave(world: World, e: EmsCall, car: Vehicle | undefined): void {
  if (!car || !e.lane) {
    finish(world, e);
    return;
  }
  if (world.t - e.since < 2) return;
  car.siren = e.outcome === 'transport';
  // Back out the way it came: the road behind it was clear on the way in.
  const back =
    (e.lane.stop.x - car.pos.x) * Math.sin(car.yaw) + (e.lane.stop.z - car.pos.z) * Math.cos(car.yaw);
  const throttle = clearOfPeople(world, car, -1) < 1 + (car.speed * car.speed) / (2 * BRAKE_DECEL) ? 0 : -1;
  car.input = { throttle: car.speed < -0.2 && throttle === 0 ? 1 : throttle, steer: 0 };
  if (back < e.lane.length - 0.5 && world.t - e.since < 22) return;
  world.cars.splice(world.cars.indexOf(car), 1);
  finish(world, e);
}

function finish(world: World, e: EmsCall): void {
  setPhase(world, e, 'gone');
  world.events.push({ t: world.t, type: 'emsLeft' });
}

// ---------------------------------------------------------------- moving and posing

/** The gurney goes where it's pushed; the patient rides on it. */
function carry(world: World, e: EmsCall): void {
  const b = e.medics[1];
  if (b && !b.gone && e.phase !== 'board') {
    e.gurney.pos = ahead(b.pos, b.yaw, GURNEY_REACH);
    e.gurney.yaw = b.yaw;
  }
  if (!e.held || !e.patient) return;
  const c = civOf(world, e.patient);
  if (c?.state === 'gone') return;
  if (!c && world.driver.pos.y === HIDDEN_Y) return;
  const deck = { x: e.gurney.pos.x, y: GURNEY_Y, z: e.gurney.pos.z };
  let pos = deck;
  if (e.phase === 'load' && e.liftFrom) {
    const k = Math.min(1, (world.t - e.since) / (LOAD_S * 0.8));
    const s = k * k * (3 - 2 * k);
    pos = {
      x: e.liftFrom.x + (deck.x - e.liftFrom.x) * s,
      y: GURNEY_Y * s,
      z: e.liftFrom.z + (deck.z - e.liftFrom.z) * s,
    };
  }
  const yaw = e.gurney.yaw;
  if (c) {
    c.pos = pos;
    c.yaw = yaw;
    c.pose = MEDIC_POSES.gurney.slice();
    c.blend = c.pose.slice();
  } else {
    const d = world.driver;
    d.pos = pos;
    d.yaw = yaw;
    d.pose = MEDIC_POSES.gurney.slice();
    d.blend = d.pose.slice();
  }
}

/** True while the crew has this patient on the gurney (the suspect or bystander code leaves him alone). */
export const onGurney = (world: World, id: string): boolean => !!world.ems?.held && world.ems.patient === id;

function medicSay(world: World, text: string): void {
  say(world, { type: 'speak', who: 'medic', text });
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
  weapon: 'pistol' | 'taser' | 'spray' | 'beanbag' | 'car',
  blow?: Blow,
): void {
  const e = world.ems;
  const m = e?.medics[i];
  if (!e || !m || m.gone) return;
  const dead = blow?.dead ?? dmg >= 60;
  if (m.down) return hitAgain(world, `medic:${i}`, zone, weapon, { blow, by, dead });
  const first = !e.medics.some((x) => x.down);
  // Knocked down by a car and still alive: up again, and back to work.
  const up = weapon === 'car' && !dead;
  if (weapon !== 'taser') dropPerson(world, `medic:${i}`, FALLS[weapon], { zone, blow, dead, up });
  m.down = true;
  if (!up) m.path = [];
  if (weapon === 'taser') m.tased = tasedNow(world, m.pos, m.yaw, m.pose);
  else {
    m.pose = POSES.down.slice();
    m.blend = POSES.down.slice();
  }
  world.events.push({ t: world.t, type: 'civilianHit', id: `medic:${i}`, zone, dead, by, weapon });
  if (!first || weapon === 'car') return;
  const other = e.medics.find((x) => !x.down && !x.gone);
  if (other) {
    other.path = [];
    other.act = 'stand';
    medicSay(world, world.rng.pick(MEDIC_SHOT));
  }
  if (by === 'officer')
    radio(world, `All units, ${MEDIC_NAME} reports a crew member shot. By police. Again.`);
}
