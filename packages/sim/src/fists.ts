import { dropPerson } from './bodies';
import { onFoot, reel, type OnFoot } from './carHit';
import { HANDS, punched, shoveAway } from './handsOn';
import { startBolt } from './k9Bolt';
import { hurtDog } from './k9Hurt';
import { crittersInFront, hurtCritter, scareCritters } from './critters';
import { carried, carryHit, PROP_KINDS } from './horde';
import { castFor } from './cast';
import { dist2d, type Vec3 } from '@ci/shared';
import { civSay } from './civilians/ai';
import { noteForce } from './combat';
import { driverSay, setState } from './driver/actions';
import { bump } from './driver/mood';
import { officerFalls } from './officerDown';
import { startRagdoll } from './ragdoll/control';
import { tellNow, windupSeconds } from './tells';
import { blindness, fightOf, ladder, ladderOver, swingThrown } from './driver/fight';
import { above, lineOfSight } from './raycast';
import { POSES } from './skeleton';
import { allSuspects, asSuspect } from './suspects';
import {
  DT,
  type Driver,
  type DriverFists,
  type Officer,
  type OfficerFists,
  type PlayerInput,
  type World,
} from './types';
import { GRUNTS, HIT_LINES, painOf } from './driver/yelps';

/**
 * Plan 13, step 1: hands as a small supporting move, not a second combat system.
 *
 * - Shove (its own key): a quick two-handed push that makes space and knocks a charging man off
 *   balance.
 * - Punch (fire with nothing drawn): the house punch, a huge pitcher's wind-up hook, left or right.
 * - He punches back: a fighty, unarmed suspect who is wound up enough rushes in and throws the
 *   same hook. The long wind-up is the tell: step back, shove or shoot before it lands.
 *
 * All rules live here in the sim, so solo and co-op agree.
 */

/** Officer shove: reach (m), half-cone (rad), cooldown (s), push-back (m), stagger (s). */
export const SHOVE = {
  reach: 1.4,
  cone: Math.PI / 6,
  cd: 0.8,
  push: 1,
  stagger: 0.7,
  knockDown: 0.35,
} as const;
/** Officer punch: wind-up (s), reach (m), damage, stagger (s), knock-down chance on a staggered man. */
export const PUNCH = {
  windup: 0.3,
  reach: 1.2,
  cone: Math.PI / 4,
  damage: [12, 18],
  stagger: 0.5,
  knockDown: 0.25,
  recover: 0.35,
  missRecover: 0.5,
} as const;
/** A suspect's hook: the wind-up is the tell, and stepping away during it dodges it. */
export const HOOK = {
  windup: 0.5,
  rushFrom: 6,
  reach: 1.1,
  dodge: 0.6,
  hit: 0.75,
  damage: [8, 14],
  follow: 0.5,
  missFollow: 0.9,
  cd: [1.1, 1.8],
  /** Aim wobbles this long after a fist lands. */
  reel: 0.4,
} as const;
/** States where he has given up: hitting him then costs points (see `review.ts`). */
export const COMPLIANT = ['hands_up', 'kneeling', 'prone', 'cuffed'] as const;
/** Takedowns work this much better on a man who is off balance (capped at 0.95). */
export const STAGGER_TAKEDOWN = 1.6;

export const SWING_LINES = [
  'Come here!',
  'You want some? You want some?',
  "I'll knock you out!",
  'Get away from me!',
  'Come on, then! Come on!',
];

export function officerFistsOf(o: Officer): OfficerFists {
  return (o.fist ??= {
    windAt: -1,
    hand: 'R',
    nextAt: 0,
    nextShoveAt: 0,
    lastFire: false,
    lastShove: false,
    reel: 0,
  });
}

export function driverFists(d: Driver): DriverFists {
  return (d.fist ??= {
    windAt: -1,
    hand: 'R',
    from: { x: 0, z: 0 },
    cd: 0,
    follow: 0,
    missed: false,
    landed: 0,
    stagger: 0,
  });
}

