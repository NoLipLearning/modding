import { lyingPose } from '../tended';
import { swaying } from '../woozy';
import { getsUp } from '../bleed';
import { reeling } from '../carHit';
import { blinded } from '../handsOn';
import { FALLS, dropPerson, type Blow, type Weapon } from '../bodies';
import {
  LIMP_PACE,
  limpPose,
  onFeet,
  setOff,
  strideAmount,
  strideRate,
  strideUnder,
  WALK_FROM,
} from '../gait';
import {
  CIVILIAN_BEHAVIORS,
  damp,
  dist2d,
  wrapAngle,
  type CivilianBehavior,
  type CivilianDef,
  type OrderId,
  type Vec3,
  type Zone,
  spotOf,
} from '@ci/shared';
import { civilianHint, makeBrain } from '../brain';
import { hashSeed } from '../modifiers';
import { POSES } from '../skeleton';
import { above, lineOfSight } from '../raycast';
import { findPath } from '../nav';
import { walkStep } from '../walk';
import { heldUp, onward } from './onward';
import { freeSpot } from '../personalSpace';
import { pointAt } from '../points';
import { fireTwist } from '../driver/twists';
import { DT, type Civilian, type CivState, type World } from '../types';
import { painOf } from '../driver/yelps';
import { CIV_LINES } from './lines';
import { chooseHelper } from './assist';
import { sceneSafe } from '../emsPatient';
import { onGurney } from '../ems';
import { bystanderBeat } from '../dialogue/beats';
import { promptDue } from '../dialogue/silence';
import { say } from '../dialogue/floor';
import { talkedOut } from '../scene';
import { endDoing, layBeats, stageTick, turnToTalk, walkedFor } from '../stage';
import { shotAtWheel } from '../stopCar';
import { inPile, updatePile } from '../driver/pile';
import { PULL, pulledTo, updatePull } from '../driver/pull';
import { seedOf, staggerPose, swayTo, twitchPose } from '../unsteady';

const RADIUS = 0.28;
const WALK = 1.35;
const RUN = 3.6;
/** Times an order must be given before a reluctant civilian obeys. */
const NEEDS: Record<CivilianBehavior, number> = { calm: 1, panic: 1, freeze: 1, film: 2, refuse: 3 };

function rollBehavior(world: World, def: CivilianDef): CivilianBehavior {
  if (world.opts.driverMode === 'asHappened') return def.asHappened;
  let r = world.rng.next();
  for (const b of CIVILIAN_BEHAVIORS) {
    const p = def.odds[b] ?? 0;
    if (r < p) return b;
    r -= p;
  }
  return def.asHappened;
}

/** A comic walk-on (a civilian with a `chance`) is there only on a run that rolls twists, by the seed alone. */
function walksOn(world: World, def: { id: string; chance?: number }): boolean {
  if (def.chance === undefined || def.chance >= 1) return true;
  return (
    world.opts.twists === 'random' && (hashSeed(`gag:${world.seed}:${def.id}`) % 1000) / 1000 < def.chance
  );
}

/** Builds the call's civilians and logs how each one was rolled. */
export function createCivilians(world: World): Civilian[] {
  const taken: Vec3[] = [];
  return (world.incident.civilians ?? [])
    .filter((def) => (!def.twist || world.twists.includes(def.twist)) && walksOn(world, def))
    .map((def) => place(world, def, taken, rollBehavior(world, def)));
}

/** Somebody who joins the call as it starts, because there are more officers on it (crew.ts). */
export function arriveLate(world: World, def: CivilianDef): void {
  const taken = world.civilians.filter((c) => c.state !== 'gone').map((c) => c.pos);
  world.civilians.push(place(world, def, taken, def.asHappened));
}

function place(world: World, def: CivilianDef, taken: Vec3[], behavior: CivilianBehavior): Civilian {
  const p = pointAt(world, spotOf(def.id)) ?? pointAt(world, def.start);
  if (!p) throw new Error(`level ${world.level.id} has no point "${def.start}" for civilian ${def.id}`);
  if (!pointAt(world, def.exit))
    throw new Error(`level ${world.level.id} has no point "${def.exit}" for civilian ${def.id}`);
  // Only somebody who walks in on the call gives way: the others stand where the call has them.
  const pos = def.chance === undefined ? { ...p } : freeSpot(world, p, taken);
  taken.push(pos);
  world.events.push({ t: 0, type: 'civilian', id: def.id, behavior });
  const pose = POSES.idle;
  return {
    id: def.id,
    name: def.name,
    behavior,
    state: 'idle' as CivState,
    t: 0,
    pos,
    yaw: 0,
    hp: 100,
    pose: pose.slice(),
    blend: pose.slice(),
    path: [],
    goal: null,
    told: {},
    scared: false,
    phoneOut: false,
    speakAt: 0,
    runPhase: 0,
    stagger: 0,
    brain: makeBrain(world.seed, `civ:${def.id}`, civilianHint(behavior)),
  };
}

