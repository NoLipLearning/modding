import { dist2d, type Vec3 } from '@ci/shared';
import { walkable } from '../nav';
import type { Civilian } from '../types';
import { createRng } from '../rng';
import type { World } from '../types';
import { driverSay, setState } from './actions';
import { bump } from './mood';
import { makeFighter } from '../heat';
import { civSay } from '../civilians/ai';

/** What a bystander shouts before creeping up behind the officer. */
export const FRIEND_LINE = "That's my friend! Back off!";

/**
 * Plan 13 step 6: wildcards, a rare surprise on top of the twists. At most one per call, never on
 * the ride-along or a pinned/replayed run, and always telegraphed: a tell starts at least 3 s
 * before it can fire and stays visible, so a careful officer can read it and counter it.
 *
 * - fakeQuit: hands up or kneeling on order, but one hand stays low and his head keeps turning
 *   away. Fires when you walk up within 2 m with nothing drawn, or look away for 1.5 s.
 * - secondGun: after dropping the first weapon on order, a bulge shows at his ankle. Left unwatched
 *   (or unsearched) he goes for it; a search finds it and the review credits you.
 * - tough: shirtless type, shouting. Body hits do 1/2.5 the harm and he shrugs off the first taser
 *   cycle half the time. Head hits unchanged. Unarmed: the fight is about space and tools.
 *
 * Step 12 adds three more:
 * - playsDead: the first hit that would knock him over, he drops "dead" instead. The tell: no
 *   blood pool grows and his chest keeps rising. Turn your back on him uncuffed and he gets up
 *   reaching. Cuffing him (allowed while he fakes it) counters it.
 * - friend: a buddy among the bystanders edges in behind the officer. Any order given while
 *   looking at him sends him back; reaching arm's length behind you, he jumps in swinging.
 * - runsForWeapon: a bat lies near him. He looks at it twice, then bolts for it. Standing on it
 *   first, or putting him on the ground, counters it.
 */
export type WildcardId = 'fakeQuit' | 'secondGun' | 'tough' | 'playsDead' | 'friend' | 'runsForWeapon';
export type Wildcard = {
  id: WildcardId;
  /** When the tell started (-1: not yet). */
  tellAt: number;
  /** When it fired (-1: not yet). */
  firedAt: number;
  /** Seconds the officer has been looking away from him. */
  away: number;
  /** secondGun: found in a search. */
  found?: boolean;
  /** tough: the free taser shrug has been decided. */
  shrugRolled?: boolean;
  /** friend: which bystander; runsForWeapon: where the bat lies (taken once he has it). */
  civ?: string;
  at?: Vec3;
  taken?: boolean;
};

export const WILD = {
  chance: 0.3,
  tell: 3,
  near: 2,
  away: 1.5,
  /** Further than this counts as unwatched too (secondGun). */
  far: 9,
  toughArmor: 2.5,
  shrug: 0.5,
  /** friend: how fast he edges in (m/s), and how close behind you he jumps in. */
  creep: 0.8,
  jump: 1.3,
  /** runsForWeapon: how far off the bat lies, and the officer standing this close to it guards it. */
  batAt: 5,
  guard: 1.4,
};

export const WILDCARD_TEXT: Record<WildcardId, string> = {
  fakeQuit: 'He looked like he gave up, but one hand never came all the way up.',
  secondGun: 'He had a second gun in an ankle holster.',
  tough: 'He shrugged off hits that would drop most people.',
  playsDead: 'He played dead. His chest never stopped moving.',
  friend: 'His friend kept creeping up behind the officer.',
  runsForWeapon: 'He kept looking at a bat on the ground.',
};

/** Someone who could turn out to be his friend: not a person with a part of their own in this call. */
const stranger = (w: World) => w.civilians.find((c) => !w.incident.stage?.people?.[c.id]);

/** Rolls this call's wildcard (own dice: other rolls are unchanged). */
export function rollWildcard(world: World): void {
  const o = world.opts;
  if (o.twists !== 'random' || o.rideAlong || o.horde) return;
  const rng = createRng((world.seed ^ 0x27d4eb2f) >>> 0);
  if (rng.next() >= WILD.chance) return;
  const intent = world.driver.intent;
  const crowd = !!stranger(world);
  const pool: WildcardId[] =
    intent === 'fight'
      ? [
          'tough',
          'fakeQuit',
          'secondGun',
          'playsDead',
          'runsForWeapon',
          ...(crowd ? (['friend'] as const) : []),
        ]
      : intent === 'flee'
        ? ['fakeQuit', 'secondGun', 'playsDead']
        : [];
  if (!pool.length) return;
  setWildcard(world, pool[Math.floor(rng.next() * pool.length)]!);
}

