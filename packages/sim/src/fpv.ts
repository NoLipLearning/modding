import { clamp, damp, dist2d, heightAt, lerp, wrapAngle, type Box, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { chase, driverSay, setState } from './driver/actions';
import { standUp } from './driver/struggle';
import { roll } from './fpvDice';
import { CAR_ROOF } from './ragdoll/carSolid';
import { netEvery, NET_MAX, NET_START, netOpen, rescue, shootNet, updateNets, type NetShot } from './fpvNets';
import { blunder, helperWalk, runsInNet, type Rescue } from './fpvNetActs';
import { fpvPose, HOP, SPIN, VARIANTS, type FpvMode } from './fpvPoses';
import {
  OPEN_S,
  openDrone,
  TOUR_DROPS,
  TOUR_DUCKS,
  TOUR_S,
  TOUR_SWAT,
  tourDrone,
  tourRunner,
  turnTo,
} from './fpvTour';
import { raiseFlag } from './mission';
import { walkable } from './nav';
import { startRagdoll } from './ragdoll/control';
import { P } from './ragdoll/body';
import { geometryNow } from './stopCar';
import { allSuspects, asSuspect } from './suspects';
import { pointAt } from './points';
import { newCar } from './vehicle';
import { DT, type Driver, type PlayerInput, type World } from './types';

/**
 * The drone call: the officer stands at the car with the goggles on and flies a small racing drone round two
 * shoplifters on the run. First it flies itself (`fpvTour.ts`), then the player has it. It can't hurt anyone:
 * close to a person it is pushed off sideways. Everything rolled in here has its own dice, so both co-op players
 * get the same chase.
 *
 * In co-op every officer flies one. The host's is `world.fpv` itself, the others are its `wing`; `asPilot` puts
 * another one in its place for a moment, so everything below is written for one drone. More drones make it harder:
 * see `CREW`.
 */
/** What the two of them say to each other. */
type PairLine = 'hug' | 'statue' | 'shield' | 'up' | 'sneak' | 'split';
export type FpvEnd = 'dropped' | 'battery' | 'netted';
export type FpvPhase = 'open' | 'tour' | 'fly' | 'fall' | 'done';
type Runner = {
  mode: FpvMode;
  /** Which way of doing it (see `VARIANTS`), and the last one used per mode, so none comes twice in a row. */
  v: number;
  last: Partial<Record<FpvMode, number>>;
  /** Under a net since then; 0 when not. */
  net: number;
  /** How many tries at getting them out it has had so far, and which way of fighting it they start with. */
  pulls: number;
  fit: number;
  /** When this mode began and when it is over. */
  at: number;
  until: number;
  /** What is still in the bag. */
  bag: string[];
  /** No close pass counts on this one before then. */
  safe: number;
  spokeAt: number;
  goal: Vec3 | null;
  /** 0 calm (as calm as it gets) to 1. */
  panic: number;
  /** Lines used so far, per list. */
  used: Record<string, number>;
  /** Caught, hurt or gone: not part of the chase any more. */
  out: boolean;
};
/** One drone: what belongs to its own pilot. The rest of `Fpv` is the chase, which they share. */
export type Flight = {
  pos: Vec3;
  vel: Vec3;
  /** The picture's own angles: yaw and pitch as an officer's, roll positive to the left. */
  yaw: number;
  pitch: number;
  roll: number;
  /** How far the body leans, forward and to the right (radians). */
  tilt: { f: number; r: number };
  throttle: number;
  /** How bad the picture is, 0 to 1. */
  snow: number;
  /** Wrecked: the next one is up then. */
  spareAt: number;
  swipes: number;
  /** Last close pass, for the words on screen. */
  close: { at: number; d: number; si: number; items: number; both: boolean } | null;
  bumpAt: number;
  /** Nets loaded, and when the last one went. */
  ammo: number;
  shotAt: number;
  fireHeld: boolean;
  /** Close passes in a row, each soon after the last. */
  combo: number;
  best: number;
};
export type Fpv = Flight & {
  phase: FpvPhase;
  /** When this phase began. */
  at: number;
  /** The other officers' drones: officer 1's first. */
  wing: Flight[];
  /** 1 full, 0 flat: they all went up together, so it is one clock for everybody. */
  battery: number;
  /** Wrecked so far, everybody's together. */
  lost: number;
  dice: number;
  runners: [Runner, Runner];
  /** Things in each bag at the start. */
  full: number;
  /** Co-op: the two run different ways until then (0: they are together), and when they do it next. */
  apart: number;
  apartAt: number;
  told: number;
  /** In the air, and how many landed on somebody. */
  nets: NetShot[];
  /** One that is coming off somebody: pulled away by `by`, or down over that one's own head (`on`). */
  shed: { at: number; until: number; from: 0 | 1; by: 0 | 1 | -1; on: boolean; to: Vec3 } | null;
  caught: number;
  score: number;
  /** Won: it holds itself up and circles them, instead of falling out of the sky with a flat battery. */
  held: boolean;
  skip: boolean;
  /** How it ended. */
  why: FpvEnd | null;
  /** The last thing they did as a pair, and what the other one still has to say about it. */
  gag: number;
  /** How many times they have split up. */
  parted: number;
  answer: { at: number; i: 0 | 1; kind: PairLine } | null;
};

/** Seconds of flying the player gets from one charge. */
export const FPV_BATTERY_S = 110;
/** What one of them costs the department. */
export const FPV_PRICE = 4200;
/** Nobody can take the first flight away before this (seconds). */
export const FPV_SKIP_AFTER = 4;
/** The same for the opening. */
export const FPV_OPEN_SKIP = 1.5;
/** A pass this close (m, from the body) and this fast (m/s) counts. */
const SWIPE_M = 1.9;
const SWIPE_SPEED = 5.5;
/** It never gets nearer to somebody than this (m). */
const PERSON_R = 0.55;
const DRONE_R = 0.17;
/** Shoulder to shoulder (m). */
const BESIDE_M = 0.95;
const G = 9.81;
const CEILING = 16;
const SPARE_S = 1.5;
/** The next pass within this many seconds goes on the same streak. */
const COMBO_S = 7;

/**
 * What each drone past the first adds, so more officers have more to do and not less (Eric, Dec 26: harder in co-op):
 * more in the bags, quicker feet, nets that take longer to load and are off sooner (`fpvNets.ts`), and a better
 * chance that the bag swung at a drone that hangs still knocks it out of the air. They also run apart for a while.
 * Nobody starts with a net loaded then: two at once would be over in a second.
 */
const CREW = { loot: 4, pace: 0.22, swat: 0.25, first: 9, apart: 13, together: 8 } as const;
/** Two drones nearer than this touch (m), and meeting this fast (m/s) neither flies on. */
const CLASH_M = 0.42;
const CLASH_HARD = 11;

const newFlight = (pos: Vec3): Flight => ({
  pos,
  vel: { x: 0, y: 0, z: 0 },
  yaw: 0,
  pitch: -0.1,
  roll: 0,
  tilt: { f: 0, r: 0 },
  throttle: 0,
  snow: 0,
  spareAt: 0,
  swipes: 0,
  close: null,
  bumpAt: -9,
  ammo: NET_START,
  shotAt: -9,
  fireHeld: false,
  combo: 0,
  best: 0,
});
const FLIGHT = Object.keys(newFlight({ x: 0, y: 0, z: 0 })) as (keyof Flight)[];
const flightOf = (f: Flight): Flight => Object.fromEntries(FLIGHT.map((k) => [k, f[k]])) as Flight;

/** Officers with a drone in the air: not somebody who lost the line, nor the computer's own officer. */
const pilots = (world: World): number[] =>
  world.officers.flatMap((o, i) => (o.away || o.ai || i > world.fpv!.wing.length ? [] : [i]));
/** How many drones past the first. */
export const wingmen = (world: World): number => Math.max(0, pilots(world).length - 1);

/** Runs `fn` with officer `k`'s drone as `world.fpv`, and as that officer. */
function asPilot<T>(world: World, k: number, fn: () => T): T {
  if (!k) return fn();
  const f = world.fpv!;
  const host = flightOf(f);
  const from = world.events.length;
  const [o, tag] = [world.officer, world.oiTag];
  Object.assign(f, f.wing[k - 1]);
  world.officer = world.officers[k]!;
  world.oiTag = k;
  try {
    return fn();
  } finally {
    f.wing[k - 1] = flightOf(f);
    Object.assign(f, host);
    world.officer = o;
    world.oiTag = tag;
    for (let i = from; i < world.events.length; i++) world.events[i]!.oi = k;
  }
}

/** Everybody on the call has a drone, and the bags hold enough for all of them. */
function crewUp(world: World, f: Fpv): void {
  const n = world.officers.filter((o) => !o.ai).length - 1;
  if (f.wing.length >= n) return;
  while (f.wing.length < n) f.wing.push(newFlight({ ...f.pos }));
  for (const x of [f, ...f.wing]) if (!x.swipes) x.ammo = 0;
  if (f.phase !== 'open' && f.phase !== 'tour') return;
  const { loot } = world.incident.fpv!;
  const full = loot.driver.length + CREW.loot * n;
  f.runners.forEach((r, i) => {
    const list = loot[i ? 'extra1' : 'driver'];
    for (let k = f.full; k < full; k++) r.bag.unshift(list[k % list.length]!);
  });
  f.full = full;
}

const newRunner = (bag: readonly string[]): Runner => ({
  mode: 'run',
  v: 0,
  last: {},
  net: 0,
  pulls: 0,
  fit: 0,
  at: 0,
  until: 0,
  bag: [...bag],
  safe: 0,
  spokeAt: -9,
  goal: null,
  panic: 0.4,
  used: {},
  out: false,
});

export const who = (world: World, i: number): Driver | undefined => allSuspects(world)[i];
const live = (world: World) => world.fpv && world.fpv.phase !== 'done';
/** The pilot has the goggles on: his keys go to the drone. */
export const fpvFlying = (world: World): boolean => !!live(world);

export function placeFpv(world: World): void {
  const def = world.incident.fpv;
  if (!def || world.extras.length < 1) return;
  // His own car, that he flies it from.
  const park = pointAt(world, 'patrolCar');
  if (park) world.cars.push({ ...newCar('unit', { ...park, y: 0 }, Math.PI / 2), suv: true });
  // Back to the car, face to the camera, for the opening.
  world.officer.yaw = -Math.PI / 2;
  world.fpv = {
    ...newFlight(openDrone(0, world.officer.pos)),
    phase: 'open',
    at: 0,
    wing: [],
    battery: 1,
    lost: 0,
    dice: (world.seed ^ 0x0f9d7a31) >>> 0,
    runners: [newRunner(def.loot.driver), newRunner(def.loot.extra1)],
    told: 0,
    full: Math.max(def.loot.driver.length, def.loot.extra1.length),
    apart: 0,
    apartAt: 0,
    nets: [],
    shed: null,
    caught: 0,
    score: 0,
    held: false,
    skip: false,
    why: null,
    gag: GAGS.length,
    parted: 0,
    answer: null,
  };
  for (const i of [0, 1] as const)
    asSuspect(world, i, () => {
      const d = world.driver;
      const p = tourRunner(i, 0);
      d.pos = { x: p.x, y: heightAt(world.level, p.x, p.z), z: p.z };
      d.yaw = p.yaw;
      d.intent = 'flee';
      d.fledOnce = true;
      d.beatDone = true;
      setState(world, 'flee');
    });
}

function phase(world: World, to: FpvPhase): void {
  const f = world.fpv!;
  f.phase = to;
  f.at = world.t;
  world.events.push({ t: world.t, type: 'fpvPhase', to });
}

const pick = (r: Runner, key: string, list: readonly string[]): string => {
  const n = r.used[key] ?? 0;
  r.used[key] = n + 1;
  return list[n % list.length]!;
};

export function yell(
  world: World,
  i: 0 | 1,
  kind: 'swipe' | 'hide' | 'swat' | 'netted' | 'help' | 'hood' | Rescue | PairLine,
  cut = false,
): void {
  const f = world.fpv!;
  const r = f.runners[i];
  if (world.t - r.spokeAt < (cut ? 1.8 : 4)) return;
  r.spokeAt = world.t;
  const said = world.incident.fpv![kind][i ? 'extra1' : 'driver'];
  // What he answers to being told to split up only fits what she said: line by line, not whichever.
  const text = kind === 'split' ? said[(world.seed + f.parted) % said.length]! : pick(r, kind, said);
  asSuspect(world, i, () =>
    say(world, { type: 'speak', who: 'driver', text }, { how: cut ? 'cut' : 'remark' }),
  );
}

/** One thing falls out of the bag and bounces a little way along. */
export function drop(world: World, i: 0 | 1): void {
  const r = world.fpv!.runners[i];
  const item = r.bag.pop();
  const d = who(world, i);
  if (!item || !d) return;
  const a = d.yaw + Math.PI + (roll(world.fpv!) - 0.5) * 1.8;
  const x = d.pos.x + Math.sin(a) * 0.6;
  const z = d.pos.z + Math.cos(a) * 0.6;
  world.litter = [
    ...(world.litter ?? []),
    { item, pos: { x, y: heightAt(world.level, x, z) + 0.01, z }, ry: roll(world.fpv!) * 6.28 },
  ];
}

export function mode(world: World, r: Runner, m: FpvMode, secs: number, v?: number): void {
  const n = (VARIANTS as Partial<Record<FpvMode, number>>)[m] ?? 1;
  if (n > 1) {
    const was = r.last[m];
    r.v = Math.floor(roll(world.fpv!) * (was === undefined ? n : n - 1));
    if (was !== undefined && r.v >= was) r.v++;
    r.last[m] = r.v;
  } else r.v = 0;
  if (v !== undefined) r.last[m] = r.v = v;
  r.mode = m;
  r.at = world.t;
  r.until = world.t + secs;
}

/**
 * Down they go, always as a loose body. `over`: their own feet, forward. `back`: over backward. `flop`: a dive with
 * the feet off the ground. `roll`: turned round and laid out sideways. `dir`: thrown that way instead.
 */
export function trip(
  world: World,
  i: 0 | 1,
  how: 'over' | 'back' | 'flop' | 'roll' = 'over',
  dir?: Vec3,
): void {
  const r = world.fpv!.runners[i];
  asSuspect(world, i, () => {
    const d = world.driver;
    // The bag stays in the fist, whatever happens to the rest of them.
    if (d.stage) delete d.stage.hold;
    const s = how === 'back' ? -1 : 1;
    const push = {
      over: { particle: P.neck, up: 0.25, speed: 2.6 },
      back: { particle: P.neck, up: 0.25, speed: 2.6 },
      flop: { particle: P.neck, up: 0.55, speed: 3.4, sweep: true },
      roll: { particle: P.elbowL, up: 0.3, speed: 3.4, sweep: true },
    }[how];
    const ragdoll = startRagdoll(world, 'fall', {
      particle: push.particle,
      dir: dir ?? { x: Math.sin(d.yaw) * s, y: push.up, z: Math.cos(d.yaw) * s },
      speed: push.speed,
      ...('sweep' in push ? { sweep: true } : {}),
    });
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll });
  });
  mode(world, r, 'fallen', 1.9 + roll(world.fpv!) * 0.7);
}

