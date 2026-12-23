import { clamp, lerp, type Vec3, type Zone } from '@ci/shared';
import { LIMP_PACE } from '../gait';
import { createRng } from '../rng';
import { hashId } from '../brain/traits';
import { aimedAtDriver, driverSay, dropGun, setState } from './actions';
import { bump } from './mood';
import { officerConversing } from '../dialogue/floor';
import { windupOnce } from '../tells';
import { POSES } from '../skeleton';
import type { WeaponKind } from '../ragdoll/control';
import { DT, type Driver, type World } from '../types';

/**
 * Eric (Dec 19): "make the game interactions feel more dynamic than the suspect just always breaking
 * out into a full sprint at an officer when they get angry or violent, and more struggle instead of
 * just giving up when pepper sprayed or tased or shot."
 *
 * Three things live here, all plain JSON on `driver.fight`, all rolled from the suspect's own stream
 * (never `world.rng`, so no other system's dice move and a co-op twin agrees):
 *
 * 1. THE LADDER. An angry, fist-fighting suspect no longer charges the moment he is wound up. He squares
 *    up, paces, steps in and out, circles, feints, and only commits (with the old charge tell and then
 *    the old hook wind-up) once he has talked himself up to it. How fast depends on his mood (anger,
 *    fear), how far away the officer is, whether a gun is on him, whether the officer is talking or
 *    backing off. The charge itself ramps up; full sprint is only for the very angry.
 * 2. STRUGGLE UNDER FORCE. Pepper spray blinds: he flails, stumbles, swings wildly or runs blind, and
 *    some of them quit while others fight through until it wears off. A taser can miss one probe, and a
 *    man on the ground can tear the wires out. A man who is shot (and not killed) staggers, clutches the
 *    wound, may keep coming for a moment, then either gives up or collapses.
 * 3. COMPLY-THEN-BOLT. Some runners keep their hands up and bolt when the officer's attention drifts
 *    (or the cuffs come out).
 *
 * Everything dangerous still winds up first (the `tell`s in `tells.ts`), and nothing here is invincible.
 */

/** Mixed into the suspect's stream so it never lines up with another system's `seed ^ salt`. */
const SALT = 0x3f1c7a95;

export type FightStage = 'square' | 'pace' | 'step' | 'back' | 'circle' | 'feint' | 'rush';

export type Blind = {
  until: number;
  /** give: stumbles then kneels. fight: swings blind. flee: runs blind. recover: sees again, still hurting. */
  mode: 'give' | 'fight' | 'flee' | 'recover';
  /** When a `give` ends in the kneel, or a blind `fight` runs out of steam. */
  endAt: number;
  /** When a blind runner trips (-1: he does not). */
  tripAt: number;
  /** Phase for the staggering (a number from his own dice). */
  phase: number;
};

export type Hurt = {
  until: number;
  mode: 'fight' | 'flee' | 'clutch';
  end: 'surrender' | 'collapse';
  zone: Zone;
  part: number;
  dir: Vec3;
  weapon?: WeaponKind;
};

export type Fight = {
  /** His own dice (a `createRng` state). */
  rng: number;
  // The ladder.
  stage?: FightStage;
  at: number;
  len: number;
  /** How far up the ladder he has talked himself, and how high it has to go before he commits. */
  rung: number;
  need: number;
  /** Circling and pacing side, +1 or -1. */
  dir: 1 | -1;
  /** His charge's top speed this time (m/s). */
  top: number;
  /** When his charge got going (-1: still gathering himself). */
  rushAt: number;
  /** Officer distance a moment ago and how fast it is closing (m/s, negative = backing off). */
  lastDist: number;
  lastAt: number;
  closing: number;
  /** Set on a tick he walked, so the legs step. Cleared by the pose code. */
  walk?: boolean;
  // Under force.
  sprays: number;
  blind?: Blind;
  hurt?: Hurt;
  /** He tore the taser wires out (the trigger can no longer send another cycle). */
  probesOut?: boolean;
  pullRolled?: boolean;
  // Comply-then-bolt.
  sly?: boolean;
  slyAt?: number;
  /** Runner's top speed multiplier, rolled the first time he runs. */
  fleeMul?: number;
};

