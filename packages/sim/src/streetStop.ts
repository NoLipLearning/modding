import { heightAt, wrapAngle } from '@ci/shared';
import { collideDoors, shutDoorCrossing } from './doors';
import { makeRoom } from './personalSpace';
import { openDoors, walkStep } from './walk';
import { officerSay } from './mission';
import { hashSeed } from './modifiers';
import { findPath } from './nav';
import { collide } from './player';
import { lineOfSight, walkerId } from './raycast';
import { offPost } from './residents';
import { geometryNow } from './stopCar';
import { DT, type Vehicle, type Walker, type World } from './types';
import { carPoint, collideCars, reachableSeat } from './vehicle';
import { lifeDisturbed } from './brain/life';

/**
 * Free roam: any person on the street can be stopped, cuffed, walked to the car, put in the back and
 * dropped off at the station, or let go again. All with the use key: a press stops them, holding it puts
 * the cuffs on (or takes them off), a tap lets them go (or puts them in the car). About one in four runs.
 *
 * It works on everybody in `world.walkers`: passers-by, the men at the roadworks, the judge, and whoever is
 * on the ground after a taser. The state is on the walker, so co-op copies carry it, and the dice are
 * hashed from the seed, never `world.rng`. Nothing here happens outside free roam (`opts.freeRoam`).
 */
export type Stop = {
  /** Stopped, running for it, in cuffs, in the back of the car, or away at the station. */
  phase: 'held' | 'ran' | 'cuffed' | 'riding' | 'booked';
  /** The officer who has them (index), and since when. */
  by: number;
  since: number;
  /** How they take being stopped. */
  mood: 'hands' | 'phone' | 'stand';
  /** The press that did the last thing is still down: it does not count as the next one. */
  key?: true;
  /** Where they were when it started: they go back there. */
  from: { x: number; z: number };
  /** In the back of this car, on this seat. */
  car?: string;
  seat?: number;
  /** On the way to its back door on their own feet, since then; and sitting down in it, since then. */
  walkIn?: number;
  sitDown?: number;
  doorAt?: { x: number; z: number };
  /** At the station: walking in by the front door, until then. */
  goIn?: number;
  /** Seconds left standing in cuffs with nobody near. */
  alone?: number;
  /** The way round what is between them and the officer they follow. */
  path?: { x: number; z: number }[];
  stuck?: number;
};

/** How near, and how square on, to stop somebody (m; 1 is dead ahead). */
const REACH = 2.4;
const AHEAD = 0.8;
/** A runner is caught from this near (m), runs this fast (m/s; an officer sprints 5.7) and this long (s). */
const GRAB = 1.9;
const RUN = 4.3;
const RUN_FOR = 25;
/** Holding the key this long puts cuffs on, or takes them off (s). A tap is shorter than `TAP` of it. */
const CUFF_S = 1.6;
const TAP = 0.22;
/** Walk away this far from somebody you have stopped and they take it as a yes (m). */
const LEFT = 14;
/** In cuffs they walk this fast at most, and stop this near (m/s, m). */
const FOLLOW = 3.4;
const HEEL = 1.4;
/** Left standing in cuffs this long, somebody finds them a key (s). */
const FORGOTTEN = 60;
/** This near the car (m) they can be put in it. */
const CAR_NEAR = 5;
/** The back seats, in the car's own frame. */
const BACK = [
  { x: 0.4, z: -1.0 },
  { x: -0.4, z: -1.0 },
] as const;
/** The car this near the station, and stopped, is a drop-off (m, m/s). */
const STATION = 25;
/** They are back on the street after this long (s), once nobody is there to see it. */
const JAIL: [number, number] = [60, 90];
const UNSEEN = 35;
const HIDDEN = -10;
/** Where they stand to get in: this far out from the middle of the car (m). Sitting down takes this long (s). */
const DOOR_OUT = 1.3;
const SIT_DOWN = 0.6;
/** The longest anybody walks from the car to the front desk (s). */
const WALK_IN = 22;

/** Not out on the street: in the back of a car, or away. Nothing out there can touch or see them. */
export const offStreet = (w: Walker): boolean => w.stop?.phase === 'riding' || w.stop?.phase === 'booked';

/** Already in a cell. */
const jailed = (w: Walker) => !!w.post?.id.startsWith('inmate');

/** Whether they have the cuffs on their wrists. */
export const inCuffs = (w: Walker): boolean =>
  w.stop?.phase === 'cuffed' || w.stop?.phase === 'riding' || w.stop?.phase === 'booked';

