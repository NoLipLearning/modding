import { turnedRound } from './turned';
import { lyingPose } from '../tended';
import { burstDoors } from '../doors';
import { runOffTo } from './runOff';
import { slumped } from './slump';
import { drawn, holdsGun, shooterTick } from './shootout';
import { suspectFists, tickDriverFists } from '../fists';
import { bleedOutSeconds } from '../bleed';
import { HUNCH_TURN, legHurt, limpOf, torsoHurt, woundPose } from './woundPose';
import { modReachItem } from '../modifiers';
import { clamp, damp, dist2d, heightAt, lerp, wrapAngle, type Vec3 } from '@ci/shared';
import { pointAt } from '../points';
import { POSES } from '../skeleton';
import { endMission, radio } from '../mission';
import { DT, type DriverState, type World } from '../types';
import { painOf } from './yelps';
import { freshLine } from './lines';
import { moodPose } from '../faces';
import {
  aimedAtDriver,
  chase,
  driverSay,
  dropPhone,
  setState,
  startExit,
  turnForCuffs,
  WALKBACK_STOP,
} from './actions';
import { brawl } from './brawl';
import {
  actedPose,
  BODY_POSES,
  cuffedArms,
  endDoing,
  layBeats,
  runAct,
  seatedArms,
  stageTick,
  turnToTalk,
  tied,
  walkedFor,
} from '../stage';
import { pulledOut } from '../acting';
import { fpvRun } from '../fpv';
import { P } from '../ragdoll/body';
import { drivingAway, seatHeading, stopCarMoving, stopCarYaw } from '../stopCar';
import { startRagdoll, updateRagdollFollow } from '../ragdoll/control';
import { fireTwist, updateJumpOut } from './twists';
import { above, lineOfSight } from '../raycast';
import { onGurney } from '../ems';
import { emsCared } from '../emsPatient';
import {
  afterTase,
  GIVE_UP_LINES,
  goForWeapon,
  rising,
  struggle,
  taseScreams,
  wantsWeapon,
  offTheGround,
} from './struggle';

import { lockedPose, zapped } from '../tased';
import { seedOf, staggerPose, swayTo, twitchPose } from '../unsteady';
import { LIMP_PACE, setOff, strideAmount, strideRate, strideUnder, WALK_FROM } from '../gait';
import { sceneHeld, scenePose, slip, talkedOut } from '../scene';
import { headedOff, wayOut } from './headedOff';
import { temperPose } from './temper';
import { seatLook, seatPose, updateSeated } from './personality';
import { officerConversing } from '../dialogue/floor';
import { lookedAt } from '../dialogue/delivery';
import { tellNow, windingUp, windupOnce, windupReady, windupSeconds } from '../tells';
import { collapseDriver } from '../combat';
import {
  blindQuits,
  blindRun,
  blindTick,
  blindTripped,
  fightOf,
  fleeSpeed,
  winded,
  hurtTick,
  knifeSpeed,
  slyHolding,
  slyWaits,
  walkedThisTick,
} from './fight';

/** Calls where the man with the knife is in his own home, and says so. */
const AT_HOME = new Set(['domestic-3b', 'barricaded-man', 'welfare-check', 'gamer-welfare']);

export type DriverHooks = { fire(world: World): void; stab(world: World): void };

/** What a man says when pepper spray makes him quit (one of the lines it always had). */
const SPRAY_GIVE_UP = '*coughing* Okay! Okay! Stop! I give up!';

/** Pulled out of the car by the arm: from the seat to the ground (seconds). */
export const PULL_S = 1.5;
const smooth = (k: number) => k * k * (3 - 2 * k);

/** States a scripted move may play in. Anything else (a fight, a taser, a run) has the body to itself. */
const ACTS_IN: readonly string[] = ['in_car', 'standing', 'prone', 'cuffed'];

/** How fast he walks when the call's stage sends him somewhere (m/s). */
const STAGE_WALK = 1.25;

/** Knife reach, kept in step with combat's KNIFE.reach. */
const STAB_REACH = 1.25;

/** Someone in cuffs has reached the patrol SUV, or sits in it: its rear door swings open. */
function openRear(world: World): void {
  const car = world.cars.find((c) => c.id === 'unit' && c.suv);
  const door = car && pointAt(world, 'unitDoor');
  if (car && door && (world.driver.loaded || dist2d(world.driver.pos, door) < 2.5))
    car.rear = damp(car.rear ?? 0, REAR_OPEN, 4, DT);
}
const REAR_OPEN = 1.15;

/** The driver's car spots; a call that starts in a car must have them (checked when it starts). */
function spot(world: World, name: 'driverSeat' | 'driverStand' | 'driverDoor' | 'unitSeat'): Vec3 {
  const seatName = world.incident.roles.driver.seat;
  const p = pointAt(world, name === 'driverSeat' && seatName ? seatName : name);
  if (!p) throw new Error(`level ${world.level.id} has no point "${name}"`);
  return p;
}