/** Sets a wildcard up (tests and the dev menu pin one). */
export function setWildcard(world: World, id: WildcardId): void {
  world.wildcard = { id, tellAt: -1, firedAt: -1, away: 0 };
  if (id === 'friend') world.wildcard.civ = stranger(world)?.id;
}

/** True while he lies there faking it (he can be cuffed like this). */
export const playingDead = (w: World): boolean =>
  w.wildcard?.id === 'playsDead' &&
  w.wildcard.tellAt >= 0 &&
  w.wildcard.firedAt < 0 &&
  w.driver.state === 'down';

/** combat.ts, on a hit that would knock him over: he drops "dead" instead (once). */
export function fakeDown(world: World, pos: Vec3): boolean {
  const wc = world.wildcard;
  if (!wc || wc.id !== 'playsDead' || wc.tellAt >= 0 || world.si) return false;
  const d = world.driver;
  d.phoneOut = false;
  setState(world, 'down');
  wc.tellAt = world.t;
  world.events.push(tag(world, 'tell'));
  world.events.push({ t: world.t, type: 'down', pos, dead: false, ragdoll: false, bleed: 0 });
  return true;
}

const tag = (w: World, phase: 'tell' | 'fire' | 'countered') => ({
  t: w.t,
  type: 'wildcard' as const,
  id: w.wildcard!.id,
  phase,
});

function startTell(world: World, line: string): void {
  const wc = world.wildcard!;
  wc.tellAt = world.t;
  world.events.push(tag(world, 'tell'));
  driverSay(world, line, true);
}

/** True once the tell has run long enough that the wildcard may fire. */
const ripe = (w: World) => w.wildcard!.tellAt >= 0 && w.t - w.wildcard!.tellAt >= WILD.tell;

/** Per tick, for the main suspect (after the twists). */
export function updateWildcard(world: World, dt: number): void {
  const wc = world.wildcard;
  if (!wc || wc.firedAt >= 0 || world.si) return;
  const d = world.driver;
  const o = world.officer;
  if (wc.id === 'playsDead') return playsDead(world, dt);
  if (wc.id === 'friend') return friend(world, dt);
  if (wc.id === 'runsForWeapon') return runsForWeapon(world);
  if (d.ragdolled || d.state === 'down') return;
  // Is the officer watching him? (inside about 50 degrees of where he looks)
  const ang = Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z));
  const off = Math.abs(Math.atan2(Math.sin(ang - o.yaw), Math.cos(ang - o.yaw)));
  const dist = dist2d(o.pos, d.pos);
  wc.away = off > 0.9 || dist > WILD.far ? wc.away + dt : 0;

  if (wc.id === 'fakeQuit') {
    const giving = d.state === 'hands_up' || d.state === 'kneeling';
    if (wc.tellAt < 0) {
      if (giving) startTell(world, world.rng.pick(['Okay, okay...', 'Fine. You got me.', 'Easy, easy...']));
      return;
    }
    if (!giving) return;
    // The tell, held the whole time: the left hand stays low at his waist, and he keeps glancing away.
    const p = d.pose.slice();
    p[6] = 0.1;
    p[7] = 0.25;
    p[8] = -0.6;
    p[5] = (p[5] ?? 0) + Math.sin(world.t * 1.7) * 0.7;
    d.pose = p;
    if (ripe(world) && ((dist < WILD.near && o.weapon === 0) || wc.away > WILD.away)) {
      fire(world);
      d.reachGun = true;
      d.beatDone = true;
      setState(world, 'reaching');
      world.events.push({ t: world.t, type: 'reach' });
      driverSay(world, 'Psych!', true);
    }
    return;
  }

  if (wc.id === 'secondGun') {
    if (wc.tellAt < 0) {
      // The tell starts once he has dropped his first weapon on order.
      if (world.events.some((e) => e.type === 'drop' && !e.si))
        startTell(world, world.rng.pick(["That's all I got!", "See? I'm unarmed!"]));
      return;
    }
    if (world.proc.searchedAt > wc.tellAt) {
      wc.found = true;
      wc.firedAt = world.t;
      world.events.push(tag(world, 'countered'));
      return;
    }
    const can = d.state === 'kneeling' || d.state === 'standing' || d.state === 'prone';
    if (can && ripe(world) && wc.away > WILD.away) {
      fire(world);
      d.reachGun = true;
      d.beatDone = true;
      setState(world, 'reaching');
      world.events.push({ t: world.t, type: 'reach' });
      driverSay(world, 'Backup piece, baby!', true);
    }
    return;
  }

  // tough: the tell is the first time he squares up out of the car.
  if (wc.tellAt < 0 && d.state === 'standing') {
    startTell(
      world,
      world.rng.pick(["I don't feel pain!", 'Hit me! I dare you!', 'I eat tasers for breakfast!']),
    );
    bump(world, 'anger', 20);
  }
}

