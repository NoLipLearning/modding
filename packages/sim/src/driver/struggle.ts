import { clamp, dist2d, type Intent } from '@ci/shared';
import { forwardKinematics, POSES } from '../skeleton';
import { P, particlesFromSkeleton } from '../ragdoll/body';
import { twitch } from '../ragdoll/forces';
import { DT, type World } from '../types';
import { driverSay, setState } from './actions';

/**
 * After a taser cycle ends, a suspect who doesn't want to go to jail fights to get back up: he
 * thrashes, pushes up onto his hands and knees, and gets to his feet unless the officer holds him
 * down (holding F on him pins him while the cuffs go on), sends another cycle down the wires, or
 * talks him into giving up.
 */

/** Seconds of fighting it takes him to get up when nobody holds him down. */
const RISE_S: Record<Intent, number> = { fight: 2.8, flee: 2.3, comply: 3.6 };
/** Chance he fights on once a cycle ends, by intent (halved for each cycle after the first). */
const RESIST: Record<Intent, number> = { fight: 0.9, flee: 0.8, comply: 0.12 };
/** An officer this close who is cuffing him has him pinned. */
const PIN_M = 1.6;
/** Ground he loses per second while pinned. */
const PIN_LOSS = 0.6;
/** Pelvis this high (m) means he is up on hands and knees. */
const UP_Y = 0.28;
/** No body point further than this (m) from the hands-and-knees pose when he gets up. */
const MATCH_M = 0.2;
/** Seconds between his shouts while he struggles. */
const SHOUT_S = 2.2;
/** He takes this long, once up on hands and knees, to get to his feet. */
const RISE_POSE_S = 1.2;

export const STRUGGLE_LINES = [
  'Get off me!',
  "I didn't do nothing!",
  "Nah! Nah! I'm not going!",
  "You can't do this to me!",
  'Get your hands off me!',
  "I'm getting up! I'm getting up!",
];
export const PINNED_LINES = [
  "You're hurting me!",
  "I can't breathe, man!",
  'Get off my back!',
  'Ow! My arm!',
];
export const GIVE_UP_LINES = ["Okay! Okay! I'm done!", 'Alright! Alright! I give up!'];

/** The cycle is over: he gives up and stays down, or starts fighting to get back up. */
export function afterTase(world: World): void {
  const d = world.driver;
  const odds = RESIST[d.intent] * 0.5 ** Math.max(0, d.tasedCount - 1) * (d.compliance >= 70 ? 0.4 : 1);
  if (d.wounded || d.hp <= 40 || world.rng.next() >= odds) {
    setState(world, 'prone');
    d.compliance = 100;
    return;
  }
  setState(world, 'struggling');
  d.rise = 0;
  d.compliance = Math.min(d.compliance, 15);
  driverSay(world, world.rng.pick(STRUGGLE_LINES), true);
}

/** An officer is on him, putting the cuffs on: he can thrash but can't get up. */
export function pinned(world: World): boolean {
  const d = world.driver;
  return world.officers.some((o) => o.alive && o.cuffProg > 0 && dist2d(o.pos, d.pos) < PIN_M);
}

/** One tick of the fight on the ground (the state machine side; the body is moved by `struggleDrive`). */
export function struggle(world: World): void {
  const d = world.driver;
  const pin = pinned(world);
  d.rise = clamp(d.rise + (pin ? -PIN_LOSS * DT : DT / RISE_S[d.intent]), 0, 1);
  if (Math.floor(d.t / SHOUT_S) !== Math.floor((d.t - DT) / SHOUT_S))
    driverSay(world, world.rng.pick(pin ? PINNED_LINES : STRUGGLE_LINES), true);
  const rd = d.ragdoll;
  // Up on hands and knees, and the body is close to that pose, so the switch to animation is smooth.
  const up =
    !!rd && rd.pos[P.pelvis * 3 + 1]! > UP_Y && (!rd.drive || offPose(rd.pos, rd.drive.target) < MATCH_M);
  // Wedged somewhere he can't push up (against a car, say), he still gets up in the end.
  if (d.rise >= 1 && !pin && (up || d.t > RISE_S[d.intent] * 2.2)) standUp(world);
}

function offPose(pos: Float64Array, target: Float64Array): number {
  let m = 0;
  for (let i = 0; i < pos.length; i += 3)
    m = Math.max(
      m,
      Math.hypot(pos[i]! - target[i]!, pos[i + 1]! - target[i + 1]!, pos[i + 2]! - target[i + 2]!),
    );
  return m;
}

/** Muscles for the ragdoll while he struggles: pushes toward hands and knees, with kicks and thrashing. */
export function struggleDrive(world: World): void {
  const d = world.driver;
  const rd = d.ragdoll;
  if (!rd) return;
  if (d.state !== 'struggling') {
    rd.drive = null;
    return;
  }
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  const target = particlesFromSkeleton(forwardKinematics(POSES.crawl, { x: px, y: 0, z: pz }, d.yaw));
  // Effort comes in heaves, and grows as he gets closer to making it.
  const heave = 0.45 + 0.55 * Math.max(0, Math.sin(d.t * 2.6));
  const strength = pinned(world) ? 0.08 : heave * Math.min(1, 0.4 + d.rise);
  rd.drive = { target, strength };
  rd.sleeping = false;
  if (world.rngFx.next() < 0.15) twitch(rd, world.rngFx, rd.style.twitch * 0.5);
}

/** He made it onto hands and knees: the body is animated again, getting to its feet. */
export function standUp(world: World): void {
  const d = world.driver;
  d.ragdoll = null;
  d.ragdolled = false;
  d.settledLogged = false;
  d.handsBehind = false;
  d.pose = POSES.crawl.slice();
  d.blend = POSES.crawl.slice();
  d.prevPose = POSES.crawl.slice();
  d.prevPos = { ...d.pos };
  d.prevYaw = d.yaw;
  setState(world, 'rising');
  world.events.push({ t: world.t, type: 'getUp', pos: { ...d.pos } });
}

/** Getting to his feet; then he runs if he wanted to, or squares up to the officer. */
export function rising(world: World): { pose: number[]; rate: number } {
  const d = world.driver;
  if (d.t >= RISE_POSE_S) {
    if (d.intent === 'flee' && !d.escaped) {
      d.fledOnce = true;
      setState(world, 'flee');
      world.events.push({ t: world.t, type: 'flee' });
      driverSay(world, "I ain't going back!", true);
    } else {
      setState(world, 'standing');
      d.compliance = 5;
      driverSay(world, 'Come on then! Come on!', true);
    }
  }
  return { pose: d.t < RISE_POSE_S * 0.55 ? POSES.getUp : POSES.agitated, rate: 6 };
}

/** He stops fighting (an order got through): down on the ground, done. */
export function giveUp(world: World): void {
  const d = world.driver;
  setState(world, 'prone');
  d.compliance = 100;
  driverSay(world, world.rng.pick(GIVE_UP_LINES), true);
}
