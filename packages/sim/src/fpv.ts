import { clamp, damp, dist2d, heightAt, lerp, wrapAngle, type Box, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { chase, driverSay, setState } from './driver/actions';
import { standUp } from './driver/struggle';
import { roll } from './fpvDice';
import { CAR_ROOF } from './ragdoll/carSolid';
import { NET_EVERY, NET_MAX, NET_START, netOpen, rescue, updateNets, type NetShot } from './fpvNets';
import { fpvPose, VARIANTS, type FpvMode } from './fpvPoses';
import { TOUR_DUCKS, TOUR_S, TOUR_SWAT, tourDrone, tourRunner, turnTo } from './fpvTour';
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
 */
export type FpvPhase = 'tour' | 'fly' | 'fall' | 'done';
type Runner = {
  mode: FpvMode;
  /** Which way of doing it (see `VARIANTS`), and the last one used per mode, so none comes twice in a row. */
  v: number;
  last: Partial<Record<FpvMode, number>>;
  /** Under a net since then; 0 when not. */
  net: number;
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
export type Fpv = {
  phase: FpvPhase;
  /** When this phase began. */
  at: number;
  pos: Vec3;
  vel: Vec3;
  /** The picture's own angles: yaw and pitch as an officer's, roll positive to the left. */
  yaw: number;
  pitch: number;
  roll: number;
  /** How far the body leans, forward and to the right (radians). */
  tilt: { f: number; r: number };
  throttle: number;
  /** 1 full, 0 flat. */
  battery: number;
  /** How bad the picture is, 0 to 1. */
  snow: number;
  lost: number;
  /** Wrecked: the next one is up then. */
  spareAt: number;
  swipes: number;
  /** Last close pass, for the words on screen. */
  close: { at: number; d: number; si: number } | null;
  bumpAt: number;
  dice: number;
  runners: [Runner, Runner];
  told: number;
  /** Nets loaded, in the air, when the last one went, and how many landed on somebody. */
  ammo: number;
  nets: NetShot[];
  shotAt: number;
  fireHeld: boolean;
  caught: number;
  /** Close passes in a row, each soon after the last. */
  combo: number;
  best: number;
  score: number;
  /** Won: it holds itself up and circles them, instead of falling out of the sky with a flat battery. */
  held: boolean;
  skip: boolean;
};

/** Seconds of flying the player gets from one charge. */
export const FPV_BATTERY_S = 110;
/** What one of them costs the department. */
export const FPV_PRICE = 4200;
/** Nobody can take the first flight away before this (seconds). */
export const FPV_SKIP_AFTER = 4;
/** A pass this close (m, from the body) and this fast (m/s) counts. */
const SWIPE_M = 1.9;
const SWIPE_SPEED = 5.5;
/** It never gets nearer to somebody than this (m). */
const PERSON_R = 0.55;
const DRONE_R = 0.17;
const G = 9.81;
const CEILING = 16;
const SPARE_S = 1.5;
/** The next pass within this many seconds goes on the same streak. */
const COMBO_S = 7;

const newRunner = (bag: readonly string[]): Runner => ({
  mode: 'run',
  v: 0,
  last: {},
  net: 0,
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
  const at = tourDrone(0);
  world.fpv = {
    phase: 'tour',
    at: 0,
    pos: { x: at.x, y: at.y, z: at.z },
    vel: { x: 0, y: 0, z: -4 },
    yaw: 0,
    pitch: -0.1,
    roll: 0,
    tilt: { f: 0.4, r: 0 },
    throttle: 0.5,
    battery: 1,
    snow: 0,
    lost: 0,
    spareAt: 0,
    swipes: 0,
    close: null,
    bumpAt: -9,
    dice: (world.seed ^ 0x0f9d7a31) >>> 0,
    runners: [newRunner(def.loot.driver), newRunner(def.loot.extra1)],
    told: 0,
    ammo: NET_START,
    nets: [],
    shotAt: -9,
    fireHeld: false,
    caught: 0,
    combo: 0,
    best: 0,
    score: 0,
    held: false,
    skip: false,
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
  if (to !== 'tour') world.events.push({ t: world.t, type: 'fpvPhase', to });
}

const pick = (r: Runner, key: string, list: readonly string[]): string => {
  const n = r.used[key] ?? 0;
  r.used[key] = n + 1;
  return list[n % list.length]!;
};

export function yell(
  world: World,
  i: 0 | 1,
  kind: 'swipe' | 'hide' | 'swat' | 'netted' | 'help',
  cut = false,
): void {
  const f = world.fpv!;
  const r = f.runners[i];
  if (world.t - r.spokeAt < (cut ? 1.8 : 4)) return;
  r.spokeAt = world.t;
  const text = pick(r, kind, world.incident.fpv![kind][i ? 'extra1' : 'driver']);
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

export function mode(world: World, r: Runner, m: FpvMode, secs: number): void {
  const n = (VARIANTS as Partial<Record<FpvMode, number>>)[m] ?? 1;
  if (n > 1) {
    const was = r.last[m];
    r.v = Math.floor(roll(world.fpv!) * (was === undefined ? n : n - 1));
    if (was !== undefined && r.v >= was) r.v++;
    r.last[m] = r.v;
  } else r.v = 0;
  r.mode = m;
  r.at = world.t;
  r.until = world.t + secs;
}

/** Trips over their own feet: a loose fall in the direction they were going, or over backward. */
export function trip(world: World, i: 0 | 1, back = false): void {
  const r = world.fpv!.runners[i];
  asSuspect(world, i, () => {
    const d = world.driver;
    // The bag stays in the fist, whatever happens to the rest of them.
    if (d.stage) delete d.stage.hold;
    const s = back ? -1 : 1;
    const dir = { x: Math.sin(d.yaw) * s, y: 0.25, z: Math.cos(d.yaw) * s };
    const ragdoll = startRagdoll(world, 'fall', { particle: P.neck, dir, speed: 2.6 });
    setState(world, 'prone');
    world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll });
  });
  mode(world, r, 'fallen', 2.2 + roll(world.fpv!) * 0.8);
}

/** Something came past fast and close. */
function swipe(world: World, i: 0 | 1, dist: number, speed: number): void {
  const f = world.fpv!;
  const r = f.runners[i];
  f.swipes++;
  f.combo = f.close && world.t - f.close.at < COMBO_S ? f.combo + 1 : 1;
  f.best = Math.max(f.best, f.combo);
  f.score += 100 * Math.min(5, f.combo);
  if (f.swipes % NET_EVERY === 0) f.ammo = Math.min(NET_MAX, f.ammo + 1);
  f.close = { at: world.t, d: dist, si: i };
  r.safe = world.t + 1.5;
  r.panic = Math.min(1, r.panic + 0.12);
  drop(world, i);
  const falls = r.mode !== 'fallen' && roll(f) < (dist < 0.75 ? 0.5 : 0.22);
  world.events.push({
    t: world.t,
    type: 'fpvSwipe',
    si: i,
    dist: Math.round(dist * 10) / 10,
    speed: Math.round(speed),
    n: f.swipes,
    ...(falls ? { fell: true as const } : {}),
  });
  if (falls) trip(world, i);
  else if (r.mode !== 'fallen') mode(world, r, 'duck', 1.05 + roll(f) * 0.4);
  yell(world, i, 'swipe', true);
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
    const other = who(world, 1 - i)!;
    // Away from it, not too far, and they like to stay together.
    const score =
      off * 0.5 -
      far * 0.45 -
      Math.hypot(x - other.pos.x, z - other.pos.z) * 0.3 +
      roll(f) * 7 -
      (r.goal && r.goal.x === x && r.goal.z === z ? 30 : 0);
    if (score > best) {
      best = score;
      r.goal = { x, y: 0, z };
    }
  }
}

/** What a runner does this tick while the drone is up (from `updateDriver`, acting as that suspect). */
export function fpvRun(world: World): { pose: number[]; yaw: number; rate: number; turn: number } | null {
  const f = world.fpv;
  if (!f || f.phase === 'done' || world.si > 1) return null;
  const i = world.si as 0 | 1;
  const r = f.runners[i];
  const d = world.driver;
  if (r.out) return null;
  const holding = r.bag.length && r.mode !== 'fallen';
  if (holding && d.stage) d.stage.hold = 'lootBag';
  else if (d.stage) delete d.stage.hold;
  const toDrone = Math.atan2(f.pos.x - d.pos.x, f.pos.z - d.pos.z);
  let yaw: number;
  if (f.phase === 'tour') {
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
  } else if (f.phase === 'fall') {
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
    const near = dist2d(f.pos, d.pos);
    const hover = Math.hypot(f.vel.x, f.vel.z) < 3.4 && near < 2.6 && f.pos.y < 3 && !f.spareAt;
    const helping = rescue(world, i);
    if (!helping && world.t > r.until && r.mode !== 'run') {
      if (r.mode === 'hide' && !(near < 4.5 && roll(f) < DT * 3) && world.t < r.at + 6) {
        // Stays down until it finds them or their nerve goes.
      } else {
        mode(world, r, 'run', 0);
        nextGoal(world, i);
      }
    }
    if (hover && !helping && (r.mode === 'run' || r.mode === 'hide') && world.t > r.safe) {
      mode(world, r, 'swat', 1.1);
      r.safe = world.t + 2.6;
      yell(world, i, 'swat', true);
    }
    if (!helping && r.mode === 'run' && roll(f) < DT * 0.16) mode(world, r, 'look', 0.75);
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
      }
      // A kick that finds nothing: the other foot was not ready for that.
      if (r.v === 2 && world.t - r.at > 0.8 && world.t - r.at - DT <= 0.8 && roll(f) < 0.55)
        trip(world, i, true);
    } else if (r.mode === 'help') {
      const at = who(world, 1 - i)!.pos;
      yaw = Math.atan2(at.x - d.pos.x, at.z - d.pos.z);
    } else if (r.mode === 'hide') yaw = toDrone;
    else {
      if (!r.goal) nextGoal(world, i);
      const pace = r.mode === 'duck' ? (r.v === 2 ? 0 : 2.1) : r.mode === 'look' ? 3 : 3.3 + r.panic;
      yaw = r.goal ? chase(world, r.goal, pace) : d.yaw;
      if (!helping && r.goal && dist2d(d.pos, r.goal) < 0.8) {
        const cover = SPOTS.some(([x, z, h]) => h && x === r.goal!.x && z === r.goal!.z);
        if (cover && r.mode === 'run') {
          mode(world, r, 'hide', 1.6 + roll(f) * 2.4);
          yell(world, i, 'hide');
        } else nextGoal(world, i);
      }
    }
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
  if (!dead) return;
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

function tour(world: World, f: Fpv, input: PlayerInput): void {
  const t = world.t - f.at;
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
  const def = world.incident.fpv!;
  while (f.told < def.tour.length && def.tour[f.told]!.at <= t) {
    const l = def.tour[f.told++]!;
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
  if (t > FPV_SKIP_AFTER && (input.interact || input.fire || input.jump)) f.skip = true;
  if (t < TOUR_S && !f.skip) return;
  phase(world, 'fly');
  raiseFlag(world, 'fpvFly');
  f.battery = 1;
  for (const r of f.runners) {
    mode(world, r, 'run', 0);
    r.safe = world.t + 1;
    r.goal = null;
  }
}

function passes(world: World, f: Fpv): void {
  for (const i of [0, 1] as const) {
    const r = f.runners[i];
    const d = who(world, i)!;
    if (r.out || world.t < r.safe || r.mode === 'fallen') continue;
    const dy = f.pos.y - clamp(f.pos.y, d.pos.y, d.pos.y + 1.4);
    const dist = Math.max(0, Math.hypot(f.pos.x - d.pos.x, dy, f.pos.z - d.pos.z) - 0.25);
    const speed = Math.hypot(
      f.vel.x - (d.pos.x - d.prevPos.x) / DT,
      f.vel.y,
      f.vel.z - (d.pos.z - d.prevPos.z) / DT,
    );
    if (dist < SWIPE_M && speed > SWIPE_SPEED) swipe(world, i, dist, speed);
  }
}

/** How near the two of them come to each other when it is over. */
const GATHER_M = 1.7;

/** The chase is over: whoever is still in it puts their hands up. */
export function finish(world: World, f: Fpv, why: 'dropped' | 'battery' | 'netted'): void {
  const def = world.incident.fpv!;
  phase(world, 'fall');
  f.held = why !== 'battery';
  // A net already in the air can win it while the drone lies in pieces: the picture comes back for the end.
  f.spareAt = 0;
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
function circle(world: World, f: Fpv, t: number): void {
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
  const r = 2.9 + (apart > 4 ? 0 : apart);
  const k = Math.min(1, t * 1.5) * 1.5;
  f.vel.x = damp(f.vel.x, clamp((mid.x + Math.sin(a) * r - f.pos.x) * k, -6, 6), 5, DT);
  f.vel.z = damp(f.vel.z, clamp((mid.z + Math.cos(a) * r - f.pos.z) * k, -6, 6), 5, DT);
  f.vel.y = damp(f.vel.y, clamp((2 - f.pos.y) * 1.6, -3, 3), 5, DT);
  const d = Math.hypot(mid.x - f.pos.x, mid.z - f.pos.z);
  f.yaw = turnTo(f.yaw, Math.atan2(f.pos.x - mid.x, f.pos.z - mid.z), 1 - Math.exp(-6 * DT), 5 * DT);
  f.pitch = damp(f.pitch, clamp(Math.atan2(0.6 - f.pos.y, Math.max(d, 1)), -1, 0.2), 6, DT);
  f.roll = damp(f.roll, 0.06, 5, DT);
  f.tilt = { f: damp(f.tilt.f, 0.05, 5, DT), r: damp(f.tilt.r, 0.1, 5, DT) };
}

function fall(world: World, f: Fpv): void {
  const t = world.t - f.at;
  const floor = heightAt(world.level, f.pos.x, f.pos.z) + 0.13;
  f.throttle = damp(f.throttle, f.held ? 0.4 : 0, 3, DT);
  if (f.held) circle(world, f, t);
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

/** One tick of the drone and of what it does to the two of them; `input` is the pilot's. */
export function updateFpv(world: World, input: PlayerInput): void {
  const f = world.fpv;
  if (!f || f.phase === 'done') return;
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
  if (f.phase === 'tour') {
    f.fireHeld = input.fire;
    return tour(world, f, input);
  }
  updateNets(world, f, input);
  if (world.fpv!.phase !== 'fly' && world.fpv!.phase !== 'fall') return;
  if (f.phase === 'fall') return fall(world, f);
  if (f.runners.every((r) => r.out)) {
    phase(world, 'done');
    raiseFlag(world, 'fpvDone');
    return;
  }
  if (f.spareAt) {
    // Wrecked: it drops where it hit, the picture is snow, and somebody runs to the trunk.
    f.throttle = 0;
    f.snow = 1;
    f.vel = { x: f.vel.x * 0.94, y: f.vel.y - G * DT, z: f.vel.z * 0.94 };
    f.roll += 5 * DT;
    f.pos = { x: f.pos.x + f.vel.x * DT, y: f.pos.y + f.vel.y * DT, z: f.pos.z + f.vel.z * DT };
    const floor = heightAt(world.level, f.pos.x, f.pos.z) + 0.1;
    if (f.pos.y < floor) f.pos.y = floor;
    if (world.t < f.spareAt) return;
    f.spareAt = 0;
    launch(world, f, input);
    return;
  }
  f.battery = Math.max(0, f.battery - DT / FPV_BATTERY_S);
  fly(world, f, input);
  look(f, input);
  f.pos = { x: f.pos.x + f.vel.x * DT, y: f.pos.y + f.vel.y * DT, z: f.pos.z + f.vel.z * DT };
  people(world, f);
  solids(world, f);
  if (f.spareAt) return;
  passes(world, f);
  if (f.runners.every((r) => r.out || !r.bag.length) && f.runners.every((r) => r.mode !== 'fallen'))
    finish(world, f, 'dropped');
  else if (f.battery <= 0) finish(world, f, 'battery');
}

/** The spare goes up behind whichever of them is still running, over the cars, pointed the way you look. */
function launch(world: World, f: Fpv, input: PlayerInput): void {
  const i = f.runners[0].out ? 1 : 0;
  const d = who(world, i)!;
  const b = world.level.bounds;
  f.yaw = input.yaw;
  f.pos = {
    x: clamp(d.pos.x + Math.sin(f.yaw) * 8, Math.max(b.minX + 5, -5), b.maxX - 5),
    y: 5.5,
    z: clamp(d.pos.z + Math.cos(f.yaw) * 8, b.minZ + 5, b.maxZ - 5),
  };
  f.vel = { x: 0, y: 0, z: 0 };
  f.tilt = { f: 0, r: 0 };
  f.roll = 0;
  f.pitch = clamp(input.pitch, -1.3, 1.1);
  f.snow = 0.8;
  world.events.push({ t: world.t, type: 'fpvPhase', to: 'spare' });
  const def = world.incident.fpv!;
  say(
    world,
    { type: 'speak', who: 'officer', text: def.spare[(f.lost - 1) % def.spare.length]! },
    { how: 'remark' },
  );
}

export type FpvFrame = {
  phase: FpvPhase;
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  tilt: readonly [forward: number, right: number];
  throttle: number;
  battery: number;
  snow: number;
  speed: number;
  lost: number;
  swipes: number;
  left: number;
  dead?: true;
  close?: { at: number; d: number };
  ammo: number;
  score: number;
  combo: number;
  best: number;
  caught: number;
  /** Nets in the air: where, which way, how far open. */
  nets?: { pos: Vec3; yaw: number; pitch: number; open: number }[];
  /** Runners under a net, and since when. */
  netted?: { si: number; at: number }[];
};
export function fpvFrame(world: World): FpvFrame | undefined {
  const f = world.fpv;
  if (!f || f.phase === 'done') return undefined;
  const q = (v: number) => Math.round(v * 1000) / 1000;
  return {
    phase: f.phase,
    pos: { x: q(f.pos.x), y: q(f.pos.y), z: q(f.pos.z) },
    yaw: q(f.yaw),
    pitch: q(f.pitch),
    roll: q(f.roll),
    tilt: [q(f.tilt.f), q(f.tilt.r)],
    throttle: q(f.throttle),
    battery: q(f.battery),
    snow: q(f.snow),
    speed: q(Math.hypot(f.vel.x, f.vel.y, f.vel.z)),
    lost: f.lost,
    swipes: f.swipes,
    left: f.runners.reduce((n, r) => n + (r.out ? 0 : r.bag.length), 0),
    ammo: f.ammo,
    score: f.score,
    combo: f.close && world.t - f.close.at < COMBO_S ? f.combo : 0,
    best: f.best,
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
      ? { netted: f.runners.flatMap((r, si) => (r.net ? [{ si, at: r.net }] : [])) }
      : {}),
    ...(f.spareAt ? { dead: true as const } : {}),
    ...(f.close ? { close: { at: f.close.at, d: f.close.d } } : {}),
  };
}
/** Between two frames of the same flight. */
export function fpvBetween(a: FpvFrame, b: FpvFrame | undefined, k: number): FpvFrame {
  // A spare going up is a cut, not a flight across the lot.
  if (!b || b.dead !== a.dead || b.lost !== a.lost) return a;
  const l = (p: number, q: number) => lerp(p, q, k);
  const nets = b.nets?.length === a.nets?.length ? b.nets : undefined;
  return {
    ...a,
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
];

/** Every line of the flight, with who says it: the first flight's in order, then the ones that wait for their moment. */
export function fpvLines(def: NonNullable<World['incident']['fpv']>): [who: string, text: string][] {
  const out: [string, string][] = def.tour.map((l) => [l.who, l.text]);
  for (const by of [def.swipe, def.swat, def.hide, def.netted, def.help])
    for (const who of ['driver', 'extra1'] as const) for (const text of by[who]) out.push([who, text]);
  for (const text of [...def.net, ...def.crash, ...def.spare]) out.push(['officer', text]);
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