/** Is this point in front of the officer, inside `cone` either side of where he looks? */
function inFront(o: Officer, p: { x: number; z: number }, reach: number, cone: number): boolean {
  const dx = p.x - o.pos.x;
  const dz = p.z - o.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > reach || dist < 1e-3) return dist < 1e-3;
  // The officer faces -z at yaw 0 (see officerForward).
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  return (dx * fx + dz * fz) / dist >= Math.cos(cone);
}

const canBeHit = (d: Driver) =>
  !d.escaped && d.state !== 'down' && d.state !== 'in_car' && d.state !== 'exiting' && !d.ragdoll;

/** Is he running at the officer (knife charge or a fist rush)? */
const charging = (d: Driver) =>
  (d.state === 'armed' && d.knifeOut) ||
  (d.fist !== undefined && d.fist.windAt >= 0) ||
  d.fight?.stage === 'rush' ||
  d.state === 'flee';

/** One tick of the officer's hands: shove on its key, a punch on fire with nothing drawn. */
export function updateOfficerFists(world: World, input: PlayerInput): void {
  const o = world.officer;
  const f = officerFistsOf(o);
  f.reel = Math.max(0, f.reel - DT);
  const firePress = input.fire && !f.lastFire;
  const shovePress = !!input.shove && !f.lastShove;
  f.lastFire = input.fire;
  f.lastShove = !!input.shove;
  if (!o.alive || o.seated) {
    f.windAt = -1;
    return;
  }
  // Drawing a tool cancels a punch at once.
  if (o.weapon !== 0) f.windAt = -1;
  if (shovePress && world.t >= f.nextShoveAt) shove(world, o, f);
  if (firePress && o.weapon === 0 && f.windAt < 0 && world.t >= f.nextAt) {
    f.windAt = world.t;
    f.hand = world.rng.next() < 0.5 ? 'L' : 'R';
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'windup',
      hit: false,
      ...tag(world),
    });
  }
  if (f.windAt >= 0 && world.t - f.windAt >= PUNCH.windup - 1e-6) {
    f.windAt = -1;
    landOfficerPunch(world, o, f);
  }
}

const tag = (w: World) => {
  const oi = w.officers.indexOf(w.officer);
  return oi > 0 ? { oi } : {};
};

function shove(world: World, o: Officer, f: OfficerFists): void {
  f.nextShoveAt = world.t + SHOVE.cd;
  f.windAt = -1;
  let hit = 0;
  let compliantHits = 0;
  allSuspects(world).forEach((x, i) => {
    if (!canBeHit(x) || !inFront(o, x.pos, SHOVE.reach, SHOVE.cone)) return;
    hit++;
    asSuspect(world, i, () => {
      const d = world.driver;
      const wasCharging = charging(d);
      const df = driverFists(d);
      df.stagger = SHOVE.stagger;
      // Breaks his swing: a wind-up in progress is lost, and the next one waits.
      df.windAt = -1;
      df.cd = Math.max(df.cd, SHOVE.stagger + 0.3);
      d.flinch = Math.max(d.flinch, SHOVE.stagger);
      d.fireCd = Math.max(d.fireCd, SHOVE.stagger + 0.3);
      pushBack(world, d.pos, o, SHOVE.push);
      if (COMPLIANT.includes(d.state as (typeof COMPLIANT)[number])) {
        compliantHits++;
        noteCompliantHit(world, 'shove');
      }
      if (wasCharging && world.rng.next() < SHOVE.knockDown) knockDown(world);
      else bump(world, 'anger', 6);
    });
  });
  for (const p of others(world, o)) {
    if (!inFront(o, p.pos, SHOVE.reach, SHOVE.cone)) continue;
    hit++;
    const c = p.kind === 'civ' ? world.civilians[p.i]! : undefined;
    // A rioter only loses his balance: nobody clears the street with one key.
    if (c?.fighter) {
      c.stagger = SHOVE.stagger;
      reel(world, p.id, away(o, p.pos), HANDS.shove);
    } else shoveAway(world, o, p);
  }
  if (dogInReach(world, o, SHOVE.reach, SHOVE.cone)) {
    hit++;
    startBolt(world, o.pos);
  }
  const small = crittersInFront(world, o, SHOVE.reach + 0.8, SHOVE.cone * 2);
  scareCritters(world, small, o.pos, 1.2);
  hit += small.length;
  if (!small.length) noteForce(world, 'shove');
  world.events.push({
    t: world.t,
    type: 'shove',
    hit,
    ...(compliantHits ? { compliant: compliantHits } : {}),
    ...tag(world),
  });
}