/** Every pass this close (m) shakes two things out instead of one. */
const VERY_CLOSE = 0.75;
/** Side by side: near enough to grab hold of each other, or run into each other (m). */
const TOGETHER_M = 2.4;

/** On their feet and able to do something silly about it. */
const nimble = (r: Runner) => !r.out && !r.net && !['fallen', 'help', 'tug', 'hood'].includes(r.mode);

const GAGS = ['bonk', 'hug', 'statue', 'shield', 'pile'] as const;
/**
 * What the two of them do about it as a pair: run smack into each other, hold each other and scream, stand like
 * shop dummies so it can't see them, hide behind the other one, or dive and take the other one along.
 */
function pairGag(world: World, i: 0 | 1): void {
  const f = world.fpv!;
  const j = (1 - i) as 0 | 1;
  let k = Math.floor(roll(f) * (GAGS.length - 1));
  if (k >= f.gag) k++;
  f.gag = k;
  const [me, you] = [f.runners[i], f.runners[j]];
  const [a, b] = [who(world, i)!.pos, who(world, j)!.pos];
  const l = dist2d(a, b) || 1;
  const to = { x: (b.x - a.x) / l, y: 0, z: (b.z - a.z) / l };
  const kind = GAGS[k]!;
  if (kind === 'bonk') {
    // Both the same way round the same lamp post, so to speak: heads together, and over backward.
    trip(world, i, 'over', { x: -to.x, y: 0.3, z: -to.z });
    trip(world, j, 'over', { x: to.x, y: 0.3, z: to.z });
    world.events.push({
      t: world.t,
      type: 'fpvBonk',
      at: { x: (a.x + b.x) / 2, y: 1.2, z: (a.z + b.z) / 2 },
    });
  } else if (kind === 'pile') {
    trip(world, i, 'flop', { ...to, y: 0.5 });
    trip(world, j, 'over', { ...to, y: 0.15 });
  } else {
    const secs = 1.5 + roll(f) * 0.5;
    if (kind === 'shield') {
      mode(world, me, 'shield', secs);
      mode(world, you, 'duck', secs, you.last.duck === 3 ? 7 : 3);
    } else for (const r of [me, you]) mode(world, r, kind, secs);
    yell(world, i, kind, true);
    f.answer = { at: world.t + 1.1, i: j, kind };
    return;
  }
  yell(world, i, 'swipe', true);
}