/** Somebody is putting the cuffs on them: they turn round, hands behind them. */
const cuffing = (world: World, w: Walker): boolean => {
  const o = world.officers[w.stop?.by ?? -1];
  return !!o && o.cuffProg > 0.25 && Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < REACH;
};

/** The pose of somebody who has been stopped, or undefined. */
export function stopPose(
  w: Walker,
  world?: World,
): 'handsUp' | 'holdPhone' | 'cuffedStand' | 'cuffedRide' | undefined {
  const s = w.stop;
  if (!s || w.down) return undefined;
  if (s.phase === 'cuffed') return 'cuffedStand';
  if (s.phase === 'riding') return s.walkIn !== undefined ? 'cuffedStand' : 'cuffedRide';
  if (s.phase === 'booked') return s.goIn !== undefined ? 'cuffedStand' : undefined;
  if (s.phase !== 'held') return undefined;
  if (world && cuffing(world, w)) return 'cuffedStand';
  return s.mood === 'hands' ? 'handsUp' : s.mood === 'phone' ? 'holdPhone' : undefined;
}

/** Whoever the acting officer is facing and could do something about now, or -1. */
function facing(world: World): number {
  const o = world.officer;
  if (!world.opts.freeRoam || !o.alive || o.seated || o.hose || o.weapon === 4) return -1;
  const [fx, fz] = [-Math.sin(o.yaw), -Math.cos(o.yaw)];
  let best = -1;
  let near = Infinity;
  for (const [i, w] of world.walkers.entries()) {
    if (offStreet(w) || jailed(w)) continue;
    // On the ground for good is for the medics; winded or tased is for you.
    if (w.down && world.bodies?.[walkerId(i)]?.upAt === undefined) continue;
    const dx = w.pos.x - o.pos.x;
    const dz = w.pos.z - o.pos.z;
    const d = Math.hypot(dx, dz);
    if (d >= REACH) continue;
    const ahead = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
    if (d > 0.5 && ahead < (w.down ? 0.5 : AHEAD)) continue;
    // Whoever you are looking at, before whoever is nearest, and the ones you already have before the rest.
    const rank = d + (1 - ahead) * 6 - (w.stop ? 0.4 : 0);
    if (rank >= near) continue;
    const y = heightAt(world.level, w.pos.x, w.pos.z);
    if (!w.down && !lineOfSight(world, { ...o.pos, y: o.pos.y + 1.3 }, { ...w.pos, y: y + 1.2 })) continue;
    if (w.down && shutDoorCrossing(world, o.pos, w.pos) !== null) continue;
    best = i;
    near = rank;
  }
  return best;
}

/** A cruiser of the unit's with room in the back, close to somebody in cuffs. */
function carFor(world: World, w: Walker): { car: Vehicle; seat: number } | null {
  let best: { car: Vehicle; seat: number } | null = null;
  let near = CAR_NEAR;
  for (const car of world.cars) {
    if (!car.police || car.ai || car.ambulance || car.rail !== undefined || Math.abs(car.speed) > 0.5)
      continue;
    const d = Math.hypot(car.pos.x - w.pos.x, car.pos.z - w.pos.z);
    const seat = BACK.findIndex(
      (_b, k) =>
        !world.walkers.some((x) => x.stop?.phase === 'riding' && x.stop.car === car.id && x.stop.seat === k),
    );
    if (seat < 0 || d >= near) continue;
    best = { car, seat };
    near = d;
  }
  return best;
}

/** What the use key would do to the person in front of you, or null. */
export function stopHint(world: World): string | null {
  const w = world.walkers[facing(world)];
  if (!w) return null;
  const busy = world.officer.cuffProg > TAP;
  const s = w.stop;
  // At your own car door the key is for the door.
  if (!s && reachableSeat(world)) return null;
  if (!s || s.phase === 'ran') return w.down ? 'F  Hold: handcuff' : s ? 'F  Grab them' : 'F  Stop them';
  if (s.phase === 'cuffed') {
    if (busy) return 'Taking the cuffs off…';
    return `${carFor(world, w) ? 'F  Tap: put them in the back' : 'They follow you. Walk them to your car'}   F  Hold: cuffs off`;
  }
  return busy ? 'Handcuffing…' : 'F  Hold: handcuff   F  Tap: let them go';
}

function tell(world: World, wi: number, cue: 'stare' | 'bump'): void {
  (world.stopSays ??= []).push({ wi, cue, t: world.t });
}