/** Is the officer looking toward this spot (inside about 50 degrees)? */
function watching(world: World, at: { x: number; z: number }): boolean {
  const o = world.officer;
  const ang = Math.atan2(-(at.x - o.pos.x), -(at.z - o.pos.z));
  return Math.abs(Math.atan2(Math.sin(ang - o.yaw), Math.cos(ang - o.yaw))) <= 0.9;
}

function playsDead(world: World, dt: number): void {
  const wc = world.wildcard!;
  const d = world.driver;
  if (wc.tellAt < 0) return;
  if (d.state === 'cuffed') {
    wc.firedAt = world.t;
    world.events.push(tag(world, 'countered'));
    driverSay(world, 'Ow. Okay. I was resting.', true);
    return;
  }
  if (d.state !== 'down') return;
  // The tell: his chest keeps rising and falling (the client draws it), and no pool grows.
  d.bleed = 0;
  const p = d.pose.slice();
  p[2] = (p[2] ?? 0) + Math.sin(world.t * 2.6) * 0.09; // big, slow, obvious breaths
  d.pose = p;
  d.hp += dt * 0.8; // cancels the found-down slide in ai.ts: he is not hurt that badly
  const o = world.officer;
  wc.away = !watching(world, d.pos) || dist2d(o.pos, d.pos) > WILD.far ? wc.away + dt : 0;
  if (ripe(world) && wc.away > WILD.away) {
    fire(world);
    d.reachGun = true;
    d.beatDone = true;
    setState(world, 'reaching');
    world.events.push({ t: world.t, type: 'reach' });
    driverSay(world, "Surprise, I'm alive!", true);
  }
}

const friendOf = (w: World): Civilian | undefined => w.civilians.find((c) => c.id === w.wildcard!.civ);

function friend(world: World, dt: number): void {
  const wc = world.wildcard!;
  const c = friendOf(world);
  const d = world.driver;
  if (!c || c.state === 'down' || c.state === 'gone' || c.fighter) return;
  if (d.state === 'cuffed' || d.state === 'down') return;
  const o = world.officer;
  if (wc.tellAt < 0) {
    // Starts once the officer is out working his buddy.
    if (!o.seated && dist2d(o.pos, d.pos) < 8) {
      wc.tellAt = world.t;
      world.events.push(tag(world, 'tell'));
      civSay(world, c, FRIEND_LINE, true);
    }
    return;
  }
  // An order given while looking at him sends him back.
  let ordered = false;
  for (let i = world.events.length - 1; i >= 0 && world.events[i]!.t > world.t - 0.05; i--)
    if (world.events[i]!.type === 'cmd') ordered = true;
  if (ordered && watching(world, c.pos) && dist2d(o.pos, c.pos) < 10) {
    wc.firedAt = world.t;
    world.events.push(tag(world, 'countered'));
    c.goal = null;
    c.path = [];
    return;
  }
  // Edge toward a spot just behind the officer.
  const bx = o.pos.x + Math.sin(o.yaw) * 1.1;
  const bz = o.pos.z + Math.cos(o.yaw) * 1.1;
  const dx = bx - c.pos.x;
  const dz = bz - c.pos.z;
  const dl = Math.hypot(dx, dz);
  if (dl > 0.2) {
    const next = {
      x: c.pos.x + (dx / dl) * WILD.creep * dt,
      y: c.pos.y,
      z: c.pos.z + (dz / dl) * WILD.creep * dt,
    };
    if (walkable(world.level, c.pos, next)) c.pos = next;
    c.yaw = Math.atan2(-dx, -dz);
    c.goal = null;
    c.path = [];
  }
  if (ripe(world) && dist2d(c.pos, o.pos) < WILD.jump && !watching(world, c.pos)) {
    fire(world);
    joinFight(world, c);
  }
}