/** Moves `p` away from the officer by up to `m`, stopping short of walls. */
export function pushBack(world: World, p: { x: number; y: number; z: number }, o: Officer, m: number): void {
  const dx = p.x - o.pos.x;
  const dz = p.z - o.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  for (let k = m; k > 0.15; k -= 0.25) {
    const to = { x: p.x + (dx / l) * k, y: p.y, z: p.z + (dz / l) * k };
    if (lineOfSight(world, above(world, p, 1), above(world, to, 1))) {
      p.x = to.x;
      p.z = to.z;
      return;
    }
  }
}

/** Everybody but the suspects and the officer himself: who his hands can land on. */
const others = (world: World, o: Officer): OnFoot[] =>
  onFoot(world).filter((p) => p.kind !== 'suspect' && !(p.kind === 'officer' && world.officers[p.i] === o));

const away = (o: Officer, p: { x: number; z: number }) => {
  const l = Math.hypot(p.x - o.pos.x, p.z - o.pos.z) || 1;
  return { x: (p.x - o.pos.x) / l, z: (p.z - o.pos.z) / l };
};

/** Only somebody looking down at the dog means the dog. */
const dogInReach = (world: World, o: Officer, reach: number, cone: number): boolean => {
  const k = world.k9;
  return (
    !!k &&
    k.phase !== 'waiting' &&
    k.phase !== 'gone' &&
    o.pitch < -0.3 &&
    !k.down &&
    inFront(o, k.dog.pos, reach, cone)
  );
};