/**
 * Hit at the wheel or halfway out: the door swings open and he tumbles out of it, limp, like anybody else who
 * is hit. (He used to lie down flat and stiff where he sat, through the floor of the car.) Not from a car that
 * is still rolling. True while he is still slumped in the seat.
 */
function outOfTheSeat(world: World, seat: Vec3): boolean {
  const d = world.driver;
  d.doorAngle = damp(d.doorAngle, -1.05, 9, DT);
  if (world.t < d.fallOut! || stopCarMoving(world)) {
    d.pos = { ...seat };
    return true;
  }
  delete d.fallOut;
  const door = spot(world, 'driverStand');
  const l = dist2d(door, d.pos) || 1;
  const dir = { x: (door.x - d.pos.x) / l, y: 0.1, z: (door.z - d.pos.z) / l };
  startRagdoll(world, d.state === 'tased' ? 'tase' : 'fall', { particle: P.neck, dir, speed: 1.5 });
  return false;
}

const DECAY_EXEMPT: readonly DriverState[] = [
  'in_car',
  'exiting',
  'down',
  'cuffed',
  'prone',
  'tased',
  'struggling',
  'kneeling',
];

/** The most that talking can put off what he is about to do, in seconds. */
const TALK_HOLD = 40;

function checkBeat(world: World): void {
  const d = world.driver;
  const rising = d.compliance > d.lastBeatCompliance;
  d.lastBeatCompliance = d.compliance;
  if (d.beatDone || d.beatAt <= 0) return;
  // A real subject doesn't escalate while the officer is actively talking them down.
  // He also hears a question or a calm word out, and answers it, before he does anything. Lines
  // take as long as they take to say, so talking can hold him longer than a burst of orders can.
  const talking = officerConversing(world);
  if (((world.t - d.lastCmd <= 3 && rising) || talking) && d.beatExt < (talking ? TALK_HOLD : 20)) {
    d.beatAt += DT;
    d.beatExt += DT;
  }
  if (world.t < d.beatAt) return;
  d.beatDone = true;
  // It is all said and he means to come quietly: a hand going into a pocket now has nothing to do with it.
  if (talkedOut(world) && d.intent === 'comply') return;
  const beat = world.incident.beats.find((b) => b.id === 'reach');
  if (!beat) return;
  // Faithfulness rule: the real incident's beat fires only if its preconditions still hold.
  const ok = beat.requires.states.includes(d.state) && d.compliance < beat.requires.maxCompliance;
  if (!ok) {
    world.events.push({ t: world.t, type: 'beatSkipped' });
    return;
  }
  // It has been in his hand all along: there is nothing to reach for.
  if (holdsGun(d)) {
    // There is nothing to reach for: the gun is in his hand already.
    if (d.intent === 'fight') drawn(world, d, world.si);
    return;
  }
  setState(world, 'reaching');
  world.events.push({ t: world.t, type: 'reach' });
  driverSay(world, freshLine(world, 'reach'), true);
}

/** In a shootout, a runner doesn't wait for the officer to walk up: once the guns are out he goes. */
function shootoutRunner(world: World): boolean {
  const d = world.driver;
  return (
    !!world.incident.shootout &&
    d.intent === 'flee' &&
    !d.fledOnce &&
    [world.driver, ...world.extras].some((x) => !!x.shooter)
  );
}

function checkFlee(world: World, dist: number): void {
  const d = world.driver;
  if (sceneHeld(world)) return;
  if (d.intent !== 'flee' || d.fledOnce || d.t < 1 || tied(d)) return;
  if (dist < 3.1 || (shootoutRunner(world) && d.t > 2.5)) {
    // Dec 19: some runners comply first and bolt when the officer's attention drifts or the cuffs come out.
    if (slyWaits(world)) return;
    // Plan 16 N3: he shows he is about to bolt (weight shifts, eyes dart) before he goes.
    if (!windupReady(world, d, 'bolt')) return;
    d.fledOnce = true;
    dropPhone(world);
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
    driverSay(world, painOf(world, 'running', ["Nah, man! I ain't doing this!"])[0]!, true);
  }
}

/**
 * An `onSight` suspect waits (idle, quiet) until he can see the officer; then the beat clock starts.
 * Returns true while he's still waiting.
 */
function waitingForOfficer(world: World, dist: number): boolean {
  const d = world.driver;
  if (!world.incident.roles.driver.onSight || d.beatAt > 0 || d.beatDone) return false;
  // A runner in a shootout doesn't wait to be seen: the gunfire is his cue.
  if (shootoutRunner(world)) return false;
  const o = world.officer;
  if (dist > 12 || !lineOfSight(world, above(world, d.pos, 1.6), above(world, o.pos, 1.6))) return true;
  const beat = world.incident.beats.find((b) => b.id === 'reach');
  d.beatAt = beat ? world.t + world.rng.range(beat.after[0], beat.after[1]) : 1e9;
  driverSay(world, freshLine(world, 'agit'), true);
  return false;
}