const next = (f: Fight): number => {
  const r = createRng(f.rng);
  const v = r.next();
  f.rng = r.state();
  return v;
};
const between = (f: Fight, a: number, b: number): number => a + next(f) * (b - a);

/** His fight record, made the first time anything needs it. */
export function fightOf(world: World, d: Driver): Fight {
  if (d.fight) return d.fight;
  const rng = createRng((world.seed ^ hashId(`fight${world.si}`) ^ SALT) >>> 0);
  // The first draws are spent here so the ladder's first rolls are not the seed's first output.
  rng.next();
  const f: Fight = {
    rng: 0,
    at: 0,
    len: 0,
    rung: 0,
    need: 2 + rng.next() * 2.5,
    dir: rng.next() < 0.5 ? 1 : -1,
    top: 3,
    rushAt: -1,
    lastDist: -1,
    lastAt: 0,
    closing: 0,
    sprays: 0,
  };
  f.rng = rng.state();
  d.fight = f;
  return f;
}

/** Is the officer talking him down (a question, a calm word, or an order that is landing)? */
function calmed(world: World, d: Driver): boolean {
  return officerConversing(world) || (world.t - d.lastCmd < 3 && d.compliance >= 35);
}

// ---------------------------------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------------------------------

/** Both hands over the eyes, coughing. */
function eyesPose(t: number, cough: number): number[] {
  const out = POSES.agitated.slice();
  out[2] = (out[2] ?? 0) + 0.35 + Math.sin(t * 15) * 0.07 * cough;
  out[4] = (out[4] ?? 0) + 0.25;
  out[6] = -2.5;
  out[7] = 0.35;
  out[8] = -2.1;
  out[9] = -2.5;
  out[10] = -0.35;
  out[11] = -2.1;
  return out;
}

/**
 * Reeling from a hit: arms loose, a little bent, swaying. The wound itself (a hand pressed to a torso
 * hit, a hanging arm, a bad leg, a hand to the head) is drawn on top of this by `woundPose.ts`.
 */
function clutchPose(t: number): number[] {
  const out = POSES.idle.slice();
  out[2] = (out[2] ?? 0) + 0.12 + Math.sin(t * 6) * 0.04;
  out[13] = 0.15;
  out[15] = 0.1;
  return out;
}

/** True when this man walked this tick (and clears it): the legs should step. */
export function walkedThisTick(d: Driver): boolean {
  const w = !!d.fight?.walk;
  if (d.fight) d.fight.walk = false;
  return w;
}

// ---------------------------------------------------------------------------------------------------
// 1. The ladder
// ---------------------------------------------------------------------------------------------------

type Walk = (to: Vec3, speed: number) => number;

const LEN: Record<FightStage, readonly [number, number]> = {
  square: [1.0, 2.4],
  pace: [1.2, 2.4],
  step: [0.9, 1.6],
  back: [0.7, 1.3],
  circle: [1.5, 2.8],
  feint: [0.5, 0.5],
  rush: [9, 9],
};

/** Metres per second for each rung of walking. */
const SPEED = { pace: 0.9, step: 1.3, back: 1.2, circle: 1.5 } as const;
/** A feint is a quick step in and out, never a hit. */
const FEINT_IN = 0.22;

/** Where he thinks he is on the ladder, stated plainly (for QA and the notebook). */
export const stageOf = (d: Driver): FightStage | undefined => d.fight?.stage;