/** Something came past fast and close: past one of them, or past both at once. */
function swipe(world: World, hit: { i: 0 | 1; dist: number; speed: number }[]): void {
  const f = world.fpv!;
  f.swipes++;
  f.combo = f.close && world.t - f.close.at < COMBO_S ? f.combo + 1 : 1;
  f.best = Math.max(f.best, f.combo);
  f.score += 100 * Math.min(5, f.combo) * hit.length;
  if (f.swipes % netEvery(f.wing.length) === 0) f.ammo = Math.min(NET_MAX, f.ammo + 1);
  const near = hit.reduce((a, b) => (b.dist < a.dist ? b : a));
  const both = f.runners.every(nimble) && dist2d(who(world, 0)!.pos, who(world, 1)!.pos) < TOGETHER_M;
  const pair = both && roll(f) < 0.55;
  let items = 0;
  for (const { i, dist, speed } of hit) {
    const r = f.runners[i];
    r.panic = Math.min(1, r.panic + 0.12);
    for (let n = dist < VERY_CLOSE ? 2 : 1; n > 0 && r.bag.length; n--, items++) drop(world, i);
    const falls = !pair && r.mode !== 'fallen' && roll(f) < (dist < VERY_CLOSE ? 0.55 : 0.28);
    world.events.push({
      t: world.t,
      type: 'fpvSwipe',
      si: i,
      dist: Math.round(dist * 10) / 10,
      speed: Math.round(speed),
      n: f.swipes,
      ...(falls || (pair && f.gag === 0) ? { fell: true as const } : {}),
    });
    if (falls) trip(world, i, (['over', 'flop', 'roll'] as const)[Math.floor(roll(f) * 3)]);
    else if (!pair && nimble(r)) mode(world, r, 'duck', 1.05 + roll(f) * 0.4);
  }
  // The one it missed ducks too: they do everything together.
  if (!pair && hit.length === 1 && both) mode(world, f.runners[(1 - near.i) as 0 | 1], 'duck', 0.9);
  if (pair) pairGag(world, near.i);
  else yell(world, near.i, 'swipe', true);
  // Somebody else's pass on the other one still counts.
  const passed = f.wing.length ? hit.map(({ i }) => f.runners[i]) : f.runners;
  for (const r of passed) r.safe = world.t + 1.5;
  f.close = { at: world.t, d: near.dist, si: near.i, items, both: hit.length > 1 };
}

/** Places worth running to: the open lot, behind cars, the walk by the shops. */
const SPOTS: readonly (readonly [x: number, z: number, hide?: true])[] = [
  [16.75, -27.2, true],
  [10, -28.2, true],
  [6.6, -28.4, true],
  [12.7, -8.8, true],
  [19.4, -9, true],
  [23.9, -8.4, true],
  [33.4, -8.6, true],
  [8.2, 9, true],
  [12.95, 8.9, true],
  [30.4, -31.8, true],
  [21, -47],
  [14.6, -49.4, true],
  [8, -20],
  [24, -20],
  [33, -19.5],
  [24, -28],
  [25, 2],
  [15, 3.5],
  [-5, 2],
  [-5, -14],
  [-5, -30],
  [-4, -46],
  [14, -41],
  [30, -41],
];

function nextGoal(world: World, i: 0 | 1): void {
  const f = world.fpv!;
  const r = f.runners[i];
  const d = who(world, i)!;
  let best = -1e9;
  for (const [x, z] of SPOTS) {
    const far = Math.hypot(x - d.pos.x, z - d.pos.z);
    if (far < 5 || far > 26) continue;
    const off = Math.hypot(x - f.pos.x, z - f.pos.z);
    // Split up: as far from where the other one is going as it gets.
    const other = (f.apart && f.runners[1 - i]!.goal) || who(world, 1 - i)!.pos;
    // Away from it, not too far, and they like to stay together.
    const score =
      off * 0.5 -
      far * 0.45 -
      Math.hypot(x - other.x, z - other.z) * (f.apart ? -0.9 : 0.3) +
      roll(f) * 7 -
      (r.goal && r.goal.x === x && r.goal.z === z ? 30 : 0);
    if (score > best) {
      best = score;
      r.goal = { x, y: 0, z };
    }
  }
}

/** How fast they get along while ducking, by way of ducking (m/s): down on a knee, in a spin and hopping are slow. */
const DUCK_PACE = (v: number) => (v === 2 ? 0 : v === SPIN ? 0.8 : v === HOP ? 1.2 : 2.1);

/** Runs at the other one's shoulder: level with them, on whichever side there is room. */
function beside(world: World, d: Driver, you: Driver, mate: Runner, gap: number, most: number): number {
  if (gap > 4) return chase(world, you.pos, Math.min(most, 5));
  const [s, c] = [Math.sin(you.yaw), Math.cos(you.yaw)];
  const [dx, dz] = [d.pos.x - you.pos.x, d.pos.z - you.pos.z];
  const side = dx * c - dz * s < 0 ? -1 : 1;
  const spot = (k: number, ahead: number) => ({
    x: you.pos.x + c * k * BESIDE_M + s * ahead,
    y: you.pos.y,
    z: you.pos.z - s * k * BESIDE_M + c * ahead,
  });
  const going = Math.hypot(you.pos.x - you.prevPos.x, you.pos.z - you.prevPos.z) / DT;
  const still = going < 0.4 || mate.mode === 'hide';
  const k = [side, -side].find((x) => walkable(world.level, you.pos, spot(x, 0)));
  // No room at either side: right behind them.
  const to = k ? spot(k, still ? 0 : 1.1) : spot(0, -BESIDE_M);
  const lag = -(dx * s + dz * c);
  if (still && dist2d(d.pos, to) < 0.3) return you.yaw;
  d.pathAt = Math.min(d.pathAt, world.t + 0.15);
  return chase(world, to, Math.min(most, still ? 2.5 : clamp(going + lag * 2.2, 0.8, 5.4)));
}