/** Muttering to himself: nobody says the same thing over and over, nor what the man next to him keeps saying. */
const MUTTER_AGAIN = 2;
function mutter(world: World, about: 'agit' | 'recording'): void {
  const line = freshLine(world, about);
  let n = 0;
  for (const e of world.events) if (e.type === 'speak' && e.who === 'driver' && e.text === line) n++;
  if (n < MUTTER_AGAIN) driverSay(world, line);
}

/**
 * A call with written scenes: a man muttering across the lot (or through a wall) would hold up the
 * scene that is meant to play out here with someone else, so he keeps it to himself until you're near.
 */
const MUTTER_FAR = 8;
function tooFarToMutter(world: World, dist: number): boolean {
  return !!world.incident.scenes?.length && dist > MUTTER_FAR;
}

export function escape(world: World, car = false): void {
  world.driver.escaped = true;
  world.events.push({ t: world.t, type: 'escaped', ...(car ? { car: true as const } : {}) });
  const extra = world.driver.extra;
  if (extra) {
    // One of several got away: the call goes on with the others.
    radio(
      world,
      `Unit 12, copy, the ${extra.label.toLowerCase().replace(/^the /, '')} got away on foot. Units will keep an eye out.`,
    );
    return;
  }
  radio(
    world,
    car
      ? 'Copy, Twelve. He drove off. I have the plate, units are looking for the car.'
      : (world.incident.roles.driver.escapeRadio ??
          'Unit 12, copy, suspect fled on foot northbound. Units are setting up a perimeter.'),
  );
  endMission(world, 3, 'escaped');
}

const SEED = seedOf('driver');
/**
 * How close he is to falling over as he goes: what the scene says, or a bad leg and a lot of blood gone. Hands
 * in cuffs stay in them, and by himself he keeps a weapon steady and his hands up.
 */
function unsteady(d: World['driver']): number {
  if (d.state === 'cuffed') return 0;
  const asked = d.stage?.walk?.stagger;
  if (asked !== undefined) return asked;
  if (d.bleed <= 0 || d.hp <= 0 || d.gunOut || d.knifeOut) return 0;
  if (d.state === 'armed' || d.state === 'hands_up') return 0;
  if (!legHurt(d, 'L') && !legHurt(d, 'R')) return 0;
  return d.hp < 50 || torsoHurt(d) ? 0.7 : 0.4;
}
/** How much he twitches: what the scene says, or a nervous man losing it. */
function twitchy(d: World['driver']): number {
  if (d.hp <= 0 || d.state === 'tased') return 0;
  if (d.stage?.twitch !== undefined) return d.stage.twitch;
  if (
    d.gunOut ||
    d.knifeOut ||
    d.temper.kind !== 'nervous' ||
    (d.state !== 'standing' && d.state !== 'hands_up')
  )
    return 0;
  return clamp((d.mood.panic - 60) / 60, 0, 0.6);
}