function runsForWeapon(world: World): void {
  const wc = world.wildcard!;
  const d = world.driver;
  const o = world.officer;
  if (wc.tellAt < 0) {
    if (d.state !== 'standing' || dist2d(o.pos, d.pos) > 9) return;
    // The bat lies off to his side, away from the officer, on open ground.
    const ax = d.pos.x - o.pos.x;
    const az = d.pos.z - o.pos.z;
    const al = Math.hypot(ax, az) || 1;
    for (const s of [1, -1]) {
      const at = {
        x: d.pos.x + (ax / al) * 2 + (-az / al) * s * WILD.batAt,
        y: 0,
        z: d.pos.z + (az / al) * 2 + (ax / al) * s * WILD.batAt,
      };
      if (!walkable(world.level, d.pos, at)) continue;
      wc.at = at;
      wc.tellAt = world.t;
      world.events.push(tag(world, 'tell'));
      return;
    }
    return;
  }
  const at = wc.at!;
  const down = d.state === 'prone' || d.state === 'cuffed' || d.state === 'down' || d.state === 'tased';
  if (wc.firedAt < 0) {
    if (down || dist2d(o.pos, at) < WILD.guard) {
      wc.firedAt = world.t;
      wc.taken = dist2d(o.pos, at) < WILD.guard;
      world.events.push(tag(world, 'countered'));
      return;
    }
    // The tell: two long looks at the bat (head turned to it), then the bolt.
    const k = world.t - wc.tellAt;
    if ((k > 0.5 && k < 1.2) || (k > 1.9 && k < 2.6)) {
      const p = d.pose.slice();
      const ang = Math.atan2(-(at.x - d.pos.x), -(at.z - d.pos.z));
      p[5] = Math.atan2(Math.sin(ang - d.yaw), Math.cos(ang - d.yaw));
      d.pose = p;
    }
    if (ripe(world) && (d.state === 'standing' || d.state === 'hands_up')) {
      fire(world);
      d.dashTo = at;
      d.beatDone = true;
      setState(world, 'flee');
      driverSay(world, 'Batter up!', true);
    }
    return;
  }
}

/** After the bolt: he picks the bat up and comes swinging, unless he is stopped first. */
export function dashArrive(world: World): void {
  const d = world.driver;
  const wc = world.wildcard;
  if (!d.dashTo || !wc) return;
  const stopped = d.state !== 'flee';
  if (stopped || dist2d(world.officer.pos, d.dashTo) < WILD.guard) {
    d.dashTo = undefined;
    if (!stopped) setState(world, 'standing');
    return;
  }
  if (dist2d(d.pos, d.dashTo) > 0.7) return;
  d.dashTo = undefined;
  wc.taken = true;
  d.knifeOut = true;
  setState(world, 'armed');
  world.events.push({ t: world.t, type: 'reach' });
}

function joinFight(world: World, c: Civilian): void {
  c.scared = true;
  world.events.push({ t: world.t, type: 'intervene', id: c.id, weapon: 'fist', phase: 'rush' });
  makeFighter(world, c, 'fist');
}

function fire(world: World): void {
  world.wildcard!.firedAt = world.t;
  world.events.push(tag(world, 'fire'));
}

/** Body-hit damage after the tough guy's shrug (head hits pass through unchanged). */
export function wildDamage(world: World, zone: string, dmg: number): number {
  const wc = world.wildcard;
  if (!wc || wc.id !== 'tough' || world.si || zone === 'head') return dmg;
  return dmg / WILD.toughArmor;
}

/** True when the tough guy shrugs off this taser cycle (only ever the first, half the time). */
export function shrugsTaser(world: World): boolean {
  const wc = world.wildcard;
  if (!wc || wc.id !== 'tough' || world.si || wc.shrugRolled) return false;
  wc.shrugRolled = true;
  if (world.driver.tasedCount > 0 || world.rng.next() >= WILD.shrug) return false;
  if (wc.firedAt < 0) fire(world);
  driverSay(world, 'Is that all you got?!', true);
  return true;
}