/** What a runner does this tick while the drone is up (from `updateDriver`, acting as that suspect). */
export function fpvRun(world: World): RunnerMove | null {
  const f = world.fpv;
  if (!f || f.phase === 'done' || world.si > 1) return null;
  // Whichever drone is nearest is the one they run from, duck under and swing at.
  const { pos } = world.driver;
  const far = (k: number) => {
    const x = k ? f.wing[k - 1]! : f;
    return x.spareAt ? 99 : dist2d(x.pos, pos);
  };
  const k =
    f.wing.length && f.phase !== 'tour' ? pilots(world).reduce((a, b) => (far(b) < far(a) ? b : a), 0) : 0;
  return asPilot(world, k, () => runFrom(world, f));
}
type RunnerMove = { pose: number[]; yaw: number; rate: number; turn: number };
function runFrom(world: World, f: Fpv): RunnerMove | null {
  const i = world.si as 0 | 1;
  const r = f.runners[i];
  const d = world.driver;
  if (r.out) return null;
  const holding = r.bag.length && r.mode !== 'fallen';
  if (holding && d.stage) d.stage.hold = 'lootBag';
  else if (d.stage) delete d.stage.hold;
  const toDrone = Math.atan2(f.pos.x - d.pos.x, f.pos.z - d.pos.z);
  let yaw: number;
  if (f.phase === 'open') {
    // Getting their breath back, round the corner from the store.
    const p = tourRunner(i, 0);
    d.pos = { x: p.x, y: heightAt(world.level, p.x, p.z), z: p.z };
    r.mode = 'spent';
    yaw = p.yaw;
  } else if (f.phase === 'tour') {
    const t = world.t - f.at;
    const p = tourRunner(i, t);
    d.pos = { x: p.x, y: heightAt(world.level, p.x, p.z), z: p.z };
    const swat = i === 1 && t > TOUR_SWAT && t < TOUR_SWAT + 1.1;
    const duck = TOUR_DUCKS[i]!.find(([a, s]) => t >= a && t < a + s);
    const was = r.mode;
    r.mode = swat ? 'swat' : duck ? (t > 29 ? 'hide' : 'duck') : i === 1 && t % 5.4 < 0.7 ? 'look' : 'run';
    if (r.mode !== was) r.at = world.t;
    // The clip's own moves, in the clip's own places: a different duck each time, the bag for the swing.
    r.v =
      duck && r.mode === 'duck'
        ? TOUR_DUCKS[i]!.indexOf(duck) % VARIANTS.duck
        : r.mode === 'run'
          ? Math.floor(t / 6.5 + i) % 2
          : 0;
    yaw = r.mode === 'swat' || p.speed < 0.1 ? toDrone : p.yaw;
  } else if (r.mode === 'tangle') yaw = blunder(world, 1.3, 0.5);
  else if (r.mode === 'hood') yaw = blunder(world, 1.7, 1.1);
  else if (f.phase === 'fall') {
    // Over: they find each other first, then stand there and look at it.
    const other = f.runners[(1 - i) as 0 | 1].out ? null : who(world, 1 - i)!.pos;
    const apart = other && !r.net && r.mode !== 'fallen' && dist2d(d.pos, other) > GATHER_M;
    if (apart) {
      if (r.mode !== 'run') mode(world, r, 'run', 0);
      yaw = chase(world, other, 3.4);
    } else {
      if (r.mode !== 'spent' && !r.net) mode(world, r, 'spent', 99);
      yaw = toDrone;
    }
  } else {
    const j = (1 - i) as 0 | 1;
    const mate = f.runners[j];
    const you = who(world, j)!;
    const gap = mate.out ? 99 : dist2d(d.pos, you.pos);
    const near = dist2d(f.pos, d.pos);
    const hover = Math.hypot(f.vel.x, f.vel.z) < 3.4 && near < 2.6 && f.pos.y < 3 && !f.spareAt;
    const helping = rescue(world, i);
    // The one in front picks the way. The other one stays at their elbow.
    const leads = i === 0 || !!f.apart || mate.out || (mate.net > 0 && !runsInNet(mate.mode));
    // Split up, it is everybody for themselves.
    const down = !mate.out && !mate.net && mate.mode === 'fallen' && !(f.apart && gap > 5);
    if (!helping && world.t > r.until && r.mode !== 'run' && !runsInNet(r.mode)) {
      const together = r.mode === 'hide' && !leads && mate.mode === 'hide';
      const nerve = !(near < 4.5 && roll(f) < DT * 3) && world.t < r.at + 6;
      if (
        r.mode === 'tug' ? !down : r.mode === 'sneak' ? near < 8 : !(together || (r.mode === 'hide' && nerve))
      ) {
        const was = r.mode;
        // Too dizzy to go on.
        if (was === 'duck' && r.v === SPIN && roll(f) < 0.5) trip(world, i, 'roll');
        else mode(world, r, 'run', 0);
        if (was !== 'sneak' && was !== 'tug') nextGoal(world, i);
      } else if (r.mode === 'sneak' && world.t > r.at + 5) mode(world, r, 'run', 0);
    }
    if (hover && !helping && ['run', 'hide', 'sneak'].includes(r.mode) && world.t > r.safe) {
      mode(world, r, 'swat', 1.1);
      r.safe = world.t + 2.6;
      yell(world, i, 'swat', true);
    }
    // It is far off: act normal, and walk away on tiptoe with a bag of towels each.
    if (
      leads &&
      !f.apart &&
      r.mode === 'run' &&
      !mate.out &&
      mate.mode === 'run' &&
      gap < 1.8 &&
      near > 11 &&
      roll(f) < DT * 0.5
    ) {
      for (const x of [r, mate]) mode(world, x, 'sneak', 0.6);
      yell(world, 0, 'sneak');
      f.answer = { at: world.t + 1.5, i: 1, kind: 'sneak' };
    }
    if (!helping && r.mode === 'run' && roll(f) < DT * 0.16) mode(world, r, 'look', 0.75);
    const toYou = Math.atan2(you.pos.x - d.pos.x, you.pos.z - d.pos.z);
    if (r.mode === 'swat') {
      yaw = toDrone;
      // The bag comes round at 0.45 s; if it is still there, it gets hit.
      if (world.t - r.at > 0.45 && world.t - r.at - DT <= 0.45 && near < 1.75 && f.pos.y < 2.2) {
        world.events.push({ t: world.t, type: 'fpvSwat', si: i, at: { ...f.pos } });
        f.vel.x += Math.sin(toDrone) * 7;
        f.vel.z += Math.cos(toDrone) * 7;
        f.vel.y += 2.5;
        f.tilt.r += 1.3;
        f.snow = 0.9;
        f.bumpAt = world.t;
        if (wingmen(world) && roll(f) < CREW.swat * wingmen(world)) wreck(world, f);
      }
      // A kick that finds nothing: the other foot was not ready for that.
      if (r.v === 2 && world.t - r.at > 0.8 && world.t - r.at - DT <= 0.8 && roll(f) < 0.55)
        trip(world, i, 'back');
    } else if (r.mode === 'help') yaw = helperWalk(world, f, i);
    else if (r.mode === 'tug') yaw = toYou;
    else if (r.mode === 'hug') yaw = gap > 0.8 ? chase(world, you.pos, 2.4) : toYou;
    else if (r.mode === 'statue') yaw = d.yaw;
    else if (r.mode === 'shield') {
      // Round to the far side of the other one, whichever side that is by now.
      const a = Math.atan2(you.pos.x - f.pos.x, you.pos.z - f.pos.z);
      const back = { x: you.pos.x + Math.sin(a) * 0.75, y: 0, z: you.pos.z + Math.cos(a) * 0.75 };
      if (dist2d(d.pos, back) > 0.25 && gap < 4) chase(world, back, 3.6);
      yaw = toYou;
    } else if (r.mode === 'hide') yaw = toDrone;
    else if (!helping && down && r.mode === 'run') {
      // Back for the one who fell, and up with them.
      yaw = gap > 1.15 ? chase(world, you.pos, 3.8) : toYou;
      if (gap <= 1.15) {
        mode(world, r, 'tug', 0.5);
        yell(world, i, 'up', true);
      }
    } else if (!helping && !leads) {
      yaw = beside(world, d, you, mate, gap, r.mode === 'duck' ? DUCK_PACE(r.v) : 9);
      if (mate.mode === 'hide' && r.mode === 'run' && gap < 1.5) {
        mode(world, r, 'hide', 1.6);
        yell(world, i, 'hide');
      }
    } else {
      if (!r.goal) nextGoal(world, i);
      // Waits for the other one, a bit.
      const wait = helping || f.apart || mate.out || mate.net || gap < 2.2 ? 1 : gap < 5 ? 0.6 : 0.35;
      const pace =
        r.mode === 'duck'
          ? DUCK_PACE(r.v)
          : r.mode === 'sneak'
            ? 1.25
            : r.mode === 'look'
              ? 3
              : 3.3 + r.panic + CREW.pace * wingmen(world);
      yaw = r.goal ? chase(world, r.goal, pace * wait) : d.yaw;
      if (!helping && r.goal && dist2d(d.pos, r.goal) < 0.8) {
        const cover = SPOTS.some(([x, z, h]) => h && x === r.goal!.x && z === r.goal!.z);
        if (cover && r.mode === 'run') {
          mode(world, r, 'hide', 1.6 + roll(f) * 2.4);
          yell(world, i, 'hide');
        } else nextGoal(world, i);
      }
    }
    // Can't see where they are going in there.
    if (r.mode === 'netrun') yaw += 0.3 * Math.sin(world.t * 6);
    // Round and round with the arms out.
    if (r.mode === 'duck' && r.v === SPIN) yaw = d.yaw + 1.5;
  }
  const up = Math.atan2(f.pos.y - 1.3, Math.max(0.6, dist2d(f.pos, d.pos)));
  const side = clamp(wrapAngle(toDrone - yaw), -1.1, 1.1);
  return {
    pose: fpvPose(r.mode, world.t - r.at, world.t + i * 1.7, {
      up,
      side,
      bag: r.bag.length > 0,
      panic: r.panic,
      v: r.v,
    }),
    yaw,
    rate: r.mode === 'duck' ? 16 : r.mode === 'swat' ? 18 : 11,
    turn: r.mode === 'swat' ? 12 : 8,
  };
}

/** What a stick position does, second by second: lean the body, push along it, and let the air slow it. */
function fly(world: World, f: Fpv, input: PlayerInput): void {
  const top = input.sprint ? 17.5 : 11.5;
  const sin = Math.sin(f.yaw);
  const cos = Math.cos(f.yaw);
  const [mz, mx] = [clamp(input.move.z, -1, 1), clamp(input.move.x, -1, 1)];
  // Forward is where the camera points, up and down included, so you fly at what you look at.
  const climb = Math.sin(input.pitch) * (mz > 0 ? mz : 0);
  const want = {
    x: (-sin * mz * (mz < 0 ? 0.6 : 1) + cos * mx * 0.7) * top,
    y: climb * top * 0.85 + (input.jump ? 5.5 : 0) - (input.aim ? 5.5 : 0),
    z: (-cos * mz * (mz < 0 ? 0.6 : 1) - sin * mx * 0.7) * top,
  };
  // It slides: slow to turn round, quicker to brake when told to.
  const grip = mz || mx ? 1.9 : 0.85;
  const ax = clamp((want.x - f.vel.x) * grip, -24, 24);
  const az = clamp((want.z - f.vel.z) * grip, -24, 24);
  const ay = clamp((want.y - f.vel.y) * 4.2, -9, 17);
  // The body has to lean before it can push that way, and that takes a moment.
  const fwd = -sin * ax - cos * az;
  const right = cos * ax - sin * az;
  f.tilt.f = damp(f.tilt.f, clamp(Math.atan2(fwd, G + ay * 0.4), -0.95, 1.05), 9, DT);
  f.tilt.r = damp(f.tilt.r, clamp(Math.atan2(right, G + ay * 0.4), -1.05, 1.05), 9, DT);
  // Hard over, some of the push that holds it up is spent sideways: it sinks a little in a tight turn.
  const lift = Math.cos(f.tilt.f) * Math.cos(f.tilt.r);
  const gx = Math.tan(f.tilt.f) * G;
  const gr = Math.tan(f.tilt.r) * G;
  f.vel.x += (-sin * gx + cos * gr) * DT;
  f.vel.z += (-cos * gx - sin * gr) * DT;
  f.vel.y += (ay - (1 - lift) * 3.2) * DT;
  // A light wobble in the air, the same for everybody.
  f.vel.x += Math.sin(world.t * 2.3) * 0.25 * DT;
  f.vel.y += Math.sin(world.t * 3.1 + 1) * 0.4 * DT;
  f.throttle = damp(
    f.throttle,
    clamp((G + ay) / Math.max(0.35, lift) / 34 + Math.hypot(ax, az) / 60, 0.08, 1),
    12,
    DT,
  );
}

/** The picture: heading from the mouse, nose down when it speeds up, up when it brakes, leaning into turns. */
function look(f: Fpv, input: PlayerInput): void {
  const was = f.yaw;
  f.yaw = turnTo(f.yaw, input.yaw, 1 - Math.exp(-14 * DT), 5.5 * DT);
  const rate = wrapAngle(f.yaw - was) / DT;
  f.pitch = damp(f.pitch, clamp(input.pitch, -1.3, 1.1) - f.tilt.f * 0.2, 13, DT);
  f.roll = damp(f.roll, clamp(-f.tilt.r * 0.5 + rate * 0.06, -0.68, 0.68), 11, DT);
}

