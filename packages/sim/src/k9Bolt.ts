import { dist2d, type SimEvent, type Vec3 } from '@ci/shared';
import { civActive, civFilm } from './civilians/ai';
import { FILM_MIN, SHOT_RANGE } from './crowd';
import { say } from './dialogue/floor';
import { K9_LAME } from './k9Hurt';
import { ring, type K9Unit } from './k9';
import { isCrisis } from './k9Calm';
import { dropFind } from './k9Find';
import { dropTrack } from './k9Track';
import { findPath, walkable } from './nav';
import { pointAt } from './points';
import { lineOfSight } from './raycast';
import { createRng } from './rng';
import { scenePlaying } from './scene';
import { DT, type World } from './types';
import { walkStep } from './walk';

/**
 * The K9 and gunfire. A shot near him and he drops whatever he was doing, runs to the police car (or
 * back to where he started), and stays down there until it has been quiet for a while. What happens when
 * one hits him is in `k9Hurt.ts`. If an officer's round goes right past him, whoever is watching has something to say
 * about it, once a call. All dice here are made from the call's seed, never the call's own stream.
 */
export type K9Bolt = {
  /** The last shot he heard. */
  shotAt: number;
  since: number;
  /** Where he is running to is reached (or he can't get any further). */
  there?: true;
  /** When the people watching speak up about the round that nearly got him. */
  booAt?: number;
  /** Who among them says it, as soon as nobody else is talking. */
  booer?: string;
};

const RUN = 6;
const QUIET_S = 10;
/** He settles where he is if the way there takes longer than this. */
const RUN_S = 20;
/** The most he may move in one tick, even when a wall pushes him. */
const STEP_M = 0.35;
/** A round this close to him is a close one, and how high up the middle of him is. */
const CLOSE_M = 1;
const MIDDLE_M = 0.45;
const FAR_M = 80;
const BOO_S = 1.6;
const WATCH_M = 25;
const FILMERS = 3;
/** Half a car, with room for a dog beside it. */
const CAR = { x: 1.35, z: 2.9 };

export const BOO_LINES = [
  'Boo! You almost shot the dog!',
  'Hey! Hey! Watch the dog!',
  "That's a dog! You nearly shot a dog!",
  "Boo! I'm sending this to everybody.",
];

type Shot = Extract<SimEvent, { type: 'shot' }>;

/** How near a round's line of flight came to a point. */
function passes(from: Vec3, dir: Vec3, hit: Shot['hit'], p: Vec3): number {
  const long = hit && 'p' in hit ? Math.hypot(hit.p.x - from.x, hit.p.y - from.y, hit.p.z - from.z) : FAR_M;
  const v = { x: p.x - from.x, y: p.y - from.y, z: p.z - from.z };
  const t = Math.min(long, Math.max(0, v.x * dir.x + v.y * dir.y + v.z * dir.z));
  return Math.hypot(v.x - dir.x * t, v.y - dir.y * t, v.z - dir.z * t);
}

function closeOne(e: Shot, k: K9Unit): boolean {
  const p = { ...k.dog.pos, y: MIDDLE_M };
  return (
    e.by === 'officer' &&
    [{ dir: e.dir, hit: e.hit }, ...(e.pellets ?? [])].some((r) => passes(e.from, r.dir, r.hit, p) < CLOSE_M)
  );
}