const HURT_BY = {
  pistol: 'shot',
  taser: 'tased',
  spray: 'sprayed',
  beanbag: 'hit',
  car: 'hit',
  fist: 'hit',
} as const;

/** Hurt, but nobody was shot: the lines that say neither that nor blood. */
const STUNG = CIV_LINES.hurt.filter((l) => !/shot|hit!|blood/.test(l));
/** What a bystander yells when this lands on them. */
export const stungLine = (world: World, c: Civilian, weapon: Weapon): string =>
  world.rng.pick(painOf(world, HURT_BY[weapon], weapon === 'pistol' ? CIV_LINES.hurt : STUNG, c.id));

export const civActive = (c: Civilian) => c.state !== 'gone' && c.state !== 'down';

/** The same remark twice is a person; the same remark eight times is a broken record. */
const SAY_AGAIN = 2;
function saidEnough(world: World, c: Civilian, text: string): boolean {
  let n = 0;
  for (const e of world.events) if (e.type === 'speak' && e.civ === c.id && e.text === text) n++;
  return n >= SAY_AGAIN;
}

export function civSay(world: World, c: Civilian, text: string, force = false): void {
  if (!force && world.t < c.speakAt) return;
  c.speakAt = world.t + 6 + world.rng.range(0, 4);
  // Leave space for an overdue suspect prompt. Direct replies and alarms still take priority.
  if (!force && promptDue(world)) return;
  if (!force && (talkedOut(world) || saidEnough(world, c, text))) return;
  say(
    world,
    { type: 'speak', who: 'civilian', civ: c.id, text },
    force ? { beat: bystanderBeat(world) } : { how: 'remark' },
  );
}

export function setState(world: World, c: Civilian, s: CivState): void {
  if (c.state === s) return;
  c.state = s;
  c.t = 0;
  // Knocked down in the pile he hangs on to the fish.
  endDoing(world, c, s !== 'walk' && !(s === 'down' && inPile(world, c)));
}

/** Starts walking (or running) to a point along a path around walls; returns false if there's no way. */
function walkTo(world: World, c: Civilian, to: Vec3, goal: Civilian['goal']): boolean {
  const path = findPath(world.level, c.pos, to);
  if (!path) return false;
  c.path = path;
  c.goal = goal;
  setState(world, c, 'walk');
  c.phoneOut = false;
  return true;
}

function frightened(world: World, c: Civilian): boolean {
  const until = world.incident.civilians?.find((d) => d.id === c.id)?.until;
  if (until && !world.mission.flags.includes(until)) return false;
  const now = world.events.filter((e) => e.t >= world.t - DT / 2);
  if (now.some((e) => e.type === 'shot' || e.type === 'taser' || (e.type === 'door' && e.how === 'kick')))
    return true;
  const d = world.driver;
  return (
    (d.gunOut || d.knifeOut) &&
    dist2d(c.pos, d.pos) < 10 &&
    lineOfSight(world, above(world, c.pos, 1.5), above(world, d.pos, 1.3))
  );
}

/** On hands and knees again after being knocked flat: whatever they were up to, now they are scared. */
export function civUp(world: World, c: Civilian): void {
  delete c.fighter;
  if (inPile(world, c)) {
    // Only bowled over in the pile: straight back into it, fish in hand.
    c.state = 'idle';
    c.t = 0;
    return;
  }
  setState(world, c, 'idle');
  onScared(world, c);
}

/** Curled up on their knees, hands by their head. Half way to standing they would hang in the air. */
const COWER = POSES.kneel.map((v, i) => (i > 5 && i < 12 ? v + ((POSES.handsUp[i] ?? 0) - v) * 0.55 : v));

/** Their way out of the call: beside anybody who is standing there, not inside them. */
function wayOut(world: World, c: Civilian): Vec3 {
  const def = world.incident.civilians!.find((d) => d.id === c.id)!;
  const there = world.civilians.filter((o) => o !== c && o.state !== 'gone' && o.state !== 'walk');
  return freeSpot(
    world,
    pointAt(world, def.exit)!,
    there.map((o) => o.pos),
  );
}