/** Keeps it off people: it is steered round them, whatever the pilot does. */
function people(world: World, f: Fpv): void {
  const all = [world.driver, ...world.extras, ...world.civilians, ...world.officers.filter((_, i) => i > 0)];
  for (const p of all) {
    const dy = f.pos.y - clamp(f.pos.y, p.pos.y, p.pos.y + 1.5);
    let dx = f.pos.x - p.pos.x;
    let dz = f.pos.z - p.pos.z;
    let d = Math.hypot(dx, dy, dz);
    const keep = PERSON_R + 0.25;
    if (d >= keep) continue;
    if (Math.hypot(dx, dz) < 1e-3 && Math.abs(dy) < 1e-3)
      [dx, dz, d] = [Math.cos(f.yaw), -Math.sin(f.yaw), 1];
    const n = { x: dx / d, y: dy / d, z: dz / d };
    const into = f.vel.x * n.x + f.vel.y * n.y + f.vel.z * n.z;
    if (into < 0) {
      f.vel.x -= n.x * into;
      f.vel.y -= n.y * into;
      f.vel.z -= n.z * into;
    }
    f.pos.x = p.pos.x + n.x * keep;
    f.pos.z = p.pos.z + n.z * keep;
    f.pos.y += n.y * Math.max(0, keep - d);
  }
}

const HARD = 8.5;
function knock(world: World, f: Fpv, n: Vec3, by: string): void {
  const into = -(f.vel.x * n.x + f.vel.y * n.y + f.vel.z * n.z);
  if (into <= 0) return;
  const dead = into > HARD && by !== 'hedge';
  const k = dead ? 1.1 : 1.45;
  f.vel.x += n.x * into * k;
  f.vel.y += n.y * into * k;
  f.vel.z += n.z * into * k;
  if (into < 1.6 || world.t - f.bumpAt < 0.15) return;
  f.bumpAt = world.t;
  f.snow = Math.max(f.snow, dead ? 1 : clamp(into / 9, 0.25, 0.8));
  // Thrown over on the side it hit.
  f.tilt.r += (Math.cos(f.yaw) * n.x - Math.sin(f.yaw) * n.z) * into * 0.12;
  world.events.push({
    t: world.t,
    type: 'fpvBump',
    at: { ...f.pos },
    speed: Math.round(into),
    by,
    ...(dead ? { dead: true as const } : {}),
  });
  if (dead) wreck(world, f);
}

/** That one is gone: down it goes, and the next is on its way. */
function wreck(world: World, f: Fpv): void {
  f.lost++;
  f.spareAt = world.t + SPARE_S;
  raiseFlag(world, f.lost >= 3 ? 'drones3' : 'droneLost');
  const def = world.incident.fpv!;
  say(
    world,
    { type: 'speak', who: 'officer', text: def.crash[(f.lost - 1) % def.crash.length]! },
    { how: 'cut' },
  );
}

/** Where each kind of car's cabin ends at the back, from the middle of the car (as drawn; it starts at 0.95). */
const CABIN_BACK: Record<string, number> = { sedan: -1.62, hatch: -2.08, pickup: -1.5 };
const cabinsOf = new WeakMap<World['level'], Box[]>();
/** The parked cars' cabins. Their boxes in the level stop at window height, and a drone would fly in through the glass. */
export function cabins(level: World['level']): Box[] {
  let out = cabinsOf.get(level);
  if (!out) {
    out = level.props
      .filter((p) => p.kind === 'car')
      .map((p) => {
        const back = CABIN_BACK[String(p.params?.type)] ?? -1.62;
        const mid = (0.95 + back) / 2;
        const way = Math.cos(p.rotY ?? 0) < 0 ? -1 : 1;
        return {
          center: { x: p.pos.x, y: CAR_ROOF / 2, z: p.pos.z + mid * way },
          half: { x: 0.9, y: CAR_ROOF / 2, z: (0.95 - back) / 2 },
          tag: 'car',
        };
      });
    cabinsOf.set(level, out);
  }
  return out;
}

/** Walls, cars, poles, trees, the ground, and the edge of what the radio reaches. */
function solids(world: World, f: Fpv): void {
  for (const c of [...geometryNow(world).colliders, ...cabins(world.level)]) {
    const q = {
      x: clamp(f.pos.x, c.center.x - c.half.x, c.center.x + c.half.x),
      y: clamp(f.pos.y, c.center.y - c.half.y, c.center.y + c.half.y),
      z: clamp(f.pos.z, c.center.z - c.half.z, c.center.z + c.half.z),
    };
    const dx = f.pos.x - q.x;
    const dy = f.pos.y - q.y;
    const dz = f.pos.z - q.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= DRONE_R) continue;
    let n: Vec3;
    if (d > 1e-5) {
      n = { x: dx / d, y: dy / d, z: dz / d };
      f.pos = { x: q.x + n.x * DRONE_R, y: q.y + n.y * DRONE_R, z: q.z + n.z * DRONE_R };
    } else {
      // Inside it: out through the nearest side.
      const px = c.half.x - Math.abs(f.pos.x - c.center.x);
      const py = c.center.y + c.half.y - f.pos.y;
      const pz = c.half.z - Math.abs(f.pos.z - c.center.z);
      if (py <= px && py <= pz) {
        n = { x: 0, y: 1, z: 0 };
        f.pos.y += py + DRONE_R;
      } else if (px <= pz) {
        n = { x: Math.sign(f.pos.x - c.center.x) || 1, y: 0, z: 0 };
        f.pos.x += n.x * (px + DRONE_R);
      } else {
        n = { x: 0, y: 0, z: Math.sign(f.pos.z - c.center.z) || 1 };
        f.pos.z += n.z * (pz + DRONE_R);
      }
    }
    knock(world, f, n, c.tag ?? 'wall');
  }
  const floor = heightAt(world.level, f.pos.x, f.pos.z) + DRONE_R;
  if (f.pos.y < floor) {
    f.pos.y = floor;
    knock(world, f, { x: 0, y: 1, z: 0 }, 'ground');
  }
  const b = world.level.bounds;
  if (f.pos.y > CEILING) f.vel.y -= (f.pos.y - CEILING) * 6 * DT + Math.max(0, f.vel.y) * 3 * DT;
  // The signal goes before the lot does: it is turned back, softly.
  const m = 4;
  const ox = Math.max(0, b.minX + m - f.pos.x) - Math.max(0, f.pos.x - b.maxX + m);
  const oz = Math.max(0, b.minZ + m - f.pos.z) - Math.max(0, f.pos.z - b.maxZ + m);
  f.vel.x += ox * 14 * DT;
  f.vel.z += oz * 14 * DT;
  f.pos.x = clamp(f.pos.x, b.minX + 0.3, b.maxX - 0.3);
  f.pos.z = clamp(f.pos.z, b.minZ + 0.3, b.maxZ - 0.3);
  const edge = Math.min(1, (Math.abs(ox) + Math.abs(oz)) / m);
  f.snow = Math.max(edge * 0.5, f.snow - DT * 1.4);
}

/** Two drones in the same piece of air: both bounce off, or neither flies on. */
function clash(world: World, f: Fpv, on: readonly number[]): void {
  for (const [n, a] of on.entries())
    for (const b of on.slice(n + 1)) {
      const [x, y] = [a ? f.wing[a - 1]! : f, f.wing[b - 1]!];
      const d = { x: x.pos.x - y.pos.x, y: x.pos.y - y.pos.y, z: x.pos.z - y.pos.z };
      const l = Math.hypot(d.x, d.y, d.z);
      if (l >= CLASH_M || x.spareAt || y.spareAt) continue;
      const m = l > 1e-3 ? { x: d.x / l, y: d.y / l, z: d.z / l } : { x: 0, y: 1, z: 0 };
      const v = { x: x.vel.x - y.vel.x, y: x.vel.y - y.vel.y, z: x.vel.z - y.vel.z };
      const into = -(v.x * m.x + v.y * m.y + v.z * m.z);
      for (const [z, s] of [
        [x, 1],
        [y, -1],
      ] as const) {
        const out = (CLASH_M - l) / 2;
        z.pos = { x: z.pos.x + m.x * s * out, y: z.pos.y + m.y * s * out, z: z.pos.z + m.z * s * out };
        if (into <= 0) continue;
        z.vel.x += m.x * s * into * 0.8;
        z.vel.y += m.y * s * into * 0.8;
        z.vel.z += m.z * s * into * 0.8;
      }
      if (into < 1.6 || world.t - Math.max(x.bumpAt, y.bumpAt) < 0.4) continue;
      const dead = into > CLASH_HARD;
      const at = { x: (x.pos.x + y.pos.x) / 2, y: (x.pos.y + y.pos.y) / 2, z: (x.pos.z + y.pos.z) / 2 };
      for (const z of [x, y]) {
        z.bumpAt = world.t;
        z.snow = Math.max(z.snow, clamp(into / 9, 0.25, 0.8));
      }
      world.events.push({
        t: world.t,
        type: 'fpvBump',
        at,
        speed: Math.round(into),
        by: 'drone',
        ...(dead ? { dead: true as const } : {}),
      });
      if (dead) {
        f.lost += 2;
        x.spareAt = y.spareAt = world.t + SPARE_S;
        raiseFlag(world, f.lost >= 3 ? 'drones3' : 'droneLost');
      }
      const lines = world.incident.fpv!.clash;
      const text = lines[Math.floor(roll(f) * lines.length)]!;
      asPilot(world, b, () => say(world, { type: 'speak', who: 'officer', text }, { how: 'remark' }));
    }
}