function landOfficerPunch(world: World, o: Officer, f: OfficerFists): void {
  const small = crittersInFront(world, o, PUNCH.reach + 0.5, PUNCH.cone)[0];
  if (small) {
    f.nextAt = world.t + PUNCH.recover;
    const dir = { x: -Math.sin(o.yaw), y: 0.4, z: -Math.cos(o.yaw) };
    hurtCritter(world, small.id, 'punch', dir);
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: true,
      target: 'critter',
      ...tag(world),
    });
    return;
  }
  noteForce(world, 'punch');
  // Nearest person in front of him, suspect or bystander.
  type Target =
    | { kind: 'driver'; i: number; dist: number }
    | { kind: 'other'; p: OnFoot; dist: number }
    | { kind: 'cop'; oi: number; dist: number };
  let best = null as Target | null;
  allSuspects(world).forEach((x, i) => {
    if (!canBeHit(x) || !inFront(o, x.pos, PUNCH.reach, PUNCH.cone)) return;
    const dist = dist2d(o.pos, x.pos);
    if (!best || dist < best.dist) best = { kind: 'driver', i, dist } as Target;
  });
  const held = carried(world);
  const reach = held ? PROP_KINDS[held.kind].reach : PUNCH.reach;
  for (const p of others(world, o)) {
    if (p.kind === 'officer' || !inFront(o, p.pos, p.kind === 'civ' ? reach : PUNCH.reach, PUNCH.cone))
      continue;
    const dist = dist2d(o.pos, p.pos);
    if (!best || dist < best.dist) best = { kind: 'other', p, dist };
  }
  // Eric (Dec 12): partners are fair game too (player vs player).
  world.officers.forEach((x, oi) => {
    if (x === o || !x.alive || x.away || x.seated || x.down || !inFront(o, x.pos, PUNCH.reach, PUNCH.cone))
      return;
    const dist = dist2d(o.pos, x.pos);
    if (!best || dist < best.dist) best = { kind: 'cop', oi, dist } as Target;
  });
  const t = best as Target | null;
  if (t?.kind === 'cop') {
    f.nextAt = world.t + PUNCH.recover;
    punchPartner(world, o, t.oi);
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: true,
      target: 'officer',
      ...tag(world),
    });
    return;
  }
  if (!t && dogInReach(world, o, PUNCH.reach, PUNCH.cone)) {
    f.nextAt = world.t + PUNCH.recover;
    hurtDog(world, 'punch', 'body', { x: -Math.sin(o.yaw), y: 0.3, z: -Math.cos(o.yaw) });
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: true,
      target: 'k9',
      ...tag(world),
    });
    return;
  }
  if (!t) {
    f.nextAt = world.t + PUNCH.missRecover;
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: false,
      ...tag(world),
    });
    return;
  }
  f.nextAt = world.t + PUNCH.recover;
  if (t.kind === 'other') {
    const c = t.p.kind === 'civ' ? world.civilians[t.p.i] : undefined;
    if (!c?.fighter) punched(world, o, t.p);
    else {
      c.stagger = PUNCH.stagger;
      reel(world, c.id, away(o, c.pos), HANDS.punch);
      // A horde fighter: fists wear him down, and a staggered man can go over.
      const [d0, d1] = PUNCH.damage;
      const wasStaggered = c.fighter.follow > 0 || c.fighter.missed;
      // Plan 13 step 11: something in hand (a bottle, a chair, a pool cue) hits harder.
      const prop = carried(world);
      const kind = prop ? PROP_KINDS[prop.kind] : null;
      c.hp -= world.rng.range(d0, d1) * 1.6 * (kind?.mult ?? 1);
      if (prop) carryHit(world);
      if (
        c.hp <= 0 ||
        world.rng.next() < (kind?.down ?? 0) ||
        (wasStaggered && world.rng.next() < PUNCH.knockDown * 2)
      ) {
        dropPerson(world, c.id, 'takedown', { up: !world.horde && c.hp > 0 });
        c.state = 'down';
        c.t = 0;
        world.events.push({
          t: world.t,
          type: 'civilianHit',
          id: c.id,
          zone: 'head',
          dead: false,
          by: 'officer',
          weapon: 'fist',
        });
      }
    }
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: true,
      target: t.p.id,
      ...tag(world),
    });
    if (!c) return;
    civSay(
      world,
      c,
      world.rng.pick(
        painOf(
          world,
          'hit',
          castFor(world.seed, c.id)?.hurt ?? ['Ow! What did I do?', 'Ow! Hey!', "Ow! What'd you hit me for?"],
          c.id,
        ),
      ),
    );
    return;
  }
  const si = t.i;
  asSuspect(world, si, () => {
    const d = world.driver;
    const df = driverFists(d);
    const wasStaggered = df.stagger > 0;
    const compliant = COMPLIANT.includes(d.state as (typeof COMPLIANT)[number]);
    const [d0, d1] = PUNCH.damage;
    // Fists alone never kill: they put him down.
    d.hp = Math.max(1, d.hp - world.rng.range(d0, d1));
    df.stagger = PUNCH.stagger;
    df.windAt = -1;
    df.cd = Math.max(df.cd, PUNCH.stagger);
    d.flinch = Math.max(d.flinch, PUNCH.stagger);
    d.fireCd = Math.max(d.fireCd, PUNCH.stagger);
    pushBack(world, d.pos, o, 0.4);
    const down = !compliant && ((wasStaggered && world.rng.next() < PUNCH.knockDown) || d.hp <= 1);
    world.events.push({
      t: world.t,
      type: 'punch',
      by: 'officer',
      hand: f.hand,
      phase: 'land',
      hit: true,
      target: 'driver',
      ...(compliant ? { compliant: true } : {}),
      ...(down ? { down: true } : {}),
      ...tag(world),
      ...(world.si ? { si: world.si } : {}),
    });
    if (compliant) noteCompliantHit(world, 'punch');
    if (down) knockDown(world);
    else {
      bump(world, 'anger', 10);
      if (world.rng.next() < 0.5)
        driverSay(world, world.rng.pick(painOf(world, 'hit', castLines(world, 'hurt') ?? HIT_LINES)), true);
    }
  });
}

function noteCompliantHit(world: World, how: 'punch' | 'shove'): void {
  bump(world, 'anger', 15);
  bump(world, 'panic', 10);
  world.driver.compliance = Math.max(0, world.driver.compliance - (how === 'punch' ? 15 : 5));
}