/** The way to the far side of the police car from the shot, else to where he started, else nowhere. */
function wayOut(world: World, from: Vec3): Vec3[] {
  const { dog, home } = world.k9!;
  const car = world.cars
    .filter((c) => c.police && !c.ai && !c.ambulance && Math.abs(c.speed) < 0.5)
    .sort((a, b) => dist2d(a.pos, dog.pos) - dist2d(b.pos, dog.pos))[0];
  const by = car?.pos ?? pointAt(world, 'patrolCar');
  /** Inside the car (a moving one is not on the walking map). */
  const inCar = (x: number, z: number): boolean => {
    if (!car) return false;
    const [dx, dz] = [x - car.pos.x, z - car.pos.z];
    const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
    return Math.abs(dx * c - dz * s) < CAR.x && Math.abs(dx * s + dz * c) < CAR.z;
  };
  const clear = (path: Vec3[]): boolean => {
    let a: Vec3 = dog.pos;
    for (const b of path) {
      const n = Math.ceil(dist2d(a, b) / 0.3);
      for (let i = 1; i <= n; i++)
        if (inCar(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
      a = b;
    }
    return true;
  };
  if (by) {
    const away = Math.atan2(by.x - from.x, by.z - from.z);
    for (const r of [1.8, 2.4, 3.2])
      for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const p = { x: by.x + Math.sin(away + turn) * r, y: 0, z: by.z + Math.cos(away + turn) * r };
        if (inCar(p.x, p.z) || !walkable(world.level, p, p)) continue;
        const path = findPath(world.level, dog.pos, p);
        if (path && clear(path)) return path;
      }
  }
  return findPath(world.level, dog.pos, home) ?? [];
}

/** Whatever he was at is over. A man he was holding stays as he is. */
export function dropAll(world: World): void {
  const k = world.k9!;
  delete k.chase;
  delete k.sawRun;
  delete k.calm;
  delete k.petUntil;
  dropTrack(world);
  dropFind(world);
}

/** The ones watching get their phones out, and the nearest of them is about to say something. */
export function boo(world: World): string | undefined {
  const k = world.k9!;
  const at = { ...k.dog.pos, y: MIDDLE_M };
  const who = world.civilians
    .filter(
      (c) =>
        civActive(c) &&
        c.hp > 0 &&
        !c.fighter &&
        dist2d(c.pos, at) < WATCH_M &&
        lineOfSight(world, { ...c.pos, y: 1.5 }, at),
    )
    .sort((a, b) => dist2d(a.pos, at) - dist2d(b.pos, at))[0];
  const speaks = who && !scenePlaying(world);
  if (speaks) civFilm(world, who);
  // Passers-by never speak: they stop, turn round and film it.
  const near = world.walkers
    .map((w) => ({ w, m: dist2d(w.pos, at) }))
    .filter(({ w, m }) => !w.down && !w.post && !w.stop && m >= FILM_MIN && m < WATCH_M)
    .sort((a, b) => a.m - b.m);
  for (const { w } of near.slice(0, FILMERS)) {
    const home = w.react?.home;
    w.react = {
      mode: 'film',
      delay: 0,
      t: 8,
      then: 4,
      speed: 3.6,
      from: { x: at.x, z: at.z },
      ...(home ? { home } : {}),
    };
    delete w.waitT;
    delete w.pose;
  }
  return speaks ? who.id : undefined;
}

/** The line itself, into the first gap in the talk (the radio may well be going). True once it is over with. */
export function booLine(world: World, id: string, lines: readonly string[]): boolean {
  const f = world.floor;
  const c = world.civilians.find((x) => x.id === id);
  if (c && civActive(c) && (f.now.talk || world.t < f.freeAt.talk)) return false;
  if (!c || !civActive(c)) return true;
  const text = createRng((world.seed ^ 0xb00b00) >>> 0).pick(lines);
  // A conversation that started in the meantime would swallow it: it goes in before their next word, which waits.
  const scene = scenePlaying(world) ? world.scene! : null;
  say(world, { type: 'speak', who: 'civilian', civ: c.id, text }, scene ? { how: 'cut' } : {});
  if (scene) scene.at = Math.max(scene.at, (f.now.talk?.until ?? world.t) + 0.35);
  c.speakAt = Math.max(c.speakAt, world.t + 6);
  return true;
}

/** Quiet for long enough: he gets up and goes back to his visit. */
function backToWork(world: World): void {
  const k = world.k9!;
  const { mission, driver } = world;
  delete k.bolt;
  k.path = [];
  k.since = world.t;
  if (k.find) k.find.since = world.t;
  if (k.phase === 'leaving') {
    k.path = findPath(world.level, k.dog.pos, k.home) ?? [{ ...k.home }];
    k.dog.mode = 'walk';
    return;
  }
  // On his way to the officer who called him: he carries on from here (k9Find.ts).
  if (k.toOfficer) return;
  // One that has been hit is done working for the day.
  const sniffing = k.hp === undefined && (k.phase === 'approach' || k.phase === 'sniff') && !isCrisis(world);
  if (sniffing && !mission.ended && !driver.escaped && driver.hp > 0) {
    // He never got to finish his sniff: from the top.
    const start = ring(world)[0]!;
    k.path = [...(findPath(world.level, k.dog.pos, start) ?? []), start];
    k.phase = 'approach';
    k.dog.mode = 'walk';
    return;
  }
  k.phase = 'result';
  k.dog.mode = 'sit';
}

/** Off to the car, away from `from`; or, if he is on his way there already, he stays there longer. */
export function startBolt(world: World, from: Vec3): void {
  const k = world.k9!;
  if (!k.bolt) {
    dropAll(world);
    k.path = wayOut(world, from);
    k.dog.mode = 'walk';
  }
  k.bolt = { ...(k.bolt ?? { since: world.t }), shotAt: world.t };
}

/** Listens for shots, and runs all of the above. True while he is hiding (his visit waits). */
export function updateBolt(world: World): boolean {
  const k = world.k9!;
  const { events } = world;
  let i = k.heard ?? events.findIndex((e) => e.t >= world.t - DT / 2);
  if (i < 0) i = events.length;
  k.heard = events.length;
  for (; i < events.length; i++) {
    const e = events[i]!;
    if (e.type !== 'shot' || (!k.bolt && dist2d(e.from, k.dog.pos) > SHOT_RANGE)) continue;
    if (k.phase === 'waiting') {
      // Still in the car: he stays in it until it is quiet.
      k.at = Math.max(k.at, world.t + QUIET_S);
      continue;
    }
    startBolt(world, e.from);
    if (!k.booed && !isCrisis(world) && closeOne(e, k)) {
      k.booed = true;
      k.bolt!.booAt = world.t + BOO_S;
    }
  }
  const b = k.bolt;
  if (!b) return false;
  if (b.booAt !== undefined && world.t >= b.booAt) {
    delete b.booAt;
    b.booer = boo(world);
  }
  if (b.booer && booLine(world, b.booer, BOO_LINES)) delete b.booer;
  if (world.t - b.shotAt > QUIET_S && (b.there || world.t - b.since > RUN_S)) {
    backToWork(world);
    return true;
  }
  if (b.there) return true;
  const p = k.dog.pos;
  const was = { ...p };
  if (k.path.length && world.t - b.since < RUN_S) {
    k.dog.yaw = walkStep(world, p, k.path, k.lame ? K9_LAME : RUN, 0.25).yaw;
    const m = dist2d(was, p);
    if (m > STEP_M) {
      p.x = was.x + ((p.x - was.x) * STEP_M) / m;
      p.z = was.z + ((p.z - was.z) * STEP_M) / m;
    }
    return true;
  }
  b.there = true;
  k.path = [];
  k.dog.mode = 'low';
  return true;
}
