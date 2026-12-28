import { clamp, dist2d, heightAt, type Intent } from '@ci/shared';
import { forwardKinematics, POSES } from '../skeleton';
import { P, particlesFromSkeleton } from '../ragdoll/body';
import { twitch } from '../ragdoll/forces';
import { DT, type World } from '../types';
import { say } from '../dialogue/floor';
import { chase, driverSay, setState } from './actions';
import { windupReady } from '../tells';
import { GIVE_UP_LINES, PINNED_LINES, STRUGGLE_LINES, TASE_SCREAMS, painOf } from './yelps';

export { GIVE_UP_LINES, PINNED_LINES, STRUGGLE_LINES, TASE_SCREAMS };
import { adrenaline, pullProbes } from './fight';
import { scenePlaying } from '../scene';
import { woozy } from '../woozy';
import { netBody } from '../fpvNetActs';
import { crawlDrive, crawling } from './legShot';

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

/** The first words come this long into a cycle, once the scream itself is out of the way (s). */
const WORDS_S = 2;
/** A breath between one thing screamed and the next (s). */
const BREATH_S = 0.35;
/** Nothing is screamed twice within this long (s). */
const SAID_S = 12;
/**
 * While the cycle runs he screams words: one thing at a time, each of them to its end, and never the same one
 * again (Eric, Dec 26: "almost robot sound reaction and it repeated 3 times". A line of three and a half
 * seconds was started again every second and a half). Out of words, he only shakes.
 */
export function taseScreams(world: World): void {
  const d = world.driver;
  if (d.t < WORDS_S || d.t > world.equipment.taser.tasedFor - 0.8 || world.t < (d.screamAt ?? 0)) return;
  // He doesn't wait his turn, but an officer mid-order is not shouted down, and neither is he by himself.
  const now = world.floor.now.talk;
  const me = `driver::${world.si}`;
  if (now && now.until > world.t && (now.who.startsWith('officer:') || now.who === me)) return;
  const said = new Set<string>();
  for (let i = world.events.length - 1; i >= 0 && world.events[i]!.t > world.t - SAID_S; i--) {
    const e = world.events[i]!;
    if (e.type === 'speak') said.add(e.text);
  }
  const screams = painOf(world, 'tased', TASE_SCREAMS);
  const at = d.tasedCount * 3 + 1;
  const text = screams.map((_, i) => screams[(at + i) % screams.length]!).find((x) => !said.has(x));
  if (!text) return;
  say(world, { type: 'speak', who: 'driver', text }, { how: 'cut' });
  d.screamAt = Math.max(world.t, world.floor.now.talk?.until ?? 0) + BREATH_S;
}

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
  driverSay(world, world.rng.pick(painOf(world, 'held', STRUGGLE_LINES)), true);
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
  // Dec 19: a man this wound up shrugs it off faster, and may tear the wires out as he gets going.
  d.rise = clamp(d.rise + (pin ? -PIN_LOSS * DT : DT / (RISE_S[d.intent] * (adrenaline(d) ? 0.8 : 1))), 0, 1);
  pullProbes(world);
  if (Math.floor(d.t / SHOUT_S) !== Math.floor((d.t - DT) / SHOUT_S))
    driverSay(world, world.rng.pick(painOf(world, 'held', pin ? PINNED_LINES : STRUGGLE_LINES)), true);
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
  // Under the drone's net they have their own ways of getting nowhere.
  if (netBody(world, rd)) return;
  if (d.state !== 'struggling') {
    rd.drive = crawling(world, pinned(world)) ? crawlDrive(world, rd) : null;
    return;
  }
  const px = rd.pos[P.pelvis * 3]!;
  const pz = rd.pos[P.pelvis * 3 + 2]!;
  const target = particlesFromSkeleton(
    forwardKinematics(POSES.crawl, { x: px, y: heightAt(world.level, px, pz), z: pz }, d.yaw),
  );
  // Effort comes in heaves, and grows as he gets closer to making it.
  const heave = 0.45 + 0.55 * Math.max(0, Math.sin(d.t * 2.6));
  const strength = pinned(world) ? 0.08 : heave * Math.min(1, 0.4 + d.rise);
  rd.drive = { target, strength };
  rd.sleeping = false;
  if (world.rngFx.next() < 0.15) twitch(rd, world.rngFx, rd.style.twitch * 0.5);
}

/** A body that was lying there loose is animated again, starting on hands and knees. */
export function offTheGround(world: World): void {
  const d = world.driver;
  d.ragdoll = null;
  d.ragdolled = false;
  d.settledLogged = false;
  d.pose = POSES.crawl.slice();
  d.blend = POSES.crawl.slice();
  d.prevPose = POSES.crawl.slice();
  d.prevPos = { ...d.pos };
  d.prevYaw = d.yaw;
}