function pickStage(world: World, f: Fight, d: Driver, dist: number, reach: number): FightStage {
  const heat = clamp((d.mood.anger - 35) / 65, 0, 1);
  const calm = calmed(world, d);
  const aimed = aimedAtDriver(world);
  const backingOff = f.closing > 0.7 && world.officer.weapon === 0;
  const resting = (d.fist?.cd ?? 0) > 0;
  if (!calm && !resting && d.flinch <= 0 && f.rung >= f.need && dist < 7) return 'rush';
  const fear = clamp(d.mood.fear / 100, 0, 1);
  const w: Record<Exclude<FightStage, 'rush'>, number> = {
    square: 0.25,
    pace: 0.2,
    step: 0.2,
    back: 0.1,
    circle: 0.2,
    feint: 0.05,
  };
  if (dist > 4.5) {
    w.step += 0.3;
    w.pace += 0.1;
    w.back = 0;
    w.feint = 0;
  } else if (dist < reach * 2.2) {
    w.back += 0.3 + fear * 0.3;
    w.feint += 0.15 + heat * 0.2;
    w.step = 0.05;
  } else {
    w.feint += heat * 0.15;
    w.circle += 0.1;
  }
  if (aimed) {
    w.back += 0.35 + fear * 0.3;
    w.step *= 0.3;
    w.feint *= 0.4;
  }
  // An officer who backs off gives him the nerve to follow; one who talks gets posturing, not a charge.
  if (backingOff) w.step += 0.35;
  if (calm) {
    w.square += 0.4;
    w.pace += 0.2;
    w.feint = 0;
    w.step *= 0.4;
  }
  if (resting) {
    w.back += 0.35;
    w.circle += 0.2;
    w.step = 0;
  }
  let sum = 0;
  for (const k of Object.keys(w) as (keyof typeof w)[]) sum += w[k];
  let r = next(f) * sum;
  for (const k of Object.keys(w) as (keyof typeof w)[]) {
    r -= w[k];
    if (r <= 0) return k;
  }
  return 'square';
}

/**
 * One tick of the build-up to a fist fight. Moves him (through `walk`), and says what he is doing.
 * `swing` is true when he is close enough and wound up enough to throw the hook now.
 */
export function ladder(
  world: World,
  dist: number,
  face: number,
  walk: Walk,
  reach: number,
): { pose: number[]; yaw: number; swing: boolean } {
  const d = world.driver;
  const o = world.officer;
  const f = fightOf(world, d);
  const t = world.t;
  // How fast the officer is closing (half-second readings).
  if (f.lastDist < 0 || t - f.lastAt >= 0.5) {
    if (f.lastDist >= 0) f.closing = (f.lastDist - dist) / (t - f.lastAt);
    f.lastDist = dist;
    f.lastAt = t;
  }
  const calm = calmed(world, d);
  if (calm) {
    bump(world, 'anger', -1.6 * DT);
    f.rung = Math.max(0, f.rung - 0.5 * DT);
  }
  if (
    !f.stage ||
    t >= f.at + f.len ||
    (dist < reach * 1.5 && f.stage !== 'rush' && f.stage !== 'back' && f.stage !== 'feint' && t - f.at > 0.4)
  ) {
    // A stage is over: it taught him something. Talking or a gun cools him; being crowded and backing off heat him.
    if (f.stage && f.stage !== 'rush') {
      const heat = clamp((d.mood.anger - 35) / 65, 0, 1);
      f.rung = Math.max(
        0,
        f.rung +
          (calm ? -0.7 : 0.35 + heat * 0.9) -
          (aimedAtDriver(world) ? 0.25 : 0) +
          (f.closing > 0.7 ? 0.2 : 0),
      );
    }
    if (f.stage === 'rush') {
      // The charge is spent (a hook was thrown): back to the beginning, with a fresh nerve to find.
      f.rung = 0;
      f.need = between(f, 1.2, 4.2);
      delete d.windupDone;
      f.rushAt = -1;
    }
    const heat = clamp((d.mood.anger - 35) / 65, 0, 1);
    if (!f.stage) f.need = between(f, 1.2, 4.2) * (1.3 - heat);
    f.stage = pickStage(world, f, d, dist, reach);
    f.at = t;
    f.len = between(f, LEN[f.stage][0], LEN[f.stage][1]);
    if (f.stage === 'rush') {
      f.rushAt = -1;
      // Full sprint only when he is very angry; otherwise a jog that builds.
      f.top = clamp(2.3 + (d.mood.anger - 55) * 0.032 + between(f, 0, 0.9), 2.2, 4.4);
    }
    if (f.stage === 'circle' || f.stage === 'pace') f.dir = next(f) < 0.5 ? 1 : -1;
    if (f.stage === 'square' && next(f) < 0.5) {
      const line = SQUARE_UP[Math.floor(next(f) * SQUARE_UP.length)]!;
      driverSay(world, line);
    }
  }
  const stage = f.stage;
  const around = (rate: number): Vec3 => {
    // A point on the circle round the officer, a step further along it.
    const a = Math.atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + f.dir * rate;
    const r = clamp(dist, reach * 2, 5);
    return { x: o.pos.x + Math.sin(a) * r, y: 0, z: o.pos.z + Math.cos(a) * r };
  };
  const away = (): Vec3 => {
    const dx = d.pos.x - o.pos.x;
    const dz = d.pos.z - o.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    return { x: d.pos.x + (dx / l) * 2, y: 0, z: d.pos.z + (dz / l) * 2 };
  };
  const age = t - f.at;
  switch (stage) {
    case 'square':
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'pace':
      walk(around(0.45), SPEED.pace);
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'circle':
      walk(around(0.6), SPEED.circle);
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'step':
      if (dist > reach * 1.9) walk(o.pos, lerp(0.8, SPEED.step, clamp(age / 0.8, 0, 1)));
      else if (!calm && f.rung >= f.need * 0.7 && (d.fist?.cd ?? 0) <= 0 && d.flinch <= 0)
        return { pose: POSES.agitated, yaw: face, swing: dist <= reach * 0.9 };
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'back':
      walk(away(), SPEED.back);
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'feint':
      if (age < FEINT_IN) {
        // A fake wind-up and a lunge that stops short. It never lands: no arm comes round.
        if (dist > reach * 1.4) walk(o.pos, 3.2);
        return { pose: POSES.hookWindR, yaw: face - 0.4, swing: false };
      }
      walk(away(), 1.8);
      return { pose: POSES.agitated, yaw: face, swing: false };
    case 'rush': {
      // The old charge tell (shoulders drop, eyes fix) first; then he builds up speed instead of bolting.
      if (!windupOnce(world, d, 'charge')) return { pose: POSES.agitated, yaw: face, swing: false };
      if (f.rushAt < 0) f.rushAt = t;
      if (dist <= reach * 0.9) return { pose: POSES.agitated, yaw: face, swing: true };
      const k = clamp((t - f.rushAt) / 1.1, 0, 1);
      walk(o.pos, lerp(1.3, f.top, k));
      return { pose: k < 0.4 ? POSES.agitated : POSES.run, yaw: face, swing: false };
    }
  }
  return { pose: POSES.agitated, yaw: face, swing: false };
}