/** Off to the way out, or back `to` where they were, without a word (crew.ts). */
export const stroll = (world: World, c: Civilian, to: Vec3 | null): boolean =>
  walkTo(world, c, to ?? wayOut(world, c), to ? 'come' : 'leave');
/** Stopped on the way: they stand there. */
export function holdUp(world: World, c: Civilian): void {
  c.path = [];
  c.goal = null;
  setState(world, c, 'idle');
}

function onScared(world: World, c: Civilian): void {
  c.scared = true;
  civSay(world, c, world.rng.pick(painOf(world, 'scared', CIV_LINES.scared[c.behavior], c.id)), true);
  if (c.state === 'walk' && c.goal === 'leave') return;
  switch (c.behavior) {
    case 'panic': {
      const exit = wayOut(world, c);
      if (!walkTo(world, c, exit, 'flee')) setState(world, c, 'cower');
      break;
    }
    case 'film':
      break; // keeps filming
    case 'refuse':
      setState(world, c, 'handsUp');
      break;
    default:
      setState(world, c, 'cower');
  }
}

const idleLines = (world: World, c: Civilian): readonly string[] =>
  world.incident.civilians?.find((d) => d.id === c.id)?.say ?? CIV_LINES.idle[c.behavior];

/** One tick for every civilian: react, walk, pose. */
export function updateCivilians(world: World): void {
  const aid = chooseHelper(world, sceneSafe, lineOfSight);
  updatePull(world);
  updatePile(world);
  for (const c of world.civilians) {
    c.t += DT;
    if (c.state === 'gone' || c.fighter) continue;
    if (onGurney(world, c.id)) {
      delete c.stride;
      continue;
    }
    if (c.sent && c.state !== 'down') {
      delete c.sent;
      stroll(world, c, null);
    }
    const from = { ...c.pos };
    const blind = blinded(world, c.id);
    if (!blind && c.state !== 'down' && !c.scared && frightened(world, c)) onScared(world, c);
    const o = world.officer;
    const toOfficer = Math.atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
    const near = dist2d(o.pos, c.pos) < 9 && o.alive;
    const twist = world.incident.civilians?.find((d) => d.id === c.id)?.twist;
    if (twist && near) fireTwist(world, twist);
    const gag = world.incident.civilians?.find((d) => d.id === c.id)?.gag;
    if (gag && near && !world.events.some((e) => e.type === 'twist' && e.id === 'gag' && e.text === gag))
      world.events.push({ t: world.t, type: 'twist', id: 'gag', text: gag });
    const pace = c.sore ? LIMP_PACE : 1;
    const drag = pulledTo(world, c.id);
    const piled = (c.state === 'idle' || (drag && c.state === 'argue')) && !blind ? inPile(world, c) : null;
    let target = POSES.idle;
    let yawT = c.yaw;
    if (aid?.helper === c && (c.state === 'idle' || c.state === 'cower')) {
      target = POSES.assist;
      yawT = Math.atan2(aid.patient.pos.x - c.pos.x, aid.patient.pos.z - c.pos.z);
    } else if (piled) {
      target = piled.pose;
      yawT = piled.yaw;
      if (piled.to)
        yawT = walkStep(world, c.pos, [{ ...piled.to, y: c.pos.y }], drag ? PULL.speed : WALK, RADIUS).yaw;
      if (drag && piled.to) yawT = piled.yaw;
    } else if (!blind)
      switch (c.state) {
        case 'idle': {
          // The call's stage has them busy with something: they keep at it.
          const staged = c.scared ? null : stageTick(world, c, WALK * pace, RADIUS);
          if (staged) {
            target = staged.pose;
            yawT = turnToTalk(c, staged.yaw);
            if (near && world.rng.next() < DT * 0.12) civSay(world, c, world.rng.pick(idleLines(world, c)));
            break;
          }
          if (near) yawT = toOfficer;
          yawT = turnToTalk(c, yawT);
          if (near && c.behavior === 'film' && !c.scared) {
            setState(world, c, 'film');
            c.phoneOut = true;
          } else if (near && c.behavior === 'refuse' && !c.scared) setState(world, c, 'argue');
          if (near && world.rng.next() < DT * 0.12) civSay(world, c, world.rng.pick(idleLines(world, c)));
          break;
        }
        case 'film':
        case 'argue':
          target = c.state === 'film' ? POSES.holdPhone : POSES.agitated;
          yawT = c.state === 'argue' ? turnToTalk(c, toOfficer) : toOfficer;
          if (near && world.rng.next() < DT * 0.2) civSay(world, c, world.rng.pick(idleLines(world, c)));
          break;
        case 'handsUp':
          target = POSES.handsUp;
          yawT = toOfficer;
          break;
        case 'cower':
        case 'kneel':
          target = POSES.kneel;
          if (c.state === 'cower') target = COWER;
          if (swaying(world, c.id)) target = POSES.idle;
          yawT = toOfficer;
          break;
        case 'down':
          target = lyingPose(world, c.id, c.pos);
          break;
        case 'walk':
          target = c.goal === 'flee' ? POSES.run : POSES.idle;
          yawT = stepAlong(world, c, (c.goal === 'flee' ? RUN : WALK) * pace);
          break;
      }
    const d = world.driver;
    if (!piled && d.brawl === c.id && (c.state === 'idle' || c.state === 'argue')) {
      // In the fight: squared up to the suspect, reeling when a punch lands.
      yawT = Math.atan2(d.pos.x - c.pos.x, d.pos.z - c.pos.z);
      target = c.stagger > 0 ? mix(POSES.agitated, POSES.kneel, 0.35) : POSES.agitated;
    }
    c.stagger = Math.max(0, c.stagger - DT);
    c.yaw = wrapAngle(c.yaw + wrapAngle(yawT - c.yaw) * (1 - Math.exp(-6 * DT)));
    for (let i = 0; i < target.length; i++)
      c.blend[i] = damp(c.blend[i] ?? 0, target[i] ?? 0, piled?.k ?? 7, DT);
    const out = c.blend.slice();
    // Whatever moves them (fleeing, leaving, walked about by the call), the legs step with it.
    // Shoved or blind, it is not their own doing, but their feet still have to keep up.
    const push = reeling(world, c.id) ? world.going?.[c.id] : undefined;
    const speed = Math.max(dist2d(c.pos, from) / DT, push ? Math.hypot(push.vx, push.vz) : 0);
    const stepping = !!c.stride;
    delete c.stride;
    const loose = c.stage?.walk?.stagger ?? 0;
    if (c.state !== 'down' && speed > WALK_FROM && speed < 12 && (c.blend[0] ?? 0) > 0.75) {
      if (!stepping) c.runPhase = setOff(c.runPhase);
      c.runPhase += DT * strideRate(speed);
      const limp = c.sore ?? (c.stage?.walk?.limp ? 'L' : undefined);
      c.stride = {
        phase: c.runPhase,
        amt: strideAmount(speed),
        ...(limp ? { limp } : {}),
        ...(loose ? { loose } : {}),
      };
    }
    const sway = swayTo(c, c.stride ? loose : 0);
    strideUnder(out, c.stride, () => {
      if (c.sore && onFeet(out)) limpPose(out, c.sore, c.stride ? c.runPhase : null);
      if (sway) staggerPose(out, seedOf(c.id), world.t, sway, walkedFor(world, c));
      layBeats(world, c, out);
    });
    if (c.state !== 'down') twitchPose(out, seedOf(c.id), world.t, c.stage?.twitch ?? 0);
    c.pose = out;
  }
}