/** Off his feet: a ragdoll fall, then on the ground like a takedown. */
function knockDown(world: World): void {
  const d = world.driver;
  if (d.state === 'cuffed') return;
  const df = driverFists(d);
  df.windAt = -1;
  startRagdoll(world, 'takedown');
  setState(world, 'prone');
  d.knifeOut = false;
  driverSay(world, world.rng.pick(GRUNTS), true);
}

/** Takedown chance with the stagger bonus. */
export function takedownBonus(d: Driver, chance: number): number {
  return d.fist && d.fist.stagger > 0 ? Math.min(0.95, chance * STAGGER_TAKEDOWN) : chance;
}

/** Ticks his balance and the follow-through; call every tick for every suspect. */
export function tickDriverFists(d: Driver): void {
  if (!d.fist) return;
  d.fist.stagger = Math.max(0, d.fist.stagger - DT);
  d.fist.follow = Math.max(0, d.fist.follow - DT);
  d.fist.cd = Math.max(0, d.fist.cd - DT);
}

/** Does this standing suspect want to fight the officer with his fists right now? */
export function wantsFistFight(world: World, dist: number): boolean {
  const d = world.driver;
  if (d.intent !== 'fight' || d.gunOut || d.knifeOut || d.phoneOut || d.brawl || d.extra?.unarmed === false)
    return false;
  if (!world.officer.alive || dist > HOOK.rushFrom) return false;
  // Wound up enough: angry, or a hostile type who has stopped listening.
  return d.mood.anger >= 55 || (d.temper.kind === 'hostile' && d.compliance < 30);
}

/**
 * One tick of a fist fight with the officer: rush in, wind up the big hook (the tell), let it fly.
 * Returns the pose and heading, or null if he is not fist-fighting this tick.
 */
export function suspectFists(
  world: World,
  dist: number,
  chaseTo: (to: Vec3, speed: number) => number,
  /** `blind` or `hurt`: he fights on regardless of mood, the caller moves him, and his swings are poor. */
  force?: 'blind' | 'hurt',
): { pose: number[]; yaw: number } | null {
  const d = world.driver;
  const o = world.officer;
  const f = driverFists(d);
  const face = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
  if (f.follow > 0) {
    // Follow-through: a miss spins him half round.
    const s = f.hand === 'R' ? 1 : -1;
    // The whole body follows the fist round; a miss spins him half round.
    const spin = f.missed ? s * 1.6 * (1 - f.follow / HOOK.missFollow) : 0;
    return { pose: f.hand === 'R' ? POSES.hookR : POSES.hookL, yaw: face + s * 0.5 + spin };
  }
  const windLen = f.windLen ?? HOOK.windup;
  // A wind-up he was pulled out of (tased, tackled, dropped) is over; it never carries into a later swing.
  if (f.windAt >= 0 && world.t - f.windAt > windLen + DT * 2) f.windAt = -1;
  if (f.windAt >= 0) {
    if (world.t - f.windAt >= windLen - 1e-6) return throwHook(world, f, face);
    // Wound right back: shoulders turned away from the officer.
    return {
      pose: f.hand === 'R' ? POSES.hookWindR : POSES.hookWindL,
      yaw: face - (f.hand === 'R' ? 0.6 : -0.6),
    };
  }
  if (f.stagger > 0) return { pose: POSES.shoved, yaw: face };
  if (force) {
    // Blind or reeling: the caller walks him in; he swings once he is there.
    if (dist > HOOK.reach * 0.9) return null;
  } else {
    if (!wantsFistFight(world, dist)) {
      ladderOver(d);
      return null;
    }
    // Plan 16 N3 + Dec 19: the build-up. He squares up, paces, steps in and out, circles, feints, and
    // only charges (shoulders drop first, then a speed that builds) once he has talked himself up.
    const walk = (to: Vec3, speed: number): number => {
      fightOf(world, d).walk = true;
      return chaseTo(to, speed);
    };
    const step = ladder(world, dist, face, walk, HOOK.reach);
    if (!step.swing) return { pose: step.pose, yaw: step.yaw };
  }
  if (f.cd > 0 || d.flinch > 0) return { pose: POSES.agitated, yaw: face };
  // The tell: arm cocked back, a shout.
  f.windAt = world.t;
  f.windLen = windupSeconds(d);
  f.hand = world.rng.next() < 0.5 ? 'L' : 'R';
  f.from = { x: o.pos.x, z: o.pos.z };
  world.events.push({ t: world.t, type: 'punch', by: 'driver', hand: f.hand, phase: 'windup', hit: false });
  tellNow(world, 'swing', f.windLen);
  if (world.rng.next() < 0.6)
    driverSay(
      world,
      world.rng.pick(painOf(world, 'charging', castLines(world, 'swing') ?? SWING_LINES)),
      true,
    );
  return { pose: f.hand === 'R' ? POSES.hookWindR : POSES.hookWindL, yaw: face };
}