const SQUARE_UP = ['Come on then!', 'You want some?!', 'Square up, pig!'];

/** A hook has been thrown: this stage is spent, and he picks what to do next (back off, circle, go again). */
export function swingThrown(d: Driver): void {
  if (d.fight?.stage) d.fight.len = 0;
}

/** He is no longer in the mood to fight: forget the ladder (the next one starts from the bottom). */
export function ladderOver(d: Driver): void {
  const f = d.fight;
  if (!f?.stage) return;
  delete f.stage;
  f.rung = 0;
  f.rushAt = -1;
}

// ---------------------------------------------------------------------------------------------------
// Charge speed for the knife (the knife man still comes, but he builds up)
// ---------------------------------------------------------------------------------------------------

/** Speed of a knife charge `seconds` after the wind-up: from a quick walk up to the old pace. */
export const knifeSpeed = (seconds: number, top: number): number =>
  lerp(1.6, top, clamp(seconds / 1.0, 0, 1));

// ---------------------------------------------------------------------------------------------------
// 2a. Pepper spray
// ---------------------------------------------------------------------------------------------------

/** States in which a burst blinds him instead of kneeling him straight away. */
const BLINDABLE: readonly string[] = ['standing', 'holding', 'reaching', 'armed', 'flee'];

/**
 * A burst of spray reaches the current suspect (the weapon is already knocked out of his hand).
 * Returns false when it should just settle him as it always did (he was already giving up).
 */