/** Blend of two poses. */
const mix = (a: readonly number[], b: readonly number[], k: number) =>
  a.map((v, i) => v + ((b[i] ?? 0) - v) * k);

/** Walks along the path; opens closed (unlocked) doors in the way. Returns the facing to turn to. */
function stepAlong(world: World, c: Civilian, speed: number): number {
  if (!c.path.length) return arrive(world, c);
  const { yaw } = walkStep(world, c.pos, c.path, speed, RADIUS);
  if (c.left !== undefined && heldUp(world, c)) {
    c.path = [];
    return arrive(world, c);
  }
  return yaw;
}

function arrive(world: World, c: Civilian): number {
  const goal = c.goal;
  c.goal = null;
  if (goal === 'leave' || goal === 'flee') {
    if (c.left === undefined) world.events.push({ t: world.t, type: 'civilianLeft', id: c.id });
    c.left ??= world.t;
    const on = onward(world, c);
    delete c.leaving;
    if (!on) setState(world, c, 'gone');
    else {
      c.path = on;
      c.goal = goal;
    }
  } else setState(world, c, 'idle');
  return c.yaw;
}

/** Somebody has calmed them down (the K9): off the floor, and they listen the first time from now on. */
export function civSettle(world: World, c: Civilian): void {
  c.scared = false;
  if (c.behavior === 'panic' || c.behavior === 'freeze') c.behavior = 'calm';
  if (c.state === 'cower') setState(world, c, 'idle');
}