export function updateDriver(world: World, hooks: DriverHooks): void {
  const d = world.driver;
  const o = world.officer;
  const seat = spot(world, 'driverSeat');
  /** The way the car they sit in points. */
  const ahead = stopCarYaw(world);
  const prevT = d.t;
  d.prevPose = d.pose.slice();
  d.prevPos = { ...d.pos };
  d.prevYaw = d.yaw;
  // On the gurney (or in the ambulance): the medics move him now.
  if (onGurney(world, world.si ? `extra${world.si}` : 'driver')) {
    delete d.stride;
    return;
  }
  d.t += DT;
  d.flinch = Math.max(0, d.flinch - DT);
  tickDriverFists(d);
  const dist = dist2d(o.pos, d.pos);
  // They look at whoever spoke to them last.
  const eyes = lookedAt(world).pos;
  const faceYaw = Math.atan2(eyes.x - d.pos.x, eyes.z - d.pos.z);
  const waiting = waitingForOfficer(world, dist);
  let target = POSES.idle;
  let yawT = d.yaw;
  let yawRate = 6;
  let poseRate = 7;
  let staged: ReturnType<typeof stageTick> = null;
  if (!DECAY_EXEMPT.includes(d.state) && world.t - d.lastCmd > 8)
    d.compliance = Math.max(5, d.compliance - 1.0 * DT);

  switch (d.state) {
    case 'in_car':
      target = d.slump ? POSES.slump : POSES.sit;
      d.pos = { ...seat };
      yawT = ahead;
      if (d.slump) {
        slumped(world);
        break;
      }
      // Locked up behind the wheel: he goes nowhere until the cycle is over.
      if (zapped(world, d)) break;
      if (drivingAway(world)) {
        d.yaw = ahead;
        break;
      }
      if (sceneHeld(world)) {
        // He stays put while people are talking, turned to whoever is at the window.
        if (stopCarMoving(world)) d.yaw = ahead;
        else if (dist2d(o.pos, spot(world, 'driverDoor')) < 2.6)
          yawT = ahead + clamp(wrapAngle(faceYaw - ahead), -0.7, 0.7);
      } else if (world.t > d.exitAt) startExit(world);
      else if (world.incident.roles.driver.staysInCar) {
        // Staying put is normal. Turn toward the officer at the window; getting out unasked is a twist.
        const atWindow = dist2d(o.pos, spot(world, 'driverDoor')) < 2.6;
        if (atWindow) yawT = ahead + clamp(wrapAngle(faceYaw - ahead), -0.7, 0.7);
        updateJumpOut(world, atWindow, seat);
        // His personality: greets you at the window, shows tells while you're near, mutters while you're away.
        if (d.state === 'in_car') {
          updateSeated(world, dist2d(o.pos, spot(world, 'driverDoor')), atWindow);
          target = seatPose(d);
          const look = seatLook(d, faceYaw, ahead);
          if (look !== null) yawT = look;
        }
      } else if (dist2d(o.pos, spot(world, 'driverDoor')) < 2.6) {
        // Twist: a staller stays put when you walk up, until the stop is explained or ordered twice.
        if (!world.twists.includes('stall') || world.proc.explained || d.stallOuts >= 2) startExit(world);
        else if (!world.twistsFired.includes('stall')) {
          fireTwist(world, 'stall');
          driverSay(world, freshLine(world, 'stall'), true);
        }
      }
      break;
    case 'exiting': {
      if (d.pulled) {
        d.doorAngle = damp(d.doorAngle, -1.05, 7, DT);
        const at = pointAt(world, 'driverGround') ?? spot(world, 'driverStand');
        const k = smooth(clamp((d.t - 0.35) / (PULL_S - 0.35), 0, 1));
        d.pos = { x: lerp(seat.x, at.x, k), y: lerp(seat.y, 0, k), z: lerp(seat.z, at.z, k) };
        yawT = ahead + Math.PI / 2;
        yawRate = 9;
        poseRate = 16;
        target = pulledOut(d.t / PULL_S);
        if (d.t >= PULL_S) {
          delete d.pulled;
          setState(world, 'standing');
          runAct(world, { who: 'driver', do: 'wristHeld' });
          world.mission.flags.push('pulledOut');
          world.events.push({ t: world.t, type: 'flag', name: 'pulledOut' });
        }
        break;
      }
      target = d.t < 0.6 ? POSES.sit : POSES.idle;
      yawRate = 4;
      d.doorAngle = damp(d.doorAngle, -1.05, 4, DT);
      if (d.t > 0.6) {
        const k = clamp((d.t - 0.6) / 1.2, 0, 1);
        const stand = spot(world, 'driverStand');
        d.pos = { x: lerp(seat.x, stand.x, k), y: lerp(seat.y, 0, k), z: lerp(seat.z, stand.z, k) };
        yawT = k < 0.5 ? ahead + Math.PI / 2 : faceYaw;
      }
      if (d.t > 1.9 && d.givesUp) {
        delete d.givesUp;
        setState(world, 'hands_up');
        turnForCuffs(d);
      } else if (d.t > 1.9) {
        setState(world, 'standing');
        const beat = world.incident.beats.find((b) => b.id === 'reach');
        if (beat && d.beatAt <= 0) d.beatAt = world.t + world.rng.range(beat.after[0], beat.after[1]);
        if (!talkedOut(world)) driverSay(world, freshLine(world, 'agit'), true);
      }
      break;
    }
    case 'standing': {
      // Dec 19: shot and reeling, or blinded by spray: he is busy with that, not the usual routine.
      const walkF = (to: Vec3, speed: number): number => {
        fightOf(world, d).walk = true;
        return chase(world, to, speed);
      };
      const hurt = hurtTick(
        world,
        dist,
        walkF,
        () => suspectFists(world, dist, walkF, 'hurt'),
        { collapse: (h) => collapseDriver(world, h) },
        painOf(world, 'givesUp', GIVE_UP_LINES)[0]!,
      );
      if (hurt) {
        target = hurt.pose;
        yawT = hurt.yaw;
        yawRate = 10;
        poseRate = 12;
        break;
      }
      const blind = blindTick(
        world,
        dist,
        walkF,
        () => suspectFists(world, dist, walkF, 'blind'),
        SPRAY_GIVE_UP,
      );
      if (blind) {
        target = blind.pose;
        yawT = blind.yaw;
        yawRate = 8;
        poseRate = 12;
        break;
      }
      // A fight in progress (bar fight): he's busy with the other man until it's broken up.
      const fight = d.brawl ? brawl(world, dist) : null;
      if (fight) {
        target = fight.pose;
        yawT = fight.yaw;
        yawRate = 10;
        poseRate = 14;
        break;
      }
      // Plan 13 step 9: both hands out for the officer's gun, leaning in.
      if (world.grab && !world.si) {
        target = POSES.aim;
        yawT = faceYaw;
        poseRate = 14;
        break;
      }
      // Plan 13: a fighty, unarmed man who is wound up enough rushes in with the big hook.
      const fists = sceneHeld(world)
        ? null
        : suspectFists(world, dist, (to, speed) => chase(world, to, speed));
      if (fists) {
        endDoing(world, d, true);
        target = fists.pose;
        yawT = fists.yaw;
        yawRate = 10;
        poseRate = 14;
        break;
      }
      // Plan C9: how he stands says how he feels (folded arms, fidgeting, swaying), not arms out.
      // The call's stage may have him busy with something instead: sitting, crouched, holding a glass.
      staged = d.facingAway ? null : stageTick(world, d, STAGE_WALK * (d.sore ? LIMP_PACE : 1), 0.3);
      target = staged?.pose ?? moodPose(d, world.t, aimedAtDriver(world));
      yawT = staged?.yaw ?? faceYaw;
      if (waiting) {
        if (!staged) yawT = d.yaw;
        // Answering them across the parking lot, he still turns round to them.
        if (d.stage?.hears?.says && !d.facingAway && !aimedAtDriver(world)) yawT = turnToTalk(d, yawT);
        break;
      }
      if (!d.facingAway && !aimedAtDriver(world)) yawT = turnToTalk(d, yawT);
      if (aimedAtDriver(world) && world.rng.next() < DT * 0.2) driverSay(world, freshLine(world, 'gunOut'));
      else if (
        world.rng.next() < DT * (d.temper.kind === 'hostile' ? 0.25 : 0.15) &&
        !tooFarToMutter(world, dist) &&
        !talkedOut(world)
      )
        mutter(world, 'agit');
      checkFlee(world, dist);
      if (windingUp(d, 'bolt')) target = POSES.agitated;
      if (slyHolding(d)) target = POSES.handsUp;
      break;
    }
    case 'reaching':
      target = POSES.reach;
      // The hand going for the waistband is the wind-up; the item shows a second later.
      if (prevT === 0) tellNow(world, 'draw', 1.0);
      yawT = ahead - Math.PI / 2;
      if (d.t > 1.0 && !d.gunOut && !d.knifeOut && !d.phoneOut) {
        const item = d.reachGun
          ? 'gun'
          : d.extra?.unarmed || (world.wildcard?.id === 'tough' && !world.si)
            ? 'phone'
            : modReachItem(world.opts.mods, world.seed, world.incident.reachItem[d.intent]);
        if (item === 'gun') d.gunOut = true;
        else if (item === 'knife') d.knifeOut = true;
        else d.phoneOut = true;
        world.events.push({ t: world.t, type: 'reveal', item });
      }
      if (d.t > 1.0) yawT = faceYaw;
      if (d.t > 1.45) {
        if (d.gunOut || d.knifeOut) {
          setState(world, 'armed');
          d.fireCd = d.gunOut ? d.firstShot : 0.5;
        } else {
          setState(world, 'holding');
          driverSay(
            world,
            world.incident.lines?.recording?.[0] ?? "I'm recording this! I'm recording you!",
            true,
          );
        }
      }
      break;
    case 'holding':
      target = POSES.holdPhone;
      yawT = faceYaw;
      if (world.rng.next() < DT * 0.12 && !talkedOut(world)) mutter(world, 'recording');
      checkFlee(world, dist);
      break;
    case 'armed':
      target = POSES.aim;
      yawT = faceYaw;
      yawRate = 9;
      if (!d.gunOut && !d.knifeOut) {
        // Disarmed but still up for it: he goes back for it unless the officer gets there first.
        if (wantsWeapon(world)) goForWeapon(world);
        else setState(world, 'hands_up');
        break;
      }
      // The rest of a burst: the finger is already on it.
      if (d.burst && (!d.gunOut || !o.alive || d.flinch > 0)) delete d.burst;
      else if (d.burst && world.t >= d.burst.at) hooks.fire(world);
      if (d.knifeOut) {
        // Closes in and swings; slower with a leg wound.
        target = POSES.agitated;
        if (prevT < 0.2 && d.t >= 0.2)
          driverSay(
            world,
            AT_HOME.has(world.incident.id) ? 'Get out! Get out of my house!' : 'Get away from me!',
            true,
          );
        if (dist > STAB_REACH * 0.85 && o.alive && d.flinch <= 0) {
          // Plan 16 N3: shoulders drop and he fixes on the officer before he comes at him.
          if (!windupOnce(world, d, 'charge')) break;
          yawT = chase(world, o.pos, d.legHits > 0 ? 1.4 : knifeSpeed(d.t - 0.7, 2.7));
        }
        d.fireCd -= DT;
        if (dist <= STAB_REACH && o.alive && d.flinch <= 0) {
          // The knife goes back before it comes forward.
          if (windupReady(world, d, 'swing', windupSeconds(d), d.fireCd)) {
            hooks.stab(world);
            d.fireCd = world.rng.range(0.9, 1.4);
          } else if (windingUp(d, 'swing')) target = POSES.hookWindR;
        }
        break;
      }
      // Plan 13 step 7: on a shootout call he fights from cover.
      if (world.incident.shootout && d.gunOut) {
        const s = shooterTick(world, faceYaw, hooks.fire);
        if (s) {
          target = s.pose;
          yawT = s.yaw;
          if (s.moved) yawRate = 12;
          break;
        }
        break;
      }
      if (prevT < 0.2 && d.t >= 0.2) driverSay(world, 'Back up! Back up!', true);
      d.fireCd -= DT;
      // Plan 16 N3: the gun comes up and settles on the officer for 0.5 to 1.0 s before it fires.
      if (o.alive && d.flinch <= 0 && windupReady(world, d, 'fire', windupSeconds(d), d.fireCd)) {
        hooks.fire(world);
        const [f0, f1] = world.equipment.suspectPistol.fireInterval;
        d.fireCd = world.rng.range(f0, f1);
      }
      break;
    case 'hands_up':
      target = d.handsBehind ? cuffedArms(POSES.idle) : POSES.handsUp;
      yawT = faceYaw;
      if (d.compliance < 22) setState(world, 'standing');
      else if (d.intent === 'flee' && d.compliance < 60) checkFlee(world, dist);
      break;
    case 'kneeling':
      target = d.hide?.phase === 'down' ? BODY_POSES.crouch : POSES.kneel;
      if (d.handsBehind && !d.hide) target = cuffedArms(target);
      if (d.t > 1.7 && !d.stayKneel) setState(world, 'prone');
      break;
    case 'prone':
      target = d.handsBehind ? cuffedArms(POSES.prone) : POSES.prone;
      poseRate = 5;
      // A ragdolled (tased / tackled / shot) driver never gets back up.
      if (
        !sceneHeld(world) &&
        d.intent === 'flee' &&
        !d.fledOnce &&
        !d.wounded &&
        !d.ragdolled &&
        dist > 5 &&
        d.t > 6
      ) {
        // Plan 16 N3: a glance at the exits before he bolts.
        if (!windupReady(world, d, 'bolt')) break;
        d.fledOnce = true;
        setState(world, 'flee');
        world.events.push({ t: world.t, type: 'flee' });
        driverSay(world, painOf(world, 'running', ["I ain't going back!"])[0]!, true);
      }
      break;
    case 'flee': {
      const drone = fpvRun(world);
      if (drone) {
        target = drone.pose;
        [yawT, yawRate, poseRate] = [drone.yaw, drone.turn, drone.rate];
        break;
      }
      target = POSES.run;
      poseRate = 10;
      // The ride-along's runner gives up after a few metres, out of breath.
      const bolt = world.incident.roles.driver.boltFor;
      if (bolt && !d.extra) {
        d.boltFrom ??= { x: d.pos.x, z: d.pos.z };
        if (Math.hypot(d.pos.x - d.boltFrom.x, d.pos.z - d.boltFrom.z) >= bolt) {
          d.intent = 'comply';
          d.compliance = 100;
          setState(world, 'hands_up');
          driverSay(world, painOf(world, 'givesUp', ["Okay! Okay! I'm out of shape. I'm done."])[0]!, true);
          break;
        }
      }
      const fleeTo = d.extra?.fleeTo ?? world.incident.roles.driver.fleeTo;
      const hideAt = d.hide?.phase === 'run' ? d.hide.at : undefined;
      const goal = hideAt ?? d.dashTo ?? wayOut(world) ?? (fleeTo ? pointAt(world, fleeTo) : runOffTo(world));
      // Dec 19: a runner blinded by spray is slow and veers, and may trip; a healthy one gets going over a second.
      const blindRunner = blindRun(world);
      if (blindRunner.quit) {
        blindQuits(world, SPRAY_GIVE_UP);
        break;
      }
      if (blindRunner.trip) {
        blindTripped(world);
        const ragdoll = startRagdoll(world, 'fall');
        setState(world, 'prone');
        world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll });
        break;
      }
      if (goal && headedOff(world)) {
        // He tries to stop, and his feet don't.
        slip(world);
        break;
      }
      if (goal) {
        const aim = blindRunner.veer
          ? { ...goal, x: goal.x + blindRunner.veer, z: goal.z - blindRunner.veer }
          : goal;
        burstDoors(world, d.pos);
        yawT = chase(world, aim, (d.legHits > 0 ? 2.4 : fleeSpeed(world, 4.4)) * blindRunner.mul);
        if (d.legHits >= 1 && world.rng.next() < DT * 1.5) {
          const ragdoll = startRagdoll(world, 'fall');
          setState(world, 'prone');
          world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll });
        } else if (dist2d(d.pos, goal) < 0.6 && !d.escaped && !d.dashTo && !hideAt) escape(world);
        break;
      }
      const ax = d.pos.x - o.pos.x;
      const az = d.pos.z - o.pos.z;
      const al = Math.hypot(ax, az) || 1;
      let dx = (ax / al) * 0.4 + blindRunner.veer * 0.2;
      let dz = 1;
      const dl = Math.hypot(dx, dz);
      dx /= dl;
      dz /= dl;
      if (d.pos.z < 10.5 && d.pos.x < -3.4) dx = Math.max(dx, 0.3);
      const speed = (d.legHits > 0 ? 2.6 : fleeSpeed(world, 4.9)) * blindRunner.mul;
      d.pos = { x: clamp(d.pos.x + dx * speed * DT, -12, 7.5), y: 0, z: d.pos.z + dz * speed * DT };
      d.pos.y = heightAt(world.level, d.pos.x, d.pos.z);
      yawT = Math.atan2(dx, dz);
      if (d.legHits >= 1 && world.rng.next() < DT * 1.5) {
        const ragdoll = startRagdoll(world, 'fall');
        setState(world, 'prone');
        world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll });
      }
      // Out of road: he is gone at the edge of the map, never past it (even with the officer on his heels).
      const edge = world.level.bounds.maxZ - 3;
      if (d.pos.z > edge) d.pos = { ...d.pos, z: edge };
      if ((dist > 60 || d.pos.z >= edge) && !d.escaped) escape(world);
      break;
    }
    case 'tased':
      // The body itself is a ragdoll (`ragdoll/control.ts`).
      target = d.t < 0.6 ? POSES.tased : POSES.prone;
      poseRate = d.t < 0.6 ? 20 : 9;
      taseScreams(world);
      if (d.t > world.equipment.taser.tasedFor) afterTase(world);
      break;
    case 'struggling':
      // The ragdoll moves him; if he makes it up this tick, the animated body starts on hands and knees.
      target = POSES.crawl;
      struggle(world);
      break;
    case 'rising': {
      const r = rising(world);
      target = r.pose;
      poseRate = r.rate;
      yawT = r.yaw ?? faceYaw;
      yawRate = r.yaw === undefined ? 3 : 9;
      break;
    }
    case 'down':
      target = lyingPose(world, world.si ? `extra${world.si}` : 'driver', d.pos);
      poseRate = 6;
      if (d.stage?.busy) {
        // Found sitting where the call put him (legs asleep, not a fall): he stays that way until he
        // is shot. Nobody walks anywhere from the floor.
        if (d.hp <= 0 || d.ragdoll || d.wounds.some((x) => x > 0) || d.stage.walk) endDoing(world, d, false);
        else if (world.incident.roles.driver.startsDown && d.stage.body !== 'stand') {
          const sat = stageTick(world, d, 0.9, 0.3);
          if (sat) {
            target = sat.pose;
            yawT = sat.yaw;
          }
        }
      }
      if (world.incident.roles.driver.startsDown && !d.aided && dist < 6 && world.rng.next() < DT * 0.08)
        driverSay(world, freshLine(world, 'agit'));
      if (d.hp > 0 && !d.aided && !emsCared(world)) {
        // Shot and down: the aid clock runs at the bleed rate. Found down (a fall, an overdose):
        // the old slow slide.
        if (d.bleed > 0) {
          d.bleedClock += DT / bleedOutSeconds(d.bleed);
          if (d.bleedClock >= 1) d.hp = 0;
        } else d.hp -= DT * (world.incident.roles.driver.startsDown ? 0.2 : 0.8);
        if (d.hp <= 0 && !d.bledOut) {
          d.bledOut = true;
          world.events.push({ t: world.t, type: 'bledOut', after: Math.round(d.t) });
        }
      }
      break;
    case 'cuffed':
      // Cuffed standing up, he stays on his feet until something puts him on the ground.
      if (d.ragdoll || d.wounded) d.onFeet = false;
      target = d.onFeet ? cuffedArms(POSES.idle) : POSES.cuffed;
      openRear(world);
      if (d.ragdoll && (d.loaded || d.stage?.busy) && d.t > 1) offTheGround(world);
      if (d.loaded) {
        // In the back of the patrol car, turned to whoever stands at the open door.
        const back = spot(world, 'unitSeat');
        const car = world.cars.find((c) => c.id === 'unit');
        d.pos = { ...back };
        yawT = (car?.yaw ?? 0) + clamp(wrapAngle(faceYaw - (car?.yaw ?? 0)), -0.9, 0.9);
        target = cuffedArms(POSES.sit);
      } else if (d.stage?.busy && !d.stage.move) {
        // Helped up, walked along, sat down: what the call has them doing, hands behind the back.
        staged = stageTick(world, d, 0.9, 0.3);
        if (staged) {
          target = cuffedArms(staged.pose);
          yawT = staged.yaw;
        }
      }
      break;
  }
  if (d.fallOut !== undefined && outOfTheSeat(world, seat))
    [target, yawT, poseRate] = [POSES.slump, ahead, 14];
  if (d.state === 'in_car' && !d.slump) target = seatedArms(world, d, target);
  if (d.state === 'in_car' && zapped(world, d)) [target, poseRate] = [lockedPose(target), 24];
  // The script has him in the middle of a move (acting.ts), in the seat, on the ground or in cuffs.
  const acted =
    ACTS_IN.includes(d.state) && !d.slump && !d.ragdoll ? actedPose(world, d, seatHeading(world, d)) : null;
  if (acted) {
    target = acted.pose;
    yawT = acted.yaw;
    poseRate = acted.rate;
  }
  if (world.scene?.pose) target = scenePose(world, target) as number[];
  // A hand sliding to the waistband (the draw wind-up) shows whatever he was doing.
  if (windingUp(d, 'draw')) target = POSES.reach;
  if (d.state === 'hands_up' || d.state === 'standing') {
    if (d.facingAway && !waiting) {
      // Back to the officer. Walking back, he backs up to them (slowly, hands where they can be seen).
      yawT = wrapAngle(faceYaw + Math.PI);
      yawRate = 4;
      if (d.walkBack && dist > WALKBACK_STOP) chase(world, o.pos, 0.75);
      else if (d.walkBack) {
        d.walkBack = false;
        d.path = [];
        driverSay(world, "Okay. I'm here.", true);
      }
    }
  } else if (d.state !== 'kneeling' && d.state !== 'prone' && d.state !== 'cuffed') {
    // Reaching, armed, running, down: he has turned to face things again.
    d.facingAway = false;
    d.walkBack = false;
  }
  const turned = turnedRound(world);
  if (turned !== undefined) [yawT, yawRate] = [turned, 9];
  if (d.state !== 'in_car' && d.state !== 'exiting') checkBeat(world);
  if (d.ragdoll) {
    delete d.stride;
    updateRagdollFollow(world);
    return;
  }

  if (tied(d)) d.pos = { ...d.prevPos };
  if (torsoHurt(d)) yawRate *= HUNCH_TURN;
  d.yaw = wrapAngle(d.yaw + wrapAngle(yawT - d.yaw) * (1 - Math.exp(-yawRate * DT)));
  for (let i = 0; i < target.length; i++) d.blend[i] = damp(d.blend[i] ?? 0, target[i] ?? 0, poseRate, DT);
  const out = d.blend.slice();
  // A drunk sways whatever he is doing; the other moods' fidgets would undo a staged pose.
  if ((!staged && !acted) || d.temper.kind === 'drunk') temperPose(world, d, out);
  // Running, charging, pacing, circling, being shoved: whatever moves him, the legs step with it.
  walkedThisTick(d);
  const afoot =
    d.state !== 'in_car' && !tied(d) && (d.blend[0] ?? 0) > 0.75 && Math.abs(d.blend[1] ?? 0) < 0.3;
  const mv = dist2d(d.pos, d.prevPos) / DT;
  const stepping = !!d.stride;
  delete d.stride;
  const loose = unsteady(d);
  if (afoot && mv > WALK_FROM && mv < 12) {
    if (!stepping) d.runPhase = setOff(d.runPhase);
    d.runPhase += DT * strideRate(mv);
    const limp = limpOf(d) || (d.stage?.walk?.limp ? 'L' : '');
    d.stride = {
      phase: d.runPhase,
      amt: strideAmount(mv),
      ...(limp ? { limp } : {}),
      ...(loose ? { loose } : {}),
    };
  }
  if (d.state === 'cuffed') delete d.sway;
  const sway = swayTo(d, d.stride ? loose : 0);
  strideUnder(out, d.stride, () => {
    if (sway) staggerPose(out, SEED, world.t, sway, walkedFor(world, d));
    woundPose(d, out, world.t, d.stride ? d.runPhase : null);
    if (d.state === 'tased' && d.t < 1.2)
      for (let i = 2; i < 12; i++) out[i]! += world.rng.range(-0.08, 0.08);
    if (d.flinch > 0) {
      out[2]! -= d.flinch * 0.8;
      out[4]! -= d.flinch * 0.5;
    }
    // Out of breath: the longer he runs, the more he bends over it.
    if (d.state === 'flee') out[2]! += 0.22 * winded(d);
    layBeats(world, d, out);
  });
  // On top of the swing of the arms, not instead of it.
  // Not halfway through a window or in the heap under it: a jerk there puts a hand through the ground.
  const through = d.stage?.move?.name === 'tumbleOut' || d.stage?.move?.name === 'climbOut';
  twitchPose(out, SEED, world.t, through ? 0 : twitchy(d));
  d.pose = out;
}