export function sprayBlinds(world: World): boolean {
  const d = world.driver;
  if (!BLINDABLE.includes(d.state)) return false;
  if (d.state !== 'flee' && d.compliance >= 70 && d.intent !== 'fight' && d.mood.anger < 50) return false;
  const f = fightOf(world, d);
  const t = world.t;
  const n = (f.sprays += 1);
  const running = d.state === 'flee';
  bump(world, 'panic', 22);
  bump(world, 'fear', 12);
  if (d.intent === 'fight') bump(world, 'anger', 6);
  // Some quit at once; the angriest fight through; each further burst makes quitting likelier.
  let giveP = d.intent === 'comply' ? 0.9 : d.intent === 'flee' ? 0.45 : 0.35;
  giveP +=
    (n - 1) * 0.35 +
    (d.hp < 60 ? 0.15 : 0) +
    (d.compliance >= 50 ? 0.2 : 0) -
    (d.mood.anger >= 75 ? 0.15 : 0);
  const give = next(f) < giveP;
  const mode: Blind['mode'] = give ? 'give' : running || d.intent === 'flee' ? 'flee' : 'fight';
  const blind: Blind = {
    until: t + between(f, 7, 12) + (n - 1) * 2,
    mode,
    endAt: t + (mode === 'give' ? between(f, 1.4, 3.0) : between(f, 3.5, 7)),
    tripAt: mode === 'flee' && next(f) < 0.35 ? t + between(f, 1, 2.5) : -1,
    phase: between(f, 0, 6.28),
  };
  f.blind = blind;
  delete f.hurt;
  ladderOver(d);
  if (mode === 'flee') {
    if (!running) {
      d.fledOnce = true;
      setState(world, 'flee');
      world.events.push({ t, type: 'flee' });
    }
  } else if (d.state !== 'standing') setState(world, 'standing');
  d.compliance = Math.max(d.compliance, mode === 'give' ? 60 : 25);
  return true;
}

/** Why the blind man's swings and aim are poor, from 0 (sees fine) to 1 (cannot see at all). */
export function blindness(d: Driver, t: number): number {
  const b = d.fight?.blind;
  if (!b || t >= b.until) return 0;
  return b.mode === 'recover' ? clamp((b.until - t) / 5, 0.15, 0.5) : 1;
}

/** The blind man gives up: down on his knees, coughing. */
function quitKneeling(world: World, line: string): void {
  const d = world.driver;
  delete d.fight?.blind;
  d.stayKneel = true;
  d.compliance = 100;
  setState(world, 'kneeling');
  world.events.push({ t: world.t, type: 'kneel' });
  driverSay(world, line, true);
}

/**
 * One tick of a blinded man who is standing: stumbling, coughing, swinging at where he thinks the
 * officer is. Null once it has worn off (the ladder takes over). `fists` throws his hook.
 */
export function blindTick(
  world: World,
  dist: number,
  walk: Walk,
  fists: () => { pose: number[]; yaw: number } | null,
  giveLine: string,
): { pose: number[]; yaw: number } | null {
  const d = world.driver;
  const f = d.fight;
  const b = f?.blind;
  if (!f || !b) return null;
  const t = world.t;
  if (d.state !== 'standing' || t >= b.until) {
    delete f.blind;
    if (d.state === 'standing' && !d.escaped) {
      // Eyes clear: the fight is back on, a bit angrier, and he is no longer where he started.
      bump(world, 'anger', 8);
      f.rung = Math.max(f.rung, f.need * 0.5);
    }
    return null;
  }
  const o = world.officer;
  const face = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
  const wobble = Math.sin(t * 1.9 + b.phase) * 0.9;
  if (b.mode === 'give') {
    if (t >= b.endAt) {
      quitKneeling(world, giveLine);
      return null;
    }
    // Staggering about with his hands over his eyes.
    const heading = face + Math.PI * 0.7 + wobble;
    walk({ x: d.pos.x + Math.sin(heading) * 3, y: 0, z: d.pos.z + Math.cos(heading) * 3 }, 0.55);
    return { pose: eyesPose(t, 1), yaw: face + wobble * 0.6 };
  }
  if (b.mode === 'fight') {
    if (t >= b.endAt) {
      if (f.sprays >= 2 || d.hp < 60) {
        b.mode = 'give';
        b.endAt = t + 0.8;
      } else {
        // He has fought it off enough to see shapes: still hurting, but back at it.
        b.mode = 'recover';
        b.until = Math.min(b.until, t + 5);
      }
      return null;
    }
    // Swinging at where he last saw the officer: the guess drifts, so some swings go wide.
    const swing = fists();
    if (swing) return { pose: swing.pose, yaw: swing.yaw + wobble * 0.5 };
    const guess = {
      x: o.pos.x + Math.sin(t * 1.3 + b.phase) * 1.7,
      y: 0,
      z: o.pos.z + Math.cos(t * 1.1 + b.phase) * 1.7,
    };
    if (dist > 0.8) walk(guess, 0.9);
    return { pose: eyesPose(t, 0.6), yaw: face + wobble * 0.7 };
  }
  // 'recover' (and the blind runner, handled in the flee branch): he sees again, still hurting.
  return null;
}