/** Gets the phone out and films the officer, unless they are busy running or lying down. */
export function civFilm(world: World, c: Civilian): void {
  if (c.state !== 'idle' && c.state !== 'argue' && c.state !== 'cower') return;
  setState(world, c, 'film');
  c.phoneOut = true;
}

/** An order aimed at a civilian. Reluctant people need telling more than once. */
export function civilianOrder(world: World, c: Civilian, id: OrderId): void {
  if (!civActive(c)) return;
  const n = (c.told[id] = (c.told[id] ?? 0) + 1);
  const ok = n >= NEEDS[c.behavior] || (c.scared && c.behavior !== 'refuse');
  const o = world.officer;
  switch (id) {
    case 'leave':
    case 'comeHere': {
      if (!ok) {
        civSay(
          world,
          c,
          world.rng.pick(id === 'leave' && c.behavior === 'refuse' ? CIV_LINES.refuseLeave : CIV_LINES.stall),
          true,
        );
        return;
      }
      const to =
        id === 'leave'
          ? wayOut(world, c)
          : (() => {
              // Stop a step short of the officer, on their side.
              const dx = c.pos.x - o.pos.x;
              const dz = c.pos.z - o.pos.z;
              const l = Math.hypot(dx, dz) || 1;
              return { x: o.pos.x + (dx / l) * 1.2, y: 0, z: o.pos.z + (dz / l) * 1.2 };
            })();
      // Off the call already and on their way: that is what they are doing.
      if (id === 'leave' && c.left !== undefined && c.state === 'walk') return;
      if (walkTo(world, c, to, id === 'leave' ? 'leave' : 'come'))
        civSay(world, c, world.rng.pick(id === 'leave' ? CIV_LINES.comply : CIV_LINES.come), true);
      return;
    }
    case 'getBack': {
      if (!ok && c.behavior === 'refuse') {
        civSay(world, c, world.rng.pick(CIV_LINES.stall), true);
        return;
      }
      const dx = c.pos.x - o.pos.x;
      const dz = c.pos.z - o.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      const to = { x: c.pos.x + (dx / l) * 2.5, y: 0, z: c.pos.z + (dz / l) * 2.5 };
      if (walkTo(world, c, to, 'back')) civSay(world, c, world.rng.pick(CIV_LINES.comply), true);
      return;
    }
    case 'hands':
    case 'stop':
      c.path = [];
      c.goal = null;
      c.phoneOut = false;
      setState(world, c, 'handsUp');
      civSay(world, c, 'Okay! Okay!', true);
      return;
    case 'ground':
    case 'knees':
      c.path = [];
      c.goal = null;
      c.phoneOut = false;
      setState(world, c, 'kneel');
      civSay(world, c, world.rng.pick(CIV_LINES.comply), true);
      return;
    default:
      civSay(world, c, world.rng.pick(CIV_LINES.confused), true);
  }
}

/** A civilian hit by a round (or a taser). They go down and stay down. */
export function damageCivilian(
  world: World,
  c: Civilian,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon,
  blow?: Blow,
): void {
  c.hp -= dmg;
  const dead = c.hp <= 0;
  c.path = [];
  c.goal = null;
  c.phoneOut = false;
  shotAtWheel(world, c);
  // Winded or stung, not wounded: they get up again. A rioter is out of it either way.
  dropPerson(world, c.id, FALLS[weapon], {
    zone,
    blow,
    dead,
    up: !world.horde && getsUp(world, c.id, zone, weapon, dead, blow),
  });
  setState(world, c, 'down');
  // Plan 13: a bystander who joined the fight is no longer a bystander (armed: fair game).
  const iv =
    c.fighter && !world.horde
      ? { intervener: c.fighter.weapon === 'fist' ? ('unarmed' as const) : ('armed' as const) }
      : {};
  world.events.push({ t: world.t, type: 'civilianHit', id: c.id, zone, dead, by, weapon, ...iv });
  if (!dead) civSay(world, c, stungLine(world, c, weapon), true);
}