/** Any of them can move it along. */
const pressed = (inputs: readonly PlayerInput[]) => inputs.some((x) => x.interact || x.fire || x.jump);

/** The drone goes up from behind whoever flies it. */
function rise(world: World, f: Fpv): void {
  const t = world.t;
  const was = f.pos;
  f.pos = openDrone(t, world.officer.pos);
  f.vel = { x: (f.pos.x - was.x) / DT, y: (f.pos.y - was.y) / DT, z: (f.pos.z - was.z) / DT };
  f.yaw = -Math.PI / 2;
  f.pitch = 0;
  f.tilt.f = damp(f.tilt.f, clamp(f.vel.x * 0.07, 0, 0.8), 8, DT);
  f.throttle = damp(f.throttle, f.vel.y || f.vel.x ? 0.75 : t > OPEN_S - 5.4 ? 0.25 : 0, 5, DT);
}

/** The opening: the call comes in, he puts the goggles on, and the drone goes up behind him. */
function open(world: World, f: Fpv, inputs: readonly PlayerInput[]): void {
  const t = world.t;
  for (const k of pilots(world)) asPilot(world, k, () => rise(world, f));
  sayDue(world, f, world.incident.fpv!.open.lines, t);
  if (t > FPV_OPEN_SKIP && pressed(inputs)) f.skip = true;
  if (t < OPEN_S && !f.skip) return;
  phase(world, 'tour');
  f.skip = false;
  f.told = 0;
  const p = tourDrone(0);
  Object.assign(f, { pos: { x: p.x, y: p.y, z: p.z }, vel: { x: 0, y: 0, z: -4 }, yaw: 0, pitch: -0.1 });
  Object.assign(f, { tilt: { f: 0.4, r: 0 }, throttle: 0.5, snow: 1 });
}

/** Says the lines whose second has come. */
function sayDue(
  world: World,
  f: Fpv,
  lines: readonly { at: number; who: string; text: string }[],
  t: number,
): void {
  while (f.told < lines.length && lines[f.told]!.at <= t) {
    const l = lines[f.told++]!;
    if (l.who === 'dispatch') say(world, { type: 'radio', text: l.text });
    else if (l.who === 'officer')
      say(world, { type: 'speak', who: 'officer', text: l.text }, { how: 'listen' });
    else {
      f.runners[l.who === 'extra1' ? 1 : 0].spokeAt = world.t;
      asSuspect(world, l.who === 'extra1' ? 1 : 0, () =>
        say(world, { type: 'speak', who: 'driver', text: l.text }, { how: 'listen' }),
      );
    }
  }
}

function tour(world: World, f: Fpv, inputs: readonly PlayerInput[]): void {
  const t = world.t - f.at;
  // The picture comes up out of the snow.
  f.snow = Math.max(0, f.snow - DT * 1.4);
  const was = { ...f.pos };
  const oldV = { ...f.vel };
  const p = tourDrone(t);
  f.pos = { x: p.x, y: p.y, z: p.z };
  f.vel = { x: (p.x - was.x) / DT, y: (p.y - was.y) / DT, z: (p.z - was.z) / DT };
  const [a, b] = [world.driver.pos, world.extras[0]!.pos];
  const aim = p.on === 0 ? a : p.on === 1 ? b : { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 };
  const dx = aim.x - p.x;
  const dz = aim.z - p.z;
  const flatD = Math.hypot(dx, dz);
  const k = 1 - Math.exp(-7.5 * DT);
  const old = f.yaw;
  if (flatD > 0.5) f.yaw = turnTo(f.yaw, Math.atan2(-dx, -dz), k, 6 * DT);
  f.pitch = damp(f.pitch, clamp(Math.atan2(aim.y + 0.85 - p.y, Math.max(flatD, 0.7)), -1.25, 0.3), 7, DT);
  const right = (Math.cos(f.yaw) * (f.vel.x - oldV.x) - Math.sin(f.yaw) * (f.vel.z - oldV.z)) / DT;
  const rate = wrapAngle(f.yaw - old) / DT;
  f.roll = damp(f.roll, clamp(-right * 0.025 + rate * 0.13, -0.8, 0.8), 6, DT);
  f.throttle = damp(
    f.throttle,
    clamp(0.35 + Math.hypot(f.vel.x, f.vel.z) / 26 + f.vel.y * 0.06, 0.15, 1),
    8,
    DT,
  );
  sayDue(world, f, world.incident.fpv!.tour, t);
  for (const [at, i] of TOUR_DROPS) if (t >= at && t - DT < at) drop(world, i);
  if (t > FPV_SKIP_AFTER && pressed(inputs)) f.skip = true;
  if (t < TOUR_S && !f.skip) return;
  phase(world, 'fly');
  raiseFlag(world, 'fpvFly');
  f.battery = 1;
  for (const r of f.runners) {
    mode(world, r, 'run', 0);
    r.safe = world.t + 1;
    r.goal = null;
  }
  // The others come in over the cars, side by side, looking where the picture looked.
  f.apartAt = world.t + CREW.first;
  const { yaw, pitch } = f;
  f.wing.forEach((_, k) =>
    asPilot(world, k + 1, () => {
      behind(world, f, yaw, (k % 2 ? 1 : -1) * 1.8 * (1 + (k >> 1)));
      f.pitch = pitch;
    }),
  );
}

/** Co-op: with more than one drone up they stop doing everything together, and one drone can't stay on both. */
function splitUp(world: World, f: Fpv): void {
  if (!f.wing.length) return;
  if (f.apart) {
    if (world.t < f.apart) return;
    f.apart = 0;
    f.apartAt = world.t + CREW.together;
    f.runners.forEach((r) => (r.goal = null));
  } else if (world.t > f.apartAt && wingmen(world) && f.runners.every(nimble)) {
    f.apart = world.t + CREW.apart;
    f.parted++;
    for (const r of f.runners) {
      mode(world, r, 'run', 0);
      r.goal = null;
    }
    nextGoal(world, 0);
    nextGoal(world, 1);
    yell(world, 0, 'split', true);
    f.answer = { at: world.t + 1.4, i: 1, kind: 'split' };
  }
}

function passes(world: World, f: Fpv): void {
  const hit: Parameters<typeof swipe>[1] = [];
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    const d = who(world, i)!;
    if (r.out || r.net || world.t < r.safe || r.mode === 'fallen') continue;
    const dy = f.pos.y - clamp(f.pos.y, d.pos.y, d.pos.y + 1.4);
    const dist = Math.max(0, Math.hypot(f.pos.x - d.pos.x, dy, f.pos.z - d.pos.z) - 0.25);
    const speed = Math.hypot(
      f.vel.x - (d.pos.x - d.prevPos.x) / DT,
      f.vel.y,
      f.vel.z - (d.pos.z - d.prevPos.z) / DT,
    );
    if (dist < SWIPE_M && speed > SWIPE_SPEED) hit.push({ i, dist, speed });
  }
  if (hit.length) swipe(world, hit);
}

/** How near the two of them come to each other when it is over. */
const GATHER_M = 1.7;

/** The chase is over: whoever is still in it puts their hands up. */
export function finish(world: World, f: Fpv, why: FpvEnd): void {
  const def = world.incident.fpv!;
  phase(world, 'fall');
  f.held = why !== 'battery';
  f.why = why;
  // A net already in the air can win it while the drone lies in pieces: the picture comes back for the end.
  for (const x of [f, ...f.wing]) x.spareAt = 0;
  f.apart = 0;
  const both = f.runners.every((r) => !r.out);
  if (why !== 'netted') raiseFlag(world, why === 'dropped' ? 'allDropped' : 'batteryDead');
  else if (both) raiseFlag(world, 'bothNetted');
  // Whoever lies under a net gets a moment under it for the picture, then climbs out.
  for (const r of f.runners) if (r.net) r.until = Math.min(r.until, world.t + 3.2);
  // "You got us" is for two.
  const out = why === 'netted' && !both ? [] : def.done[why];
  if (out[0] && !f.runners[0].out) asSuspect(world, 0, () => driverSay(world, out[0]!, true));
  if (out[1] && !f.runners[1].out) asSuspect(world, 1, () => driverSay(world, out[1]!, true));
}