/** For a blind runner: how much slower, which way he veers, whether he trips, or stops and gives up. */
export function blindRun(world: World): { mul: number; veer: number; trip: boolean; quit: boolean } {
  const d = world.driver;
  const f = d.fight;
  const b = f?.blind;
  const t = world.t;
  if (!f || !b || t >= b.until) return { mul: 1, veer: 0, trip: false, quit: false };
  const trip = b.tripAt >= 0 && t >= b.tripAt;
  if (trip) b.tripAt = -1;
  let quit = false;
  if (b.mode === 'flee' && b.endAt >= 0 && t >= b.endAt) {
    // Part-way along he stops: still half blind, he either gives up or fights through and keeps going.
    b.endAt = -1;
    quit = next(f) < 0.5 + (f.sprays - 1) * 0.3;
    if (!quit) b.mode = 'recover';
  }
  if (b.mode === 'recover') return { mul: 0.85, veer: 0, trip, quit };
  return { mul: 0.6, veer: Math.sin(t * 2.1 + b.phase) * 1.8, trip, quit };
}

/** The blind runner stops and gives up, coughing on his knees. */
export function blindQuits(world: World, line: string): void {
  quitKneeling(world, line);
}

/** A blind man who tripped is down for good: coughing on the ground, done. */
export function blindTripped(world: World): void {
  const d = world.driver;
  delete d.fight?.blind;
  d.stayKneel = true;
  d.compliance = 100;
}

// ---------------------------------------------------------------------------------------------------
// 2b. The taser
// ---------------------------------------------------------------------------------------------------

/**
 * A shot from the taser at the current suspect: does one of the two probes miss (a clothing gap, a
 * wide spread at range)? Rolled from his own dice. A miss is pain and a jolt, not a fall.
 */
export function probeMisses(world: World, dist: number): boolean {
  const d = world.driver;
  const f = fightOf(world, d);
  const p = 0.04 + Math.max(0, dist - 2.5) * 0.04 + (d.state === 'flee' ? 0.06 : 0);
  return next(f) < clamp(p, 0, 0.3);
}

/** One probe landed: he yelps and jerks, drops what is in his hand maybe, and the fight is still on. */
export function partialTase(world: World): void {
  const d = world.driver;
  d.phoneOut = false;
  d.flinch = Math.max(d.flinch, 1.1);
  d.fireCd = Math.max(d.fireCd, 1.4);
  const fist = d.fist;
  if (fist) {
    fist.windAt = -1;
    fist.stagger = Math.max(fist.stagger, 1.0);
    fist.cd = Math.max(fist.cd, 1.4);
  }
  bump(world, 'anger', 8);
  bump(world, 'fear', 12);
  ladderOver(d);
  driverSay(world, 'Aaagh!', true);
}

/** On the ground with the wires in him: does he tear them out? Rolled once, as he starts to get up. */
export function pullProbes(world: World): void {
  const d = world.driver;
  const f = fightOf(world, d);
  if (f.pullRolled || f.probesOut || d.rise < 0.45) return;
  f.pullRolled = true;
  const p = d.intent === 'fight' ? 0.6 : d.intent === 'flee' ? 0.45 : 0.1;
  if (next(f) < p) f.probesOut = true;
}

/** Fighting spirit: a man this wound up shrugs off a cycle faster than a scared one. */
export const adrenaline = (d: Driver): boolean => d.intent === 'fight' && d.mood.anger >= 70 && d.hp > 70;