function throwHook(world: World, f: DriverFists, face: number): { pose: number[]; yaw: number } {
  const d = world.driver;
  const o = world.officer;
  f.windAt = -1;
  const moved = Math.hypot(o.pos.x - f.from.x, o.pos.z - f.from.z);
  const hit =
    o.alive &&
    !o.away &&
    dist2d(o.pos, d.pos) <= HOOK.reach &&
    moved <= HOOK.dodge &&
    world.rng.next() < HOOK.hit * (1 - 0.65 * blindness(d, world.t)) * (d.fight?.hurt ? 0.6 : 1);
  f.missed = !hit;
  swingThrown(d);
  f.follow = hit ? HOOK.follow : HOOK.missFollow;
  const [c0, c1] = HOOK.cd;
  f.cd = world.rng.range(c0, c1) + f.follow;
  world.events.push({
    t: world.t,
    type: 'punch',
    by: 'driver',
    hand: f.hand,
    phase: 'land',
    hit,
    ...(hit ? { target: 'officer' } : {}),
  });
  if (hit) fistOnOfficer(world, f);
  return { pose: f.hand === 'R' ? POSES.hookR : POSES.hookL, yaw: face };
}

/** A fist lands: some damage, a reel. His first two hits of a call can't put the officer down. */
function fistOnOfficer(world: World, f: DriverFists): void {
  const o = world.officer;
  const [d0, d1] = HOOK.damage;
  f.landed += 1;
  const dmg = world.rng.range(d0, d1);
  o.hp = f.landed <= 2 ? Math.max(1, o.hp - dmg) : o.hp - dmg;
  officerFistsOf(o).reel = HOOK.reel;
  const oi = world.officers.indexOf(o);
  const tagged = oi > 0 ? { oi } : {};
  const at = { x: Math.round(world.driver.pos.x * 100) / 100, z: Math.round(world.driver.pos.z * 100) / 100 };
  world.events.push({ t: world.t, type: 'officerHit', hp: o.hp, by: 'fist', at, ...tagged });
  world.events.push({ t: world.t, type: 'officerStagger', ...tagged });
  if (o.hp <= 0 && o.alive) officerFalls(world, o, world.driver.pos);
}

/** One officer's punch lands on a partner: the same hook a suspect throws, reel and all. */
function punchPartner(world: World, by: Officer, oi: number): void {
  const o = world.officers[oi]!;
  const [d0, d1] = HOOK.damage;
  o.hp -= world.rng.range(d0, d1);
  officerFistsOf(o).reel = HOOK.reel;
  reel(world, `officer:${oi}`, away(by, o.pos), HANDS.punch);
  const tagged = oi > 0 ? { oi } : {};
  const at = { x: Math.round(by.pos.x * 100) / 100, z: Math.round(by.pos.z * 100) / 100 };
  const ff = world.officers.indexOf(by);
  world.events.push({ t: world.t, type: 'officerHit', hp: o.hp, by: 'fist', at, ff, ...tagged });
  world.events.push({ t: world.t, type: 'officerStagger', ...tagged });
  if (o.hp <= 0 && o.alive) officerFalls(world, o, by.pos);
}

/** Aim wobbles while he reels from a punch (see `officerFire`). */
export const reeling = (o: Officer): boolean => (o.fist?.reel ?? 0) > 0;

/** The main suspect's own lines when he was cast as a comic type (extra suspects keep the plain ones). */
function castLines(world: World, kind: 'swing' | 'hurt'): string[] | null {
  if (world.si) return null;
  return castFor(world.seed, 'driver')?.[kind] ?? null;
}