/** A slow turn round the two of them, or round whoever is left, with both in the picture. */
function circle(world: World, f: Fpv, t: number, n: number): void {
  const on = ([0, 1] as const).filter((i) => !f.runners[i].out).map((i) => who(world, i)!.pos);
  const mid = {
    x: on.reduce((n, p) => n + p.x, 0) / on.length,
    z: on.reduce((n, p) => n + p.z, 0) / on.length,
  };
  const apart = Math.max(...on.map((p) => dist2d(p, { ...mid, y: 0 })));
  // Two who ended up far from each other: the nearer one gets the picture.
  if (apart > 4) {
    const near = on.reduce((a, b) => (dist2d(a, f.pos) < dist2d(b, f.pos) ? a : b));
    [mid.x, mid.z] = [near.x, near.z];
  }
  const a = Math.atan2(f.pos.x - mid.x, f.pos.z - mid.z) + 0.5;
  const r = 2.9 + 0.35 * n + (apart > 4 ? 0 : apart);
  const k = Math.min(1, t * 1.5) * 1.5;
  f.vel.x = damp(f.vel.x, clamp((mid.x + Math.sin(a) * r - f.pos.x) * k, -6, 6), 5, DT);
  f.vel.z = damp(f.vel.z, clamp((mid.z + Math.cos(a) * r - f.pos.z) * k, -6, 6), 5, DT);
  f.vel.y = damp(f.vel.y, clamp((2 + 0.45 * n - f.pos.y) * 1.6, -3, 3), 5, DT);
  const d = Math.hypot(mid.x - f.pos.x, mid.z - f.pos.z);
  f.yaw = turnTo(f.yaw, Math.atan2(f.pos.x - mid.x, f.pos.z - mid.z), 1 - Math.exp(-6 * DT), 5 * DT);
  f.pitch = damp(f.pitch, clamp(Math.atan2(0.6 - f.pos.y, Math.max(d, 1)), -1, 0.2), 6, DT);
  f.roll = damp(f.roll, 0.06, 5, DT);
  f.tilt = { f: damp(f.tilt.f, 0.05, 5, DT), r: damp(f.tilt.r, 0.1, 5, DT) };
}

/** Drone `n` when it is over: round them, or down on the tarmac. */
function settle(world: World, f: Fpv, n: number): void {
  const t = world.t - f.at;
  const floor = heightAt(world.level, f.pos.x, f.pos.z) + 0.13;
  f.throttle = damp(f.throttle, f.held ? 0.4 : 0, 3, DT);
  if (f.held) circle(world, f, t, n);
  else if (f.pos.y > floor + 0.01) {
    f.vel.y = Math.max(f.vel.y - 6 * DT, -5);
    f.vel.x *= Math.exp(-1.6 * DT);
    f.vel.z *= Math.exp(-1.6 * DT);
  } else {
    f.vel = { x: 0, y: 0, z: 0 };
    // On its side on the tarmac, still filming their shoes.
    f.roll = damp(f.roll, 0.42, 9, DT);
    f.pitch = damp(f.pitch, 0.12, 9, DT);
  }
  f.pos = {
    x: f.pos.x + f.vel.x * DT,
    y: Math.max(floor, f.pos.y + f.vel.y * DT),
    z: f.pos.z + f.vel.z * DT,
  };
  const from = f.vel.y;
  people(world, f);
  solids(world, f);
  if (from < -1 && f.vel.y > 0) f.vel.y *= 0.3;
}

function fall(world: World, f: Fpv): void {
  const t = world.t - f.at;
  for (const k of pilots(world)) asPilot(world, k, () => settle(world, f, k));
  if (t < (f.held ? 5.5 : 4.2) || f.runners.some((r, i) => !r.out && who(world, i)!.state !== 'flee')) return;
  const both = f.runners.every((r) => !r.out);
  if (both && t < 12 && dist2d(who(world, 0)!.pos, who(world, 1)!.pos) > GATHER_M + 0.1) return;
  phase(world, 'done');
  raiseFlag(world, 'fpvDone');
  for (const i of [0, 1] as const)
    if (!f.runners[i].out)
      asSuspect(world, i, () => {
        const d = world.driver;
        d.intent = 'comply';
        d.compliance = 100;
        d.path = [];
        setState(world, 'hands_up');
      });
}

/** One tick of the drones and of what they do to the two of them; `all`: every officer's input, in their order. */
export function updateFpv(world: World, all: readonly PlayerInput[]): void {
  const f = world.fpv;
  if (!f || f.phase === 'done') return;
  crewUp(world, f);
  const on = pilots(world);
  const inputs = on.map((k) => all[k]!);
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    const d = who(world, i)!;
    if (r.out) continue;
    // A partner on foot got to them: they are out of the chase and the ordinary rules have them.
    if (!['flee', 'rising'].includes(d.state) && r.mode !== 'fallen') r.out = true;
    if (r.mode === 'fallen') {
      if (!['prone', 'rising', 'flee'].includes(d.state)) r.out = true;
      else if (d.state === 'prone' && world.t > r.until) asSuspect(world, i, () => standUp(world));
      else if (d.state === 'flee') {
        mode(world, r, 'run', 0);
        r.safe = world.t + 0.8;
      }
    }
  }
  if (f.phase === 'open') return open(world, f, inputs);
  if (f.phase === 'tour') {
    on.forEach((k, n) => ((k ? f.wing[k - 1]! : f).fireHeld = inputs[n]!.fire));
    return tour(world, f, inputs);
  }
  on.forEach((k, n) => asPilot(world, k, () => shootNet(world, f, inputs[n]!)));
  updateNets(world, f);
  if (f.answer && world.t >= f.answer.at) {
    const { i, kind } = f.answer;
    f.answer = null;
    if (nimble(f.runners[i])) yell(world, i, kind, true);
  }
  if (world.fpv!.phase !== 'fly' && world.fpv!.phase !== 'fall') return;
  if (f.phase === 'fall') return fall(world, f);
  if (f.runners.every((r) => r.out)) {
    phase(world, 'done');
    raiseFlag(world, 'fpvDone');
    return;
  }
  splitUp(world, f);
  if (on.some((k) => !(k ? f.wing[k - 1]! : f).spareAt))
    f.battery = Math.max(0, f.battery - DT / FPV_BATTERY_S);
  const up = on.filter((k, n) => asPilot(world, k, () => flight(world, f, inputs[n]!)));
  clash(world, f, on);
  if (!up.length) return;
  if (
    f.runners.every((r) => r.out || !r.bag.length) &&
    f.runners.every((r) => !r.net && !['fallen', 'hood'].includes(r.mode))
  )
    finish(world, f, 'dropped');
  else if (f.battery <= 0) finish(world, f, 'battery');
}

/** One drone for one tick. False when it is a wreck. */
function flight(world: World, f: Fpv, input: PlayerInput): boolean {
  if (f.spareAt) {
    // Wrecked: it drops where it hit, the picture is snow, and somebody runs to the trunk.
    f.throttle = 0;
    f.snow = 1;
    f.vel = { x: f.vel.x * 0.94, y: f.vel.y - G * DT, z: f.vel.z * 0.94 };
    f.roll += 5 * DT;
    f.pos = { x: f.pos.x + f.vel.x * DT, y: f.pos.y + f.vel.y * DT, z: f.pos.z + f.vel.z * DT };
    const floor = heightAt(world.level, f.pos.x, f.pos.z) + 0.1;
    if (f.pos.y < floor) f.pos.y = floor;
    if (world.t < f.spareAt) return false;
    f.spareAt = 0;
    launch(world, f, input);
    return false;
  }
  fly(world, f, input);
  look(f, input);
  f.pos = { x: f.pos.x + f.vel.x * DT, y: f.pos.y + f.vel.y * DT, z: f.pos.z + f.vel.z * DT };
  people(world, f);
  solids(world, f);
  if (f.spareAt) return false;
  passes(world, f);
  return true;
}

/** In the air behind whichever of them is still running, over the cars and `side` metres to the right, pointed at `yaw`. */
function behind(world: World, f: Fpv, yaw: number, side = 0): void {
  const i = f.runners[0].out ? 1 : 0;
  const d = who(world, i)!;
  const b = world.level.bounds;
  f.yaw = yaw;
  f.pos = {
    x: clamp(d.pos.x + Math.sin(f.yaw) * 8 + Math.cos(f.yaw) * side, Math.max(b.minX + 5, -5), b.maxX - 5),
    y: 5.5,
    z: clamp(d.pos.z + Math.cos(f.yaw) * 8 - Math.sin(f.yaw) * side, b.minZ + 5, b.maxZ - 5),
  };
  f.vel = { x: 0, y: 0, z: 0 };
  f.tilt = { f: 0, r: 0 };
  f.roll = 0;
  f.snow = 0.8;
}

/** The spare goes up. */
function launch(world: World, f: Fpv, input: PlayerInput): void {
  behind(world, f, input.yaw);
  f.pitch = clamp(input.pitch, -1.3, 1.1);
  world.events.push({ t: world.t, type: 'fpvPhase', to: 'spare' });
  const def = world.incident.fpv!;
  say(
    world,
    { type: 'speak', who: 'officer', text: def.spare[(f.lost - 1) % def.spare.length]! },
    { how: 'remark' },
  );
}