// ---------------------------------------------------------------------------------------------------
// 2c. Shot, not killed
// ---------------------------------------------------------------------------------------------------

/** States in which a shot man can stagger on his feet before he goes down or gives up. */
const STAGGERS: readonly string[] = ['standing', 'holding', 'reaching'];

/**
 * A non-lethal hit on the current suspect. If he is on his feet and unarmed he does not drop on the
 * spot: he staggers, clutches the wound, and (if he was in the mood) keeps coming or runs for a
 * moment, then gives up or collapses. Returns true when it took over (the caller does nothing more).
 */
export function shotStaggers(
  world: World,
  zone: Zone,
  hit?: { part: number; dir: Vec3; weapon?: WeaponKind },
): boolean {
  const d = world.driver;
  if (!STAGGERS.includes(d.state) || d.ragdoll) return false;
  // A shotgun or rifle round, or a limb blown off, throws him down on the spot.
  if ((hit?.weapon && hit.weapon !== 'pistol') || (d.lost?.length ?? 0) > 0) return false;
  const f = fightOf(world, d);
  const t = world.t;
  // A second hit while he is still reeling puts him down.
  if (f.hurt) return false;
  d.phoneOut = false;
  setState(world, 'standing');
  const fighting = d.intent === 'fight' && d.mood.anger >= 45;
  const mode: Hurt['mode'] = fighting ? 'fight' : d.intent === 'flee' ? 'flee' : 'clutch';
  const legs = zone === 'leg';
  // Badly hurt (under half) ends on the ground, bleeding; a lighter wound may end in giving up.
  let end: Hurt['end'] = 'collapse';
  if (!legs && d.hp >= 50) {
    const quit = d.intent === 'comply' ? 0.85 : d.intent === 'flee' ? 0.6 : 0.4;
    if (next(f) < quit) end = 'surrender';
  }
  const len = legs ? between(f, 0.6, 1.2) : mode === 'fight' ? between(f, 1.4, 3.2) : between(f, 1.0, 2.2);
  f.hurt = {
    until: t + len,
    mode,
    end,
    zone,
    part: hit?.part ?? 2,
    dir: hit ? { ...hit.dir } : { x: 0, y: 0, z: 1 },
    ...(hit?.weapon ? { weapon: hit.weapon } : {}),
  };
  bump(world, 'panic', 18);
  bump(world, 'fear', 15);
  ladderOver(d);
  delete f.blind;
  return true;
}

/**
 * An armed man who is hit and hurting may drop what he holds and quit (not on a shootout call, where
 * the shooters fight to the end). Returns true when he did.
 */
export function armedQuits(
  world: World,
  zone: Zone,
  hit?: { part: number; dir: Vec3; weapon?: WeaponKind },
): boolean {
  const d = world.driver;
  if (d.shooter || world.incident.shootout || d.hp > 45 || d.ragdoll) return false;
  const f = fightOf(world, d);
  if (next(f) >= 0.5) return false;
  dropGun(world);
  setState(world, 'standing');
  if (!shotStaggers(world, zone, hit)) return false;
  f.hurt!.end = 'surrender';
  f.hurt!.mode = 'clutch';
  return true;
}

/** What `hurtTick` needs from the combat code at the end of a stagger. */
export type HurtEnd = { collapse: (hurt: Hurt) => void };

/**
 * One tick of the staggering after a shot. Moves him slowly and returns his pose and heading, or
 * null when it is over (or he was ordered down in the meantime).
 */