function begin(world: World, w: Walker, wi: number): void {
  const n = (world.stopsMade = (world.stopsMade ?? 0) + 1);
  const roll = hashSeed(`stop:${world.seed}:${wi}:${n}`) % 100;
  // Somebody at work, or with a trial on, has nowhere to run to.
  const runs = !w.down && !w.post && w.job === undefined && roll < 26;
  w.stop = {
    phase: runs ? 'ran' : 'held',
    by: world.officers.indexOf(world.officer),
    since: world.t,
    mood: roll < 60 ? 'hands' : roll < 80 ? 'phone' : 'stand',
    from: { x: w.pos.x, z: w.pos.z },
    ...(w.down ? {} : { key: true as const }),
  };
  lifeDisturbed(w);
  delete w.react;
  delete w.waitT;
  delete w.pose;
  if (w.down) {
    world.officer.cuffProg = DT / CUFF_S;
    return;
  }
  offPost(w);
  officerSay(world, "Stop! Don't move!");
  if (!runs) tell(world, wi, 'stare');
}

/** Off they go: back to where they were, with somewhere to be. */
function release(w: Walker): void {
  const from = w.stop!.from;
  delete w.stop;
  if (w.post) return;
  w.react = { mode: 'return', delay: 0, t: 14, then: 0, speed: 2, from, home: { ...from } };
}

/**
 * The use key on somebody in the street. `pressed`: it went down this tick. True when the key was theirs
 * (nothing else it could do happens).
 */
export function useStop(world: World, held: boolean, pressed: boolean, orCar: boolean): boolean {
  const o = world.officer;
  const wi = facing(world);
  const w = world.walkers[wi];
  if (!w) {
    // Looked away: half a cuffing is no cuffing.
    o.cuffProg = 0;
    return false;
  }
  const s = w.stop;
  if (!s) {
    // At your own car door the key is for the door.
    if (!pressed || orCar) return false;
    begin(world, w, wi);
    return true;
  }
  if (s.key) {
    if (held) return true;
    delete s.key;
  }
  // Put down by a taser or a car on the way: that is the end of the running, and the press is for the cuffs.
  if (s.phase === 'ran' && w.down) {
    s.phase = 'held';
    delete w.react;
  }
  if (s.phase === 'ran') {
    if (!pressed || Math.hypot(w.pos.x - o.pos.x, w.pos.z - o.pos.z) > GRAB) return false;
    s.phase = 'held';
    s.mood = 'hands';
    s.since = world.t;
    s.by = world.officers.indexOf(o);
    s.key = true;
    delete w.react;
    tell(world, wi, 'bump');
    return true;
  }
  if (held) {
    // Only a press that started on them: walking up with the key down is not an arrest.
    if (o.cuffProg <= 0 && !pressed) return false;
    o.cuffProg += DT / CUFF_S;
    if (o.cuffProg < 1) return true;
    // For everybody: a partner still holding the key would take them straight off again.
    for (const x of world.officers) x.cuffProg = 0;
    s.since = world.t;
    s.by = world.officers.indexOf(o);
    s.key = true;
    if (s.phase === 'cuffed') {
      release(w);
      return true;
    }
    s.phase = 'cuffed';
    world.events.push({ t: world.t, type: 'streetCuffs', walker: wi, at: { ...w.pos } });
    officerSay(world, `Dispatch, ${o.name ?? 'Unit 12'}, one in custody.`);
    tell(world, wi, 'bump');
    return true;
  }
  if (o.cuffProg <= 0) return false;
  const tap = o.cuffProg < TAP;
  o.cuffProg = 0;
  if (!tap) return true;
  if (s.phase === 'held') {
    if (!w.down) release(w);
    return true;
  }
  const seat = w.down ? null : carFor(world, w);
  if (seat) {
    s.phase = 'riding';
    s.car = seat.car.id;
    s.seat = seat.seat;
    s.since = s.walkIn = world.t;
    delete s.path;
  }
  return true;
}

/** No nearer to somebody than this, however crowded it gets (m). */
const SHOULDER = 0.55;

/** Pushes `a` out to `min` from `b`. */
function keepOut(a: { x: number; z: number }, b: { x: number; z: number }, min: number): void {
  const [dx, dz] = [a.x - b.x, a.z - b.z];
  const d = Math.hypot(dx, dz);
  if (d >= min || d < 1e-6) return;
  a.x = b.x + (dx / d) * min;
  a.z = b.z + (dz / d) * min;
}