/** One drone as recorded. */
type FlightFrame = {
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  tilt: readonly [forward: number, right: number];
  throttle: number;
  snow: number;
  speed: number;
  swipes: number;
  dead?: true;
  close?: { at: number; d: number; items: number; both: boolean };
  ammo: number;
  combo: number;
  best: number;
  /** Nobody is flying it (the line dropped): it isn't there. */
  off?: true;
};
export type FpvFrame = FlightFrame & {
  phase: FpvPhase;
  /** When this phase began. */
  at: number;
  /** The other officers' drones, officer 1's first. */
  wing?: FlightFrame[];
  battery: number;
  lost: number;
  left: number;
  /** What each of them still has in the bag, and how many things that were. */
  bags: readonly [number, number];
  /** Close passes it takes to load a net. */
  every: number;
  full: number;
  why?: FpvEnd;
  /** They run different ways right now. */
  apart?: true;
  score: number;
  caught: number;
  /** Nets in the air: where, which way, how far open. */
  nets?: { pos: Vec3; yaw: number; pitch: number; open: number }[];
  /** Runners under a net, and since when. */
  netted?: { si: number; at: number; by?: number; up?: true }[];
  /** A net coming off `from`: into the hands of `by` (-1: nobody), or over their head (`on`), and down at `to`. */
  shed?: { at: number; from: number; by: number; on: boolean; to: Vec3 };
};
const q = (v: number) => Math.round(v * 1000) / 1000;
const flightFrame = (world: World, f: Flight, off: boolean): FlightFrame => ({
  pos: { x: q(f.pos.x), y: q(f.pos.y), z: q(f.pos.z) },
  yaw: q(f.yaw),
  pitch: q(f.pitch),
  roll: q(f.roll),
  tilt: [q(f.tilt.f), q(f.tilt.r)],
  throttle: q(f.throttle),
  snow: q(f.snow),
  speed: q(Math.hypot(f.vel.x, f.vel.y, f.vel.z)),
  swipes: f.swipes,
  ammo: f.ammo,
  combo: f.close && world.t - f.close.at < COMBO_S ? f.combo : 0,
  best: f.best,
  ...(f.spareAt ? { dead: true as const } : {}),
  ...(f.close ? { close: { at: f.close.at, d: f.close.d, items: f.close.items, both: f.close.both } } : {}),
  ...(off ? { off: true as const } : {}),
});
export function fpvFrame(world: World): FpvFrame | undefined {
  const f = world.fpv;
  if (!f || f.phase === 'done') return undefined;
  const on = pilots(world);
  return {
    ...flightFrame(world, f, !on.includes(0) && on.length > 0),
    ...(f.wing.length ? { wing: f.wing.map((x, k) => flightFrame(world, x, !on.includes(k + 1))) } : {}),
    phase: f.phase,
    at: f.at,
    battery: q(f.battery),
    lost: f.lost,
    ...(f.apart ? { apart: true as const } : {}),
    left: f.runners.reduce((n, r) => n + (r.out ? 0 : r.bag.length), 0),
    score: f.score,
    caught: f.caught,
    ...(f.nets.length
      ? {
          nets: f.nets.map((n) => ({
            pos: { x: q(n.pos.x), y: q(n.pos.y), z: q(n.pos.z) },
            yaw: q(Math.atan2(n.vel.x, n.vel.z)),
            pitch: q(Math.atan2(n.vel.y, Math.hypot(n.vel.x, n.vel.z))),
            open: q(netOpen(world, n)),
          })),
        }
      : {}),
    ...(f.runners.some((r) => r.net)
      ? {
          netted: f.runners.flatMap((r, si) =>
            r.net
              ? [
                  {
                    si,
                    at: r.net,
                    ...(r.mode === 'peel'
                      ? { by: si }
                      : f.runners[1 - si]!.mode === 'help'
                        ? { by: 1 - si }
                        : {}),
                    ...(runsInNet(r.mode) ? { up: true as const } : {}),
                  },
                ]
              : [],
          ),
        }
      : {}),
    ...(f.shed
      ? { shed: { at: f.shed.at, from: f.shed.from, by: f.shed.by, on: f.shed.on, to: f.shed.to } }
      : {}),
    bags: [f.runners[0].bag.length, f.runners[1].bag.length],
    full: f.full,
    every: netEvery(f.wing.length),
    ...(f.why ? { why: f.why } : {}),
  };
}
/** The chase as officer `i` flies it: their own drone, with everything they all share. The first flight is one picture for everybody. */
export function fpvOf(f: FpvFrame | undefined, i: number): FpvFrame | undefined {
  const own = i > 0 && f?.phase !== 'tour' ? f?.wing?.[i - 1] : undefined;
  if (!f || !own) return f;
  const { dead: _d, close: _c, off: _o, ...rest } = f;
  return { ...rest, ...own };
}
/** Is officer `i` one of the pilots? */
export const fpvPilot = (f: FpvFrame | undefined, i: number): boolean =>
  !!f && (i === 0 || !!f.wing?.[i - 1]);
/** One drone between two moments. */
function flightBetween<T extends FlightFrame>(a: T, b: FlightFrame, k: number): T {
  // A spare going up is a cut, not a flight across the lot.
  if (b.dead !== a.dead) return a;
  const l = (p: number, q: number) => lerp(p, q, k);
  return {
    ...a,
    pos: { x: l(a.pos.x, b.pos.x), y: l(a.pos.y, b.pos.y), z: l(a.pos.z, b.pos.z) },
    yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k,
    pitch: l(a.pitch, b.pitch),
    roll: l(a.roll, b.roll),
    tilt: [l(a.tilt[0], b.tilt[0]), l(a.tilt[1], b.tilt[1])],
    throttle: l(a.throttle, b.throttle),
    snow: l(a.snow, b.snow),
    speed: l(a.speed, b.speed),
  };
}
/** Between two frames of the same chase. */
export function fpvBetween(a: FpvFrame, b: FpvFrame | undefined, k: number): FpvFrame {
  if (!b || (a.phase === 'open') !== (b.phase === 'open')) return a;
  // The others' drones are put in their places the moment the first flight ends.
  const jump = a.phase === 'tour' && b.phase !== 'tour';
  const l = (p: number, q: number) => lerp(p, q, k);
  const nets = b.nets?.length === a.nets?.length ? b.nets : undefined;
  return {
    ...flightBetween(a, b, k),
    ...(a.wing && b.wing && !jump
      ? { wing: a.wing.map((x, i) => (b.wing![i] ? flightBetween(x, b.wing![i]!, k) : x)) }
      : {}),
    ...(a.nets && nets
      ? {
          nets: a.nets.map((n, i) => {
            const m = nets[i]!;
            return {
              ...n,
              pos: { x: l(n.pos.x, m.pos.x), y: l(n.pos.y, m.pos.y), z: l(n.pos.z, m.pos.z) },
              open: l(n.open, m.open),
            };
          }),
        }
      : {}),
  };
}
/** For the co-op check: everything that has to be the same on both machines. */
export const fpvHash = (f: Fpv): number[] => [
  f.pos.x,
  f.pos.y,
  f.pos.z,
  f.yaw,
  f.battery,
  f.lost,
  f.swipes,
  f.dice,
  f.ammo,
  f.nets.length,
  f.runners[0].net,
  f.runners[1].net,
  f.runners[0].bag.length,
  f.runners[1].bag.length,
  ...f.wing.flatMap((x) => [x.pos.x, x.pos.y, x.pos.z, x.yaw, x.swipes, x.ammo]),
];

/** Every line of the flight, with who says it: the first flight's in order, then the ones that wait for their moment. */
export function fpvLines(def: NonNullable<World['incident']['fpv']>): [who: string, text: string][] {
  const out: [string, string][] = [...def.open.lines, ...def.tour].map((l) => [l.who, l.text]);
  for (const by of [
    def.swipe,
    def.swat,
    def.hide,
    def.netted,
    def.help,
    def.haul,
    def.unwind,
    def.legs,
    def.boot,
    def.hood,
    def.hug,
    def.statue,
    def.shield,
    def.up,
    def.sneak,
    def.split,
  ])
    for (const who of ['driver', 'extra1'] as const) for (const text of by[who]) out.push([who, text]);
  for (const text of [...def.net, ...def.crash, ...def.spare, ...def.clash]) out.push(['officer', text]);
  for (const pair of Object.values(def.done))
    pair.forEach((text, i) => out.push([i ? 'extra1' : 'driver', text]));
  return out;
}

/** Nearer than this the one you are not talking to is only a hand in front of the camera (m). */
const CROWDED = 1.7;
/**
 * Down on the ground again: you walk up to one of the two, and the other steps out of the way and stands beside
 * them. Whoever you look at stays put, so both can be cuffed.
 */
export function standBeside(world: World): void {
  const f = world.fpv;
  if (f?.phase !== 'done' || f.runners.some((r) => r.out)) return;
  const two = [world.driver, world.extras[0]!];
  if (two.some((d) => d.state !== 'hands_up' || d.ragdoll)) return;
  for (const o of world.officers) {
    const off = (d: Driver) => Math.abs(wrapAngle(Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z) - o.yaw));
    const [on, other] = off(two[0]!) <= off(two[1]!) ? [two[0]!, two[1]!] : [two[1]!, two[0]!];
    if (dist2d(o.pos, other.pos) >= CROWDED || dist2d(o.pos, on.pos) > 6) continue;
    const l = dist2d(o.pos, on.pos) || 1;
    const [dx, dz] = [(on.pos.x - o.pos.x) / l, (on.pos.z - o.pos.z) / l];
    const side = (other.pos.x - o.pos.x) * dz - (other.pos.z - o.pos.z) * dx < 0 ? -1 : 1;
    // Level with the one you talk to, or further along when you are right in front of them.
    const along = Math.max(l, CROWDED);
    for (const s of [side, -side]) {
      const to = {
        x: o.pos.x + dx * along + dz * s * 1.1,
        y: other.pos.y,
        z: o.pos.z + dz * along - dx * s * 1.1,
      };
      const d = dist2d(other.pos, to);
      const k = Math.min(1, (1.8 * DT) / (d || 1));
      const q = { ...other.pos, x: lerp(other.pos.x, to.x, k), z: lerp(other.pos.z, to.z, k) };
      if (!walkable(world.level, other.pos, q)) continue;
      Object.assign(other.pos, { x: q.x, z: q.z });
      break;
    }
  }
}