export function hurtTick(
  world: World,
  dist: number,
  walk: Walk,
  fists: () => { pose: number[]; yaw: number } | null,
  end: HurtEnd,
  giveLine: string,
): { pose: number[]; yaw: number } | null {
  const d = world.driver;
  const f = d.fight;
  const h = f?.hurt;
  if (!f || !h) return null;
  const t = world.t;
  const o = world.officer;
  if (d.state !== 'standing') {
    // Ordered down or something else took over while he was reeling: the wound still does its work.
    delete f.hurt;
    if (h.end === 'collapse' && d.state !== 'down' && d.state !== 'cuffed') end.collapse(h);
    return null;
  }
  const face = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
  if (t >= h.until) {
    delete f.hurt;
    if (h.end === 'surrender') {
      dropGun(world);
      d.stayKneel = true;
      d.compliance = 100;
      setState(world, 'kneeling');
      world.events.push({ t, type: 'kneel' });
      driverSay(world, giveLine, true);
    } else end.collapse(h);
    return null;
  }
  const k = clamp((h.until - t) / 2, 0, 1);
  if (h.mode === 'fight') {
    // He keeps coming, slower and worse as it sinks in. His swing (if he gets there) is a poor one.
    const swing = fists();
    if (swing) return swing;
    if (dist > 1.0) walk(o.pos, 0.6 + 0.6 * k);
    return { pose: clutchPose(t), yaw: face };
  }
  if (h.mode === 'flee') {
    const dx = d.pos.x - o.pos.x;
    const dz = d.pos.z - o.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    walk({ x: d.pos.x + (dx / l) * 3, y: 0, z: d.pos.z + (dz / l) * 3 }, 0.7 + 0.8 * k);
    return { pose: clutchPose(t), yaw: Math.atan2(dx, dz) };
  }
  // Clutching the wound, swaying in place.
  const sway = Math.sin(t * 2.3 + dist) * 0.35;
  walk(
    { x: d.pos.x + Math.sin(face + 2.4) * 2, y: 0, z: d.pos.z + Math.cos(face + 2.4) * 2 },
    0.25 + sway * 0.1,
  );
  return { pose: clutchPose(t), yaw: face };
}

/** Someone shot him again while he reeled: he goes down now. Returns the pending stagger, if any. */
export function takeHurt(d: Driver): Hurt | undefined {
  const h = d.fight?.hurt;
  if (h) delete d.fight!.hurt;
  return h;
}

// ---------------------------------------------------------------------------------------------------
// 3. Comply, then bolt
// ---------------------------------------------------------------------------------------------------

/** How long a sly runner will wait for his moment (s). */
const SLY_WAIT = 8;

/**
 * A runner who is close enough to bolt: some of them (from their own dice) hold it back, hands up and
 * quiet, until the officer is not looking or the cuffs come out. Returns true while he waits.
 */
export function slyWaits(world: World): boolean {
  const d = world.driver;
  const o = world.officer;
  if (d.extra || world.incident.shootout) return false;
  const f = fightOf(world, d);
  if (f.sly === undefined) f.sly = next(f) < 0.4;
  if (!f.sly) return false;
  f.slyAt ??= world.t;
  if (world.t - f.slyAt > SLY_WAIT) return false;
  // The moment: cuffs coming out, or the officer's head turned away from him.
  const cuffing = world.officers.some((x) => x.alive && x.cuffProg > 0);
  const toX = d.pos.x - o.pos.x;
  const toZ = d.pos.z - o.pos.z;
  const l = Math.hypot(toX, toZ) || 1;
  const looking = (-Math.sin(o.yaw) * toX + -Math.cos(o.yaw) * toZ) / l;
  if (cuffing || looking < 0.3) return false;
  return true;
}

/** True while a sly runner is holding his bolt, hands up (for the pose). */
export const slyHolding = (d: Driver): boolean =>
  !!d.fight?.sly && d.fight.slyAt !== undefined && d.intent === 'flee' && !d.fledOnce;

/** Seconds of running before he starts to flag, and how long it takes until he has nothing left. */
const TIRES_AFTER = 5;
const TIRES_OVER = 7;
/** How much of his speed goes with it. */
const TIRED_BY = 0.3;
/** 0 fresh, 1 worn out: how long this run has gone on. */
export const winded = (d: Driver): number => clamp((d.t - TIRES_AFTER) / TIRES_OVER, 0, 1);

/** A runner's top speed this time: not every runner is a sprinter. */
export function fleeSpeed(world: World, base: number): number {
  const d = world.driver;
  const f = fightOf(world, d);
  f.fleeMul ??= 0.85 + next(f) * 0.15;
  // He gets going: a quick start, not an instant top speed.
  const top = base * f.fleeMul * (d.sore ? LIMP_PACE : 1) * (1 - TIRED_BY * winded(d));
  return lerp(2.4, top, clamp(d.t / 0.9, 0, 1));
}