/** The way `go` points, bent round the nearest person standing in it. */
function roundPeople(
  at: { x: number; z: number },
  go: { x: number; z: number },
  others: readonly { x: number; z: number }[],
): { x: number; z: number } {
  let near = 1.2;
  let side = 0;
  for (const p of others) {
    const [dx, dz] = [p.x - at.x, p.z - at.z];
    const ahead = dx * go.x + dz * go.z;
    const across = dx * go.z - dz * go.x;
    if (ahead <= 0 || Math.abs(across) > 0.7 || ahead > near) continue;
    near = ahead;
    side = across > 0 ? -1 : 1;
  }
  if (!side) return go;
  const x = go.x + go.z * side * 1.4;
  const z = go.z - go.x * side * 1.4;
  const l = Math.hypot(x, z);
  return { x: x / l, z: z / l };
}

/** Keeps up with the officer who has them, round whatever is in the way. */
function follow(world: World, w: Walker, s: Stop): void {
  const o = world.officers[s.by];
  const d = o ? Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) : Infinity;
  if (!o || !o.alive || o.away || o.seated || d > 30) {
    // Left there. They wait, and after a good while somebody turns up with a key.
    s.alone = (s.alone ?? 0) + DT;
    const seen = world.officers.some((x) => Math.hypot(x.pos.x - w.pos.x, x.pos.z - w.pos.z) < 25);
    if (s.alone > FORGOTTEN && !seen) release(w);
    return;
  }
  delete s.alone;
  if (d <= HEEL) {
    delete s.path;
    turn(w, o.pos, 5);
    return;
  }
  const next = s.path?.[0];
  if (next && Math.hypot(next.x - w.pos.x, next.z - w.pos.z) < 0.4) s.path!.shift();
  if (s.path && !s.path.length) delete s.path;
  const to = s.path?.[0] ?? o.pos;
  const dx = to.x - w.pos.x;
  const dz = to.z - w.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  const v = Math.min(FOLLOW, Math.max(1, (d - HEEL) * 2));
  const was = { x: w.pos.x, z: w.pos.z };
  const others = [
    ...world.walkers.filter((x) => x !== w && !x.down && !offStreet(x)),
    ...world.officers.filter((x) => x.alive && !x.away && !x.seated),
  ].map((x) => x.pos);
  const aside = roundPeople(w.pos, { x: dx / l, z: dz / l }, others);
  w.pos.x += aside.x * v * DT;
  w.pos.z += aside.z * v * DT;
  for (const x of world.walkers)
    if (x !== w && !x.down && !x.post && !offStreet(x)) makeRoom(world, w.pos, x.pos);
  // Whoever could not step aside (somebody right behind them) is still not walked into.
  for (const p of others) keepOut(w.pos, p, SHOULDER);
  openDoors(world, w.pos);
  collideCars(world, w.pos, 0.3);
  collide(w.pos, 0.3, geometryNow(world).solids, world.level.bounds);
  collideDoors(world, w.pos, 0.3);
  const moved = Math.hypot(w.pos.x - was.x, w.pos.z - was.z);
  turn(w, to, 8);
  w.phase += (moved / DT) * DT * 4.5;
  s.stuck = moved < v * DT * 0.4 ? (s.stuck ?? 0) + 1 : 0;
  if (s.stuck < 8) return;
  s.stuck = 0;
  const way = findPath(world.level, { ...w.pos, y: 0 }, { ...o.pos, y: 0 });
  if (way?.length) s.path = way.map((p) => ({ x: p.x, z: p.z }));
}

const turn = (w: Walker, to: { x: number; z: number }, rate: number): void => {
  const yaw = Math.atan2(to.x - w.pos.x, to.z - w.pos.z);
  w.yaw = wrapAngle(w.yaw + wrapAngle(yaw - w.yaw) * Math.min(1, rate * DT));
};

/** Beside the back door on the side they are on. */
function backDoor(car: Vehicle, w: Walker): { x: number; z: number } {
  const across = (w.pos.x - car.pos.x) * Math.cos(car.yaw) - (w.pos.z - car.pos.z) * Math.sin(car.yaw);
  return carPoint(car, { x: (across < 0 ? -1 : 1) * DOOR_OUT, z: BACK[0].z });
}

/** To the back door on their own feet, and then down into the seat. True while they are at it. */
function getIn(world: World, w: Walker, s: Stop, car: Vehicle): boolean {
  if (s.walkIn !== undefined) {
    const door = backDoor(car, w);
    const far = Math.hypot(door.x - w.pos.x, door.z - w.pos.z);
    // The car is off, or something is in the way: in they go.
    if (far > 0.12 && far < 7 && Math.abs(car.speed) < 0.5 && world.t - s.walkIn < 5) {
      const v = Math.min(FOLLOW, 1.4 + far * 0.4) * DT;
      const k = Math.min(1, v / far);
      w.pos.x += (door.x - w.pos.x) * k;
      w.pos.z += (door.z - w.pos.z) * k;
      collideCars(world, w.pos, 0.3);
      turn(w, door, 8);
      w.phase += v * 4.5;
      return true;
    }
    delete s.walkIn;
    s.sitDown = far < 1 ? world.t : -9;
    s.doorAt = { ...door };
  }
  const k = Math.min(1, (world.t - (s.sitDown ?? -9)) / SIT_DOWN);
  const p = carPoint(car, BACK[s.seat ?? 0]!);
  const at = k < 1 && s.doorAt ? s.doorAt : p;
  w.pos.x = at.x + (p.x - at.x) * k;
  w.pos.z = at.z + (p.z - at.z) * k;
  w.yaw = car.yaw;
  return k < 1;
}