/** He made it onto hands and knees and is getting to his feet. */
export function standUp(world: World): void {
  const d = world.driver;
  d.handsBehind = false;
  offTheGround(world);
  woozy(world, `suspect:${world.si}`, false);
  setState(world, 'rising');
  world.events.push({ t: world.t, type: 'getUp', pos: { ...d.pos } });
}

/** How close (m) he must get to the dropped weapon to snatch it up, and how fast he scrambles. */
const GRAB_M = 0.55;
const GRAB_SPEED = 2.3;
/** Seconds bent over it before it is back in his hand: the officer's last window. */
const GRAB_S = 0.7;
/** What he says when the gun he went back for is gone. */
export const GRAB_GIVE_UP = "Okay! Okay! Don't shoot!";
export const GRAB_LINES = [
  "That's mine! That's mine!",
  "Where is it?! Where'd it go?!",
  "I ain't done! I ain't done!",
];

/**
 * True when he should go back for the weapon he dropped: he meant to fight, it is still lying
 * there (nobody secured it), and he is in shape to try. No dice, so the same seed plays the same.
 */
export function wantsWeapon(world: World): boolean {
  const d = world.driver;
  return world.groundGun.visible && d.intent === 'fight' && !d.wounded && d.hp > 40 && !d.extra?.unarmed;
}

/** He drops everything else and goes for the weapon on the ground. */
export function goForWeapon(world: World): void {
  const d = world.driver;
  setState(world, 'rising');
  d.grab = true;
  d.rise = 0;
  world.events.push({ t: world.t, type: 'grabTry', pos: { ...world.groundGun.pos } });
  driverSay(world, world.rng.pick(GRAB_LINES), true);
}

/** One tick of the scramble for the dropped weapon. */
function grabbing(world: World): { pose: number[]; rate: number; yaw?: number } {
  const d = world.driver;
  const g = world.groundGun;
  // Someone picked it up first: the fight goes out of him.
  if (!g.visible) {
    delete d.grab;
    setState(world, 'hands_up');
    d.compliance = Math.max(d.compliance, 60);
    driverSay(world, GRAB_GIVE_UP, true);
    return { pose: POSES.handsUp, rate: 8 };
  }
  if (dist2d(d.pos, g.pos) > GRAB_M) {
    d.rise = 0;
    return { pose: POSES.agitated, rate: 8, yaw: chase(world, g.pos, d.legHits > 0 ? 1.3 : GRAB_SPEED) };
  }
  d.rise += DT / GRAB_S;
  if (d.rise >= 1) {
    delete d.grab;
    g.visible = false;
    const item = g.item ?? 'gun';
    if (item === 'knife') d.knifeOut = true;
    else {
      d.gunOut = true;
      if (g.big) d.big = g.big;
    }
    world.events.push({ t: world.t, type: 'reveal', item });
    setState(world, 'armed');
    d.fireCd = item === 'gun' ? d.firstShot : 0.5;
  }
  return { pose: POSES.crawl, rate: 7 };
}

/** Getting to his feet; then he goes for his dropped weapon, runs if he wanted to, or squares up. */
export function rising(world: World): { pose: number[]; rate: number; yaw?: number } {
  const d = world.driver;
  if (d.grab) return grabbing(world);
  if (d.t >= RISE_POSE_S) {
    if (world.incident.real && scenePlaying(world)) {
      // The script has him from here.
      setState(world, 'standing');
    } else if (wantsWeapon(world)) {
      goForWeapon(world);
    } else if (d.intent === 'flee' && !d.escaped) {
      // Plan 16 N3: he looks for the way out before he bolts.
      if (!windupReady(world, d, 'bolt')) return { pose: POSES.agitated, rate: 6 };
      d.fledOnce = true;
      setState(world, 'flee');
      world.events.push({ t: world.t, type: 'flee' });
      driverSay(world, painOf(world, 'running', ["I ain't going back!"])[0]!, true);
    } else {
      setState(world, 'standing');
      d.compliance = 5;
      driverSay(world, painOf(world, 'charging', ['Come on then! Come on!'])[0]!, true);
    }
  }
  return { pose: d.t < RISE_POSE_S * 0.55 ? POSES.getUp : POSES.agitated, rate: 6 };
}

/** He stops fighting (an order got through): down on the ground, done. */
export function giveUp(world: World): void {
  const d = world.driver;
  setState(world, 'prone');
  d.compliance = 100;
  driverSay(world, world.rng.pick(painOf(world, 'givesUp', GIVE_UP_LINES)), true);
}