/** Out of the car at the station and in by its front door. True while they are on the way. */
function walkInside(world: World, w: Walker, s: Stop): boolean {
  if (s.goIn === undefined) return false;
  if (world.t < s.goIn && s.path?.length) {
    const path = s.path.map((p) => ({ ...p, y: 0 }));
    const was = { ...w.pos };
    const { yaw, arrived } = walkStep(world, w.pos, path, 1.9, 0.3);
    collideCars(world, w.pos, 0.3);
    w.yaw = wrapAngle(w.yaw + wrapAngle(yaw - w.yaw) * Math.min(1, 8 * DT));
    w.phase += Math.hypot(w.pos.x - was.x, w.pos.z - was.z) * 4.5;
    s.path = path;
    if (!arrived) return true;
  }
  delete s.goIn;
  delete s.path;
  w.ride = HIDDEN;
  return false;
}

/** The way from the car to the front desk, if there is one. */
function wayIn(world: World, w: Walker): { x: number; z: number }[] | undefined {
  const door = world.level.doors?.find((d) => d.id === 'station-lobby:lobbyDoor');
  if (!door) return undefined;
  const desk = { x: door.hinge.x + door.width / 2, y: 0, z: door.hinge.z - 1.6 };
  return findPath(world.level, { ...w.pos, y: 0 }, desk)?.map((p) => ({ x: p.x, z: p.z }));
}

/** One tick of somebody who has been stopped. True when that is all they do this tick. */
export function stopStep(world: World, w: Walker, wi: number): boolean {
  const s = w.stop;
  if (!s) return false;
  const o = world.officers[s.by];
  switch (s.phase) {
    case 'held':
      delete w.react;
      if (!o || Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > LEFT) release(w);
      else if (cuffing(world, w)) turn(w, { x: 2 * w.pos.x - o.pos.x, z: 2 * w.pos.z - o.pos.z }, 9);
      else turn(w, o.pos, 6);
      return true;
    case 'ran':
      if (world.t - s.since > RUN_FOR || !o) {
        delete w.stop;
        return false;
      }
      // Away from whoever is after them, for as long as it takes (`reactStep` does the running).
      w.react = {
        ...w.react,
        mode: 'flee',
        delay: 0,
        t: 3,
        then: 3,
        speed: RUN,
        from: { x: o.pos.x, z: o.pos.z },
        home: w.react?.home ?? { ...s.from },
      };
      return false;
    case 'cuffed':
      delete w.react;
      follow(world, w, s);
      return true;
    case 'riding': {
      const car = world.cars.find((c) => c.id === s.car);
      if (!car || car.wreck !== undefined) {
        s.phase = 'cuffed';
        s.since = world.t;
        return true;
      }
      if (getIn(world, w, s, car)) return true;
      const home = world.level.points.patrolCarStart ?? world.level.points.playerStart;
      const there = Math.hypot(car.pos.x - home.x, car.pos.z - home.z) < STATION;
      if (!there || Math.abs(car.speed) > 0.5 || world.t - s.since < 2) return true;
      s.phase = 'booked';
      s.since = world.t;
      {
        const out = backDoor(car, w);
        w.pos.x = out.x;
        w.pos.z = out.z;
        s.path = wayIn(world, w);
        s.goIn = world.t + WALK_IN;
      }
      world.booked = (world.booked ?? 0) + 1;
      return true;
    }
    case 'booked': {
      if (walkInside(world, w, s)) return true;
      const wait = JAIL[0] + (hashSeed(`jail:${world.seed}:${wi}`) % (JAIL[1] - JAIL[0]));
      const near = world.officers.some((x) => Math.hypot(x.pos.x - s.from.x, x.pos.z - s.from.z) < UNSEEN);
      if (world.t - s.since < wait || near) return true;
      w.pos.x = s.from.x;
      w.pos.z = s.from.z;
      delete w.ride;
      delete w.stop;
      if (w.post) delete w.post.off;
      return true;
    }
  }
}
