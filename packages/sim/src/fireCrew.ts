import { getsUp } from './bleed';
import { bowlOver, onFoot, reeling } from './carHit';
import { WINDED_S, bodyFrame, dropPerson, hitAgain, type Blow, type Weapon } from './bodies';
import { TASED } from './tased';
import { estimateLineSeconds, wrapAngle, type Vec3, type Zone } from '@ci/shared';
import { planLane, walkInPoint, type Lane } from './backup';
import { burstDoors } from './doors';
import { roundCars } from './roundCar';
import { ahead, clearance, crosses, standable, stepRound, towards, wayTo } from './emsCrew';
import { burning, douse, family, flareUp, lightFire, putOut, runLine, type Fire } from './fires';
import { FIRE_RADIO, FIRE_YELLS, type YellWhen } from './fireCrewLines';
import { GET_UP_S, THROW_AT, THROW_S, type CrewAct } from './fireCrewPose';
import { BLANKET_MEN, cornerOf, dice, edgeOf, foamAt, sheetWay, updateSheet, waysOf } from './fireWays';
import { atEngine, bitAt, bits, headOf } from './fireLines';
import { solids, walled } from './fuel';
import { hoseFrame, lentTo, holderOf, offHand, updateHoses, type LooseHose } from './hoseHold';
import { radio } from './mission';
import { findPath, walkable } from './nav';
import { makeRoom } from './personalSpace';
import { collide } from './player';
import { pointInBox } from './raycastTags';
import { geometryNow } from './stopCar';
import { DT, type Frame, type Vehicle, type World } from './types';
import { carPoint, clearOfPeople, collideCars, newCar } from './vehicle';
import { walkStep } from './walk';
import { aimJet, jetAt, jetFrom, jetNear, jetTime, type Jet } from './water';

/**
 * The fire department. Any fire (see `fires.ts`) brings Engine 1: far too many of them pile out, and
 * between them they put it out, mostly by accident. Two hoses that hit everything else first, a third
 * hose nobody has hold of, buckets (one of which is not water), an axe and somebody running in circles.
 * Now and then the captain sends the whole ring of them round to the other side, hoses running, while the
 * fire creeps off to something else. Organized chaos (Eric, Dec 26): every man has his own place and job, runs
 * like somebody with weight, and the falls come one at a time so that each of them is seen. It goes out, they keep hosing, and they leave one behind. About
 * one time in twenty-five it beats them: the engine catches, and they drive off in it.
 *
 * Like the ambulance it is worked out inside the tick from the world alone, so every co-op player sees
 * the same mess. What the water looks like is the client's; where it goes and who it hits is here.
 */
export type { CrewAct } from './fireCrewPose';

/** Id of the engine in `world.cars`, and half its size. */
export const ENGINE = 'engine';
export const ENGINE_HALF = { x: 1.15, z: 3.6 };
/** Seconds from the call to it pulling up. */
export const FIRE_ETA = 13;
/** They come to a fire the officer has dealt with too, once the scene's own talk about it is over. */
const LATE_ETA = 16;
export const CREW = 12;

const CAPTAIN = 0;
const HOSE_A = 1;
const BACK_A = 2;
const HOSE_B = 3;
const BACK_B = 4;
export const LOOSE = 5;
const BUCKET_A = 6;
const BUCKET_B = 7;
const CAN = 8;
const PANICKER = 9;
const AXE = 10;
const LATE = 11;

/** The ones with a nozzle in their hands. */
export const STREAMS = [HOSE_A, HOSE_B, LOOSE] as const;

const DRIVE_SPEED = 12;
const BRAKE = 5;
const RUN = 4.3;
const RADIUS = 0.28;
/** Water: speed off the nozzle, and how much of a fire's heat a second of it takes, dead on. */
const HOSE_SPEED = 13;
export const HOSE_COOL = 0.085;
const BUCKET_COOL = 0.07;
const CAN_COOL = 0.02;
const NOZZLE_Y = 0.85;
/** The gun on the roof: how fast it throws, and the number its three jets start at. */
const GUN_SPEED = 15;
export const GUN = 20;
export const TALL = 1.5;
const HIT_R = 0.42;
/** They go on hosing this long after it is out, and are this long packing up at most. */
const SOAK_S = 9;
const PACK_S = 12;
/** After this long they have got the measure of it: it stops spreading, and the water starts to tell. */
const BEATEN_S = 26;
/** Nobody works at one fire longer than this: it is out by then whatever they have done. */
const GIVE_UP_S = 75;
/** How often it gets the better of them, and how long that takes to sink in. */
const LOSE = 0.04;
const LOST_S = 30;
/** Seconds between everybody being sent round to the other side. */
const SWAP_S: [number, number] = [16, 21];
const FIRST_SWAP_S = 12;
/** At least this long between two of them going over, so that each is a joke and not a heap. */
const FALL_GAP_S = 2.6;
/** How quickly a man gets up to speed (m/s a second), and how fast he can change direction (rad/s). */
const PICK_UP = 11;
const TURN = 8;
/** A nozzle swung right round, with him on it. */
const SPIN_S = 1.5;

export type FireMan = {
  pos: Vec3;
  yaw: number;
  act: CrewAct;
  /** When he started doing it. */
  since: number;
  path: Vec3[];
  /** In the engine: not out yet, or back in. */
  gone: boolean;
  /** Off the ground: on the roof, or jumping. */
  up?: number;
  /** When he gets out. */
  outAt: number;
  /** Where he works, when he has one place. */
  spot?: Vec3;
  /** Can't be knocked over again before this. */
  dryUntil: number;
  /** The last clear floor his body was on: where he gets up when it came to rest against a wall. */
  clear?: { x: number; z: number };
  /** Running: how fast he is going now, and which way. Missing when he stands. */
  run?: { v: number; dir: number; t: number };
  /** On the ground this long, when it was a car. */
  lieFor?: number;
  /** Buckets: full. */
  full?: true;
  /** On the medics' stretcher: how high (m). */
  ride?: number;
  /** Hoses: which fire he is on, until when, where the water is coming down, and a whirl he can't stop. */
  aim?: { fire: number; until: number; x: number; y: number; z: number };
  spin?: { from: number; yaw: number; dir: 1 | -1 };
};

/** How they go about it (`pickFight`). */
export type Fight = 'hoses' | 'cannon' | 'foam' | 'blanket';
export type FireCrew = {
  phase: 'enRoute' | 'driving' | 'work' | 'soak' | 'pack' | 'leaving' | 'gone';
  since: number;
  dueAt: number;
  fire: number;
  at: Vec3;
  lane?: Lane | null;
  base: Vec3;
  men: FireMan[];
  /** `by`: the officer who holds it, by index. */
  jets: (Jet & { man: number; t: number; hit?: true; by?: number })[];
  nextYell: number;
  said: number[];
  /** When an officer was last soaked, by index. */
  wet: number[];
  /** Hoses nobody has hold of, and who is not knocked over again yet by a hose of ours (`hoseHold.ts`). */
  loose?: LooseHose[];
  doused?: Record<string, number>;
  /** When the wrong bucket goes on. */
  oops?: number;
  /** When everybody next goes round, and which way. */
  swapAt?: number;
  swapDir?: 1 | -1;
  swapped?: number;
  /** When one of them last went over from the water. */
  fellAt?: number;
  /** They have the measure of it. */
  beaten?: true;
  /** This is one of the times it wins, and when they noticed. */
  doomed?: true;
  lost?: number;
  /** When the fire next makes a run for the engine, and the line that did. */
  runAt?: number;
  run?: number;
  savedAt?: number;
  /** How many were alight, to notice one more. */
  alight?: number;
  /** Hoses and buckets when missing. And where the gun on the roof is pointed. */
  fight?: Fight;
  gun?: { x: number; z: number };
};

export function updateFireCrew(world: World): void {
  const c = world.fireCrew;
  if (!c || c.phase === 'gone') {
    dispatch(world);
    return;
  }
  const car = world.cars.find((x) => x.id === ENGINE);
  c.jets = [];
  switch (c.phase) {
    case 'enRoute':
      arrive(world, c);
      return;
    case 'driving':
      drive(world, c, car);
      return;
    case 'leaving':
      leave(world, c, car);
      break;
    default:
      work(world, c, car);
  }
  updateHoses(world, c);
  yelling(world, c);
}

/** The way there on foot, and none at all when there isn't one: nobody goes through a wall to get to a fire. */
const route = (world: World, from: Vec3, to: Vec3): Vec3[] =>
  findPath(world.level, from, to) ? wayTo(world, from, to) : [];

const clearOfCars = (world: World, p: Vec3) =>
  !world.cars.some((v) => far(v.pos, p) < (v.half?.z ?? 2.4) + 0.3);

/** Somewhere to stand and fight it from: on his feet, able to get there, and nothing but air in between. */
function fits(world: World, c: FireCrew, p: Vec3, at: Vec3 = c.at): boolean {
  if (!standable(world, p) || walled(world, p, at, 0.9)) return false;
  if (!clearOfCars(world, p)) return false;
  const way = findPath(world.level, c.base, p);
  const end = way?.at(-1);
  if (!end || far(end, p) > 0.4) return false;
  let long = 0;
  way!.reduce((a, b) => ((long += far(a, b)), b), c.base);
  return long < far(c.base, p) * 1.7 + 8;
}

const fireOf = (world: World, c: FireCrew): Fire | undefined => world.fires?.find((f) => f.id === c.fire);
/** Everything still alight that came from the fire they were sent to. */
function blaze(world: World, c: FireCrew): Fire[] {
  const f = fireOf(world, c);
  return f ? family(world, f).filter((x) => burning(x) && !x.on) : [];
}
const nearest = (fires: Fire[], p: Vec3): Fire | undefined =>
  fires.reduce<Fire | undefined>(
    (a, b) => (a && Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b),
    undefined,
  );

function setPhase(world: World, c: FireCrew, phase: FireCrew['phase']): void {
  c.phase = phase;
  c.since = world.t;
}

// ---------------------------------------------------------------- the call

function dispatch(world: World): void {
  if (world.mission.ended) return;
  // A scene's own fire is left to the officer first: it is his moment, and they turn up after it.
  const f = world.fires?.find(
    (x) => !x.called && (x.piece ? !burning(x) || world.t - x.litAt > 60 : burning(x)),
  );
  if (!f) return;
  f.called = true;
  world.fireCrew = {
    phase: 'enRoute',
    since: world.t,
    dueAt: world.t + (f.piece ? LATE_ETA : FIRE_ETA),
    fire: f.id,
    at: { x: f.x, y: f.y, z: f.z },
    base: { x: f.x, y: 0, z: f.z },
    men: [],
    jets: [],
    nextYell: 0,
    said: [],
    wet: [],
  };
  radio(world, f.cause === 'bin' ? FIRE_RADIO.bin : FIRE_RADIO.fire);
}

function arrive(world: World, c: FireCrew): void {
  if (world.mission.ended) return;
  if (c.lane === undefined) c.lane = planLane(world, c.at, ENGINE_HALF);
  const lane = c.lane;
  const travel = lane ? lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
  if (world.t < c.dueAt - travel) return;
  if (lane) {
    const car = newCar(ENGINE, lane.start, lane.yaw, false);
    // Driven by itself and nobody else's car, exactly like the ambulance.
    car.ambulance = true;
    car.engine = true;
    car.half = { ...ENGINE_HALF };
    car.lights = true;
    car.siren = true;
    car.color = 0xc22a20;
    world.cars.push(car);
    setPhase(world, c, 'driving');
    return;
  }
  c.base = walkInPoint(world, c.at);
  // Somebody's car may be standing on it.
  if (!standable(world, c.base) || !clearOfCars(world, c.base))
    for (let k = 0; k < 40; k++) {
      const p = ahead(c.base, k * 2.4, 1 + k * 0.12);
      if (!standable(world, p) || !clearOfCars(world, p) || !findPath(world.level, p, c.at)) continue;
      c.base = p;
      break;
    }
  onScene(world, c, null);
}

function drive(world: World, c: FireCrew, car: Vehicle | undefined): void {
  const lane = c.lane;
  if (!car || !lane) {
    setPhase(world, c, 'gone');
    return;
  }
  const left = (lane.stop.x - car.pos.x) * Math.sin(car.yaw) + (lane.stop.z - car.pos.z) * Math.cos(car.yaw);
  const room = Math.min(left, clearOfPeople(world, car, 1) - 1);
  const want = room > 0.3 ? Math.min(DRIVE_SPEED, Math.sqrt(2 * BRAKE * room)) : 0;
  let throttle = Math.max(-1, Math.min(1, (want - car.speed) * 0.7));
  if (want === 0 && car.speed > 0.2) throttle = -1;
  const stopped = (left <= 0.3 && Math.abs(car.speed) < 0.3) || world.t - c.since > 25;
  car.input = { throttle: stopped ? 0 : throttle, steer: 0 };
  if (!stopped) return;
  car.siren = false;
  car.speed = 0;
  // The side of it that has a way to the fire.
  const sides = [1, -1].map((k) => carPoint(car, { x: k * (ENGINE_HALF.x + 0.6), z: 1.2 }));
  c.base = sides.find((p) => standable(world, p) && findPath(world.level, p, c.at)) ?? sides[0]!;
  onScene(world, c, car);
}

/** Where man `i` gets out: both cab doors, both crew doors and the back step. */
function door(world: World, c: FireCrew, car: Vehicle | null, i: number): Vec3 {
  if (!car) {
    const p = ahead(c.base, i * 2.4, 0.3 + (i % 3) * 0.3);
    return walkable(world.level, c.base, p) ? p : { ...c.base };
  }
  const x = (i % 2 ? 1 : -1) * (ENGINE_HALF.x + 0.6);
  const z = i % 4 < 2 ? 2.4 : 1.1;
  const back = { x: x * 0.4, z: -ENGINE_HALF.z - 0.7 };
  // A door that opens onto a wall is no good to him: the other side, or the back step.
  const ways = i >= 8 ? [back, { x, z }, { x: -x, z }] : [{ x, z }, { x: -x, z }, back];
  const ok = ways
    .map((o) => carPoint(car, o))
    .find((p) => standable(world, p) && findPath(world.level, p, c.base));
  return ok ?? { ...c.base };
}

function onScene(world: World, c: FireCrew, car: Vehicle | null): void {
  world.events.push({ t: world.t, type: 'fireCrew', phase: 'arrived' });
  setPhase(world, c, 'work');
  const from = car ? car.pos : c.base;
  // The scene's own fire was put out before they got here. It thinks again when it sees them.
  const f = fireOf(world, c);
  if (f?.piece && !burning(f)) {
    const again = lightFire(world, { x: f.x, y: 0, z: f.z, size: Math.max(1.25, f.size), cause: 'pump' });
    if (again) {
      again.root = f.id;
      again.called = true;
      again.heat = 1.1;
      again.creepAt = world.t + 2;
      c.fire = again.id;
    }
  }
  // Two hoses side on to the way they came in, so they have each other in the line of fire.
  const home = towards(c.at, from);
  const spot = (off: number, d: number): Vec3 => {
    for (const near of [d, d * 0.8, d * 1.2, d * 0.6, d * 0.45])
      for (const k of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, 3.1]) {
        const p = ahead(c.at, home + off + k, near);
        if (fits(world, c, p)) return p;
      }
    // Nowhere to see it from: as near as he can get.
    return route(world, c.base, c.at).at(-1) ?? { ...c.base };
  };
  const spots: Partial<Record<number, Vec3>> = {
    [CAPTAIN]: spot(0.15, 7),
    [HOSE_A]: spot(-0.75, 5.6),
    [BACK_A]: spot(-0.8, 6.5),
    [HOSE_B]: spot(0.85, 5.4),
    [BACK_B]: spot(0.9, 6.3),
    [LOOSE]: spot(-1.7, 6.2),
    [CAN]: spot(1.7, 2.6),
    [AXE]: toChop(world, c.at, c.base) ?? spot(2.6, 4),
    [LATE]: spot(0.4, 5.4),
  };
  c.men = Array.from({ length: CREW }, (_, i): FireMan => {
    const pos = { ...door(world, c, car, i), y: 0 };
    return {
      pos,
      yaw: towards(pos, c.at),
      act: 'run',
      since: world.t,
      path: [],
      gone: true,
      outAt: world.t + 0.15 + (i === LATE ? 9 : Math.floor(i / 3) * 0.55 + (i % 3) * 0.17),
      dryUntil: 0,
      ...(spots[i] ? { spot: spots[i] } : {}),
      ...(i === BUCKET_A || i === BUCKET_B ? { full: true as const } : {}),
    };
  });
  c.nextYell = world.t + 0.3;
  c.swapAt = world.t + FIRST_SWAP_S;
  c.swapDir = world.rng.next() < 0.5 ? 1 : -1;
  c.alight = blaze(world, c).length;
  c.runAt = world.t + world.rng.range(8, 13);
  // Only a fire of their own making can beat them, and only one with an engine there to lose.
  if (car && c.alight && !fireOf(world, c)?.piece && world.rng.next() < LOSE) c.doomed = true;
  c.fight = pickFight(world, c, car);
}

/** This is one of the times it beats them (for looking at it in the preview, and for the tests). */
export const doomCrew = (world: World): void => {
  const c = world.fireCrew;
  if (c?.phase !== 'work') return;
  c.doomed = true;
  if (c.fight !== 'hoses') setFight(world, 'hoses');
};
/** Has them do it this way (the preview and the tests again). */
export const setFight = (world: World, how: Fight): void => {
  const c = world.fireCrew;
  if (!c?.men.length) return;
  toHoses(
    world,
    c,
    world.cars.find((x) => x.id === ENGINE),
  );
  c.fight = how;
};

/** Everybody round to the other side: a big step round the ring, all the same way, whatever they are holding. */
function swap(world: World, c: FireCrew): void {
  const live = blaze(world, c);
  if (!live.length) return;
  // The ring goes round whatever is burning hardest now.
  const main = live.reduce((a, b) => (b.heat * b.size > a.heat * a.size ? b : a));
  c.fire = main.id;
  const old = c.at;
  c.at = { x: main.x, y: main.y, z: main.z };
  const dir = c.swapDir ?? 1;
  const by = world.rng.range(1.1, 1.7) * dir;
  c.men.forEach((m, i) => {
    if (!m.spot || i === AXE || m.gone) return;
    const a = towards(old, m.spot);
    const d = i === CAN ? 2.6 : Math.max(4.6, far(m.spot, old));
    for (const k of [1, 0.8, 1.2, 0.55, 1.5, 0.3, 0]) {
      const p = ahead(c.at, a + by * k, d);
      if (!fits(world, c, p)) continue;
      m.spot = p;
      break;
    }
    // Round the outside, not through the middle of it.
    const start = towards(c.at, m.pos);
    const turn = wrapAngle(towards(c.at, m.spot) - start);
    const way = Math.sign(turn) === dir || Math.abs(turn) < 0.5 ? turn : turn + dir * Math.PI * 2;
    const steps = Math.max(1, Math.ceil(Math.abs(way) / 0.6));
    const arc = Array.from({ length: steps }, (_, n) => ahead(c.at, start + (way * (n + 1)) / steps, d));
    const clear = arc.every((p, n) => walkable(world.level, n ? arc[n - 1]! : m.pos, p));
    m.path = Math.abs(way) < 4.4 && clear ? arc : route(world, m.pos, m.spot);
  });
  if (world.rng.next() < 0.3) c.swapDir = dir === 1 ? -1 : 1;
  c.swapped = world.t;
  yell(world, c, CAPTAIN, 'swap');
  c.nextYell = world.t + 0.5;
}

/** The fire makes a run for their engine, once or twice a visit. They stop it. Nearly always. */
function running(
  world: World,
  c: FireCrew,
  live: Fire[],
  car: Vehicle | undefined,
  on: number,
): 'none' | 'on' | 'there' {
  const line = world.fireLines?.find((l) => l.id === c.run);
  if (line?.end === 'there') return 'there';
  if (line && !line.end) return 'on';
  if (c.run !== undefined && c.savedAt === undefined && !c.doomed) {
    c.savedAt = world.t;
    c.nextYell = world.t + 0.1;
  }
  if (!car || !live.length || c.runAt === undefined || world.t < c.runAt) return 'none';
  // The one that will get there waits until they are worn out.
  if (c.doomed && on < LOST_S - 12) return 'none';
  delete c.runAt;
  // From the nearest one that has a clear way there: something in front of the first is no reason not to.
  const sorted = [...live].sort((a, b) => Math.hypot(a.x - car.pos.x, a.z - car.pos.z) - Math.hypot(b.x - car.pos.x, b.z - car.pos.z)); // prettier-ignore
  if (!sorted.some((f) => runLine(world, f, besideEngine(car, f), 'engine', c.doomed))) return 'none';
  // (Every try takes a number: the line that did start is the last one.)
  c.run = world.fireLines!.at(-1)!.id;
  delete c.savedAt;
  c.nextYell = world.t + 0.2;
  if (!c.beaten && !c.doomed && world.rng.next() < 0.4) c.runAt = world.t + world.rng.range(20, 26);
  return 'on';
}
/** The spot by the side of the engine nearest a fire. */
function besideEngine(car: Vehicle, f: Fire): Vec3 {
  const l = towards(car.pos, f);
  const s = Math.sin(l - car.yaw);
  const k = Math.cos(l - car.yaw);
  const { x, z } = ENGINE_HALF;
  const out = Math.min(x / Math.max(0.01, Math.abs(s)), z / Math.max(0.01, Math.abs(k))) + 0.35;
  return ahead(car.pos, l, out);
}

/** It has beaten them. Their own engine is alight, and that is that. */
function lose(world: World, c: FireCrew, car: Vehicle): void {
  c.lost = world.t;
  const lit = lightFire(world, { x: car.pos.x, y: 2.1, z: car.pos.z, size: 0.9, cause: 'car' });
  if (lit) {
    lit.on = ENGINE;
    lit.called = true;
  }
  for (const m of c.men) m.path = [];
  yell(world, c, CAPTAIN, 'lost');
  c.nextYell = world.t + 0.5;
}

/** Something near the fire to take an axe to: a parked car, a bin, a sign. Not the thing on fire. */
function toChop(world: World, at: Vec3, from: Vec3): Vec3 | null {
  let best: { p: Vec3; d: number } | null = null;
  for (const b of solids(world)) {
    if (
      !b.tag ||
      !/^(car|trashcan|bin|prop|streetprop|pump|furniture:\w+)$/.test(b.tag) ||
      b.center.y - b.half.y > 0.5
    )
      continue;
    const d = Math.hypot(b.center.x - at.x, b.center.z - at.z);
    if (d < 3 || d > 11 || (best && d >= best.d)) continue;
    const l = Math.hypot(at.x - b.center.x, at.z - b.center.z);
    const ux = (at.x - b.center.x) / l;
    const uz = (at.z - b.center.z) / l;
    const out =
      Math.min(b.half.x / Math.max(0.01, Math.abs(ux)), b.half.z / Math.max(0.01, Math.abs(uz))) + 0.6;
    const p = { x: b.center.x + ux * out, y: 0, z: b.center.z + uz * out };
    if (standable(world, p) && findPath(world.level, from, p)) best = { p, d };
  }
  return best?.p ?? null;
}

// ---------------------------------------------------------------- working

const doing = (world: World, m: FireMan, act: CrewAct): void => {
  if (m.act === act) return;
  // Off the roof with him: the body falls from up there.
  if (act === 'fallen' || act === 'tased' || act === 'down') delete m.up;
  m.act = act;
  m.since = world.t;
};
const face = (m: FireMan, yaw: number, rate = 9): void => {
  m.yaw = wrapAngle(m.yaw + wrapAngle(yaw - m.yaw) * (1 - Math.exp(-rate * DT)));
};
const far = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * One step of a run by somebody with weight: he gets up to speed, leans into the corners instead of turning on
 * the spot, and slows for the last bit. Against a wall or a car he goes the plain way, straight at the corner.
 */
function stride(world: World, m: FireMan, speed: number): { yaw: number; arrived: boolean } {
  const next = m.path[0]!;
  const to = towards(m.pos, next);
  const fresh = !m.run || world.t - m.run.t > 0.1;
  const r = (m.run ??= { v: 0, dir: to, t: 0 });
  if (fresh) Object.assign(r, { v: 1, dir: to });
  r.t = world.t;
  const d = far(m.pos, next);
  const off = wrapAngle(to - r.dir);
  r.dir = wrapAngle(r.dir + Math.max(-TURN * DT, Math.min(TURN * DT, off)));
  const left = wrapAngle(to - r.dir);
  // Slower in a tight corner, and for the last step of the way.
  const want = Math.min(
    speed * Math.max(0.3, Math.cos(Math.min(1.4, Math.abs(left)))),
    m.path.length === 1 ? 1.3 + d * 4.5 : speed,
  );
  r.v += Math.max(-PICK_UP * 1.6 * DT, Math.min(PICK_UP * DT, want - r.v));
  // Round the corner a little early, where the way on is open.
  if (m.path.length > 1 && d < 0.55 && walkable(world.level, m.pos, m.path[1]!)) m.path.shift();
  if (Math.abs(left) > 0.05 && d > 0.5) {
    const ahead_ = ahead(m.pos, r.dir, r.v * DT);
    if (standable(world, ahead_) && walkable(world.level, m.pos, ahead_)) {
      walkStep(world, m.pos, [ahead_], r.v + 0.01, RADIUS, true);
      return { yaw: r.dir, arrived: false };
    }
    r.dir = to;
  }
  return walkStep(world, m.pos, m.path, r.v, RADIUS, true);
}

function go(world: World, m: FireMan, act: CrewAct, speed = RUN): boolean {
  if (!m.path.length) return true;
  // Shoved, punched or clipped by a car: finding their feet first.
  if (reeling(world, `fire:${world.fireCrew!.men.indexOf(m)}`)) return false;
  doing(world, m, act);
  // They do not knock. That is what the axe is for.
  burstDoors(world, m.pos);
  const was = { ...m.pos };
  // A corner on their way that is in the paint of a car: next to it is near enough.
  // One further on that he can skip, he skips: he used to shake on the spot at the corner of the engine, trying
  // to get to a point in the middle of it (Eric, Dec 26: "more smooth").
  const inPaint = (p: Vec3) => world.cars.some((c) => clearance(c, p) < RADIUS);
  while (m.path.length > 1 && inPaint(m.path[0]!)) m.path.shift();
  if (far(m.pos, m.path[0]!) < 0.9 && inPaint(m.path[0]!)) m.path.shift();
  if (!m.path.length) return true;
  const { yaw, arrived } = stride(world, m, speed);
  roundCars(world, was, m.pos, m.path[0], speed);
  collideCars(world, m.pos, RADIUS);
  const [dx, dz] = [m.pos.x - was.x, m.pos.z - was.z];
  face(m, Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : yaw);
  return arrived;
}

function work(world: World, c: FireCrew, car: Vehicle | undefined): void {
  const f = fireOf(world, c);
  const on = world.t - c.since;
  if (c.phase === 'work') {
    if (on > GIVE_UP_S)
      for (const x of blaze(world, c)) {
        if (x.piece) world.pieces = { ...world.pieces, [x.piece]: { set: 'out', t: world.t } };
        putOut(world, x);
      }
    // Out already when they got here: that is no reason not to hose it.
    const live = blaze(world, c);
    if (!c.doomed && on > BEATEN_S) c.beaten = true;
    const run = running(world, c, live, car, on);
    if (c.doomed && live.length && car && (run === 'there' || (on > LOST_S && run === 'none'))) {
      lose(world, c, car);
      setPhase(world, c, 'pack');
    } else if (live.length) {
      if (live.length > (c.alight ?? 0) && c.nextYell > world.t) c.nextYell = world.t;
      // The one they were on is out, or it is simply time.
      const next = f && !burning(f) ? (c.swapped ?? 0) + 7 : (c.swapAt ?? 0);
      // Not while they have the truck to save.
      if (!f?.piece && world.t >= next && on > 5 && run === 'none') {
        swap(world, c);
        c.swapAt = world.t + world.rng.range(...SWAP_S);
      }
    } else if (!f || (!burning(f) && on > (f.outAt! < c.since ? 6 : 0))) {
      setPhase(world, c, 'soak');
      // Nothing left to run from: what was on its way somewhere goes out, or it would light that behind their backs.
      for (const l of world.fireLines ?? []) l.end ??= 'cut';
      c.nextYell = world.t + 0.4;
    }
    // One of the buckets came off the wrong shelf. It goes on as soon as they are winning.
    if (f && burning(f) && !f.flared && !f.piece && c.oops === undefined && on > 9 && f.heat < 0.65)
      c.oops = world.t;
  } else if (c.phase === 'soak' && on > SOAK_S && !world.officers.some((o) => o.hose)) {
    setPhase(world, c, 'pack');
    world.events.push({ t: world.t, type: 'fireCrew', phase: 'off' });
    for (const m of c.men) m.path = [];
  }
  c.men.forEach((m, i) => {
    if (m.gone && m.outAt > 0 && world.t >= m.outAt) {
      m.gone = false;
      m.outAt = 0;
      doing(world, m, 'run');
      if (m.spot) m.path = route(world, m.pos, m.spot);
    }
    if (m.gone || m.act === 'down') return;
    if (flat(m)) {
      const was = m.clear;
      const ok = standable(world, m.pos) && !(was && walled(world, was, m.pos, 0.9));
      if (ok) m.clear = { x: m.pos.x, z: m.pos.z };
      if (world.t - m.since <= flatFor(m)) return;
      if (!ok && was) Object.assign(m.pos, was);
      return doing(world, m, 'getUp');
    }
    delete m.clear;
    if (m.act === 'getUp' && world.t - m.since < GET_UP_S) return;
    if (c.phase === 'pack') climbDown(world, c, car, m, i);
    delete m.up;
    if (c.phase === 'pack') pack(world, c, car, m, i);
    else if (lent(world, c, m, i)) return;
    else if (otherWay(world, c, car, m, i)) return;
    else role(world, c, f, m, i);
  });
  roomForAll(world, c);
  const at = c.phase === 'work' || c.phase === 'soak';
  if (c.fight === 'blanket' && at) {
    // Four of them will do.
    const s = world.fireWays?.sheet;
    const held = BLANKET_MEN.filter(
      (i, n) => up(c.men[i]!) && (!s || far(c.men[i]!.pos, cornerOf(s, n)) < 1.5),
    );
    const fine = updateSheet(world, c.base, blaze(world, c), held.length >= 4, (from) => {
      for (const p of onFoot(world))
        if (far(p.pos, from) < 3.1) {
          const l = far(p.pos, from) || 1;
          bowlOver(world, p, { x: (p.pos.x - from.x) / l, z: (p.pos.z - from.z) / l }, 5, 'blanket');
        }
    });
    if (!fine) toHoses(world, c, car);
  } else if (c.fight === 'cannon' && at) cannon(world, c, car);
  else water(world, c, f);
  if (!at) delete world.fireWays?.sheet;
  // (Counted afresh: `on` is from before this very tick may have started the packing up.)
  const packing = world.t - c.since;
  if (c.phase === 'pack' && (!c.lost || packing > 2)) {
    const waiting = c.men.some((m, i) => i !== PANICKER && !m.gone && m.act !== 'down');
    if (!waiting || packing > PACK_S) {
      setPhase(world, c, 'leaving');
      // Everybody in. Nearly everybody.
      c.men.forEach((m, i) => {
        if (i !== PANICKER && m.act !== 'down') m.gone = true;
        m.path = [];
      });
      c.nextYell = world.t + 0.5;
    }
  }
}

/** Along somebody flat on his back: his middle, his chest, his head and his legs (m, the way he faces). */
const LAID = [0, -0.45, -0.95, 0.5];
/** How fast one of them is moved out of something he is in (m/s). */
const OUT_V = 2.5;
/**
 * Twelve men round one fire, and none of them inside another, or with his head in the side of the engine
 * (Eric, Dec 24): on their feet they make room, and one who goes over next to a truck or a wall slides clear.
 */
function roomForAll(world: World, c: FireCrew): void {
  const here = c.men.filter((m) => !m.gone && !m.up && m.ride === undefined && m.act !== 'down');
  here.forEach((a, n) => {
    for (const b of here.slice(n + 1))
      if (Math.abs(a.pos.x - b.pos.x) < SHOULDERS && Math.abs(a.pos.z - b.pos.z) < SHOULDERS)
        makeRoom(world, a.pos, b.pos, SHOULDERS);
  });
  const others = onFoot(world).flatMap((p) => (p.kind === 'fire' ? [] : [p.pos]));
  // Nor on top of somebody lying there.
  for (const d of [world.driver, ...world.extras])
    if (d.state === 'prone' || d.state === 'cuffed' || d.state === 'down') others.push(d.pos);
  for (const m of here) {
    if (up(m)) for (const p of others) stepRound(world, m.pos, p, SHOULDERS);
    if (!flat(m) && m.act !== 'getUp') continue;
    const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
    let [x, z] = [0, 0];
    for (const off of LAID) {
      const p = { x: m.pos.x + s * off + x, y: 0, z: m.pos.z + k * off + z };
      const to = { ...p };
      settle(world, to);
      x += to.x - p.x;
      z += to.z - p.z;
    }
    const d = Math.hypot(x, z);
    if (d < 0.005) continue;
    const by = Math.min(1, (OUT_V * DT) / d);
    shove(world, m, x * by, z * by);
  }
}
const SHOULDERS = 0.5;

function pack(world: World, c: FireCrew, car: Vehicle | undefined, m: FireMan, i: number): void {
  if (i === PANICKER) {
    circle(world, c, m, 4.6);
    return;
  }
  // They stand and look at it for a moment.
  if (c.lost && car && world.t - c.lost < 1.4 + i * 0.15) {
    face(m, towards(m.pos, car.pos), 14);
    return doing(world, m, 'stand');
  }
  const to = door(world, c, car ?? null, i);
  if (!m.path.length) {
    if (far(m.pos, to) < 1) {
      m.gone = true;
      return;
    }
    m.path = route(world, m.pos, to);
  }
  go(world, m, c.lost ? 'panic' : 'run', c.lost ? 5 : RUN);
  if (far(m.pos, to) < 0.9) m.gone = true;
}

/** Round and round the fire with their arms up. */
function circle(world: World, c: FireCrew, m: FireMan, r: number): void {
  if (!m.path.length) {
    const a = towards(c.at, m.pos);
    for (const step of [0.9, 1.5, 2.2, -0.9]) {
      const p = ahead(c.at, a + step, r + world.rng.range(-0.8, 0.8));
      if (!walkable(world.level, m.pos, p) || world.cars.some((v) => crosses(v, m.pos, p))) continue;
      m.path = [p];
      break;
    }
    // Hemmed in, by their own truck as often as not: out the long way, not up and down on the spot.
    if (!m.path.length && Math.floor(world.t / DT) % 20 === 0) {
      const p = ahead(c.at, a + (Math.floor(world.t) % 2 ? 1.9 : -1.9), r);
      if (standable(world, p)) m.path = route(world, m.pos, p);
    }
  }
  if (go(world, m, 'panic', 4.8)) return;
  // Up against something: turn round and try the other way.
  if (world.t - m.since > 2.5 && world.rng.next() < 0.01) m.path = [];
}

/** Something only this way of fighting it has him do. False when he has his usual job. */
function otherWay(world: World, c: FireCrew, car: Vehicle | undefined, m: FireMan, i: number): boolean {
  if (world.fireWays?.hats.some((h) => h.id === `fire:${i}`)) {
    circle(world, c, m, 5.4);
    return true;
  }
  if (c.fight === 'cannon' && car) {
    if (i === CAPTAIN) {
      const p = carPoint(car, { x: 0, z: -0.6 });
      m.path = [];
      m.pos.x = p.x;
      m.pos.z = p.z;
      m.up = ROOF;
      m.yaw = c.gun ? towards(p, { x: c.gun.x, y: 0, z: c.gun.z }) : towards(p, c.at);
      doing(world, m, 'hose');
      return true;
    }
    // Nothing for the rest of the hose crew to do but tell him where to point it.
    if (i === HOSE_A || i === HOSE_B || i === BACK_A || i === BACK_B || i === LOOSE) {
      if (go(world, m, 'run')) {
        face(m, towards(m.pos, c.at));
        doing(world, m, i === LOOSE ? 'panic' : 'wave');
      }
      return true;
    }
  }
  if (c.fight !== 'blanket') return false;
  if (i === LOOSE) {
    circle(world, c, m, 6);
    return true;
  }
  const n = BLANKET_MEN.indexOf(i);
  const s = world.fireWays?.sheet;
  if (n < 0) return false;
  if (!s) return true;
  const stomping = s.phase === 'stomp';
  const to = cornerOf(s, n, stomping ? 0.5 : 0.98);
  const d = far(m.pos, to);
  // Left behind (somebody bowled him over): he runs after it.
  if (d > 3) {
    if (!m.path.length) m.path = route(world, m.pos, to);
    go(world, m, 'run', 5);
    return true;
  }
  m.path = [];
  const step = Math.min(d, 5.6 * DT);
  if (d > 0.02) shove(world, m, ((to.x - m.pos.x) / d) * step, ((to.z - m.pos.z) / d) * step);
  if (stomping) {
    face(m, towards(m.pos, { x: s.x, y: 0, z: s.z }));
    if (d < 0.4) m.up = 0.12 + Math.abs(Math.sin(world.t * 6.5 + n * 1.3)) * 0.5;
    doing(world, m, 'panic');
  } else {
    face(m, s.phase === 'go' ? s.yaw : towards(m.pos, { x: s.x, y: 0, z: s.z }), 12);
    doing(world, m, d > 1.5 ? 'run' : s.y > 1.3 ? 'panic' : 'bucketRun');
  }
  return true;
}

/** How high the roof of the engine is, for the man on it. */
const ROOF = 2.35;
/** Where the gun on the roof is. */
const gunAt = (car: Vehicle): Vec3 => ({ ...carPoint(car, { x: 0, z: 0.1 }), y: ROOF + 1 });
/** Nothing between it and a fire: buildings are taller than the engine. */
const inShot = (world: World, car: Vehicle, f: { x: number; z: number }): boolean =>
  !walled(world, gunAt(car), f, 1.7) && far(gunAt(car), { x: f.x, y: 0, z: f.z }) < 19;

/**
 * The way they go about this one: foam on petrol and indoors, the roof gun where it has a clear shot, the
 * blanket over something small out in the open, and now and then just the hoses, like always.
 */
function pickFight(world: World, c: FireCrew, car: Vehicle | null): Fight {
  const f = fireOf(world, c);
  if (!f || c.doomed) return 'hoses';
  const ways: [Fight, number][] = [['hoses', 1]];
  if (f.cause === 'pump' || f.cause === 'stove' || f.cause === 'soft') ways.push(['foam', 3]);
  else {
    if (car && inShot(world, car, f)) ways.push(['cannon', 2]);
    if (sheetWay(world, c.base, f)) ways.push(['blanket', 2.5]);
  }
  let roll = dice(world, (rng) => rng.next()) * ways.reduce((n, [, k]) => n + k, 0);
  return ways.find(([, k]) => (roll -= k) < 0)?.[0] ?? 'hoses';
}

/** That is not going to work here. Back to the hoses. */
function toHoses(world: World, c: FireCrew, car: Vehicle | undefined): void {
  c.fight = 'hoses';
  delete world.fireWays?.sheet;
  c.men.forEach((m, i) => {
    climbDown(world, c, car, m, i);
    if (!m.gone && !flat(m) && m.act !== 'down' && m.spot) m.path = route(world, m.pos, m.spot);
  });
}

/** Off the roof, by the door. */
function climbDown(world: World, c: FireCrew, car: Vehicle | undefined, m: FireMan, i: number): void {
  if ((m.up ?? 0) > 1.5) Object.assign(m.pos, door(world, c, car ?? null, i), { y: 0 });
  delete m.up;
}

/** One great gun on the roof of the engine. Whoever is in the way goes with it. */
function cannon(world: World, c: FireCrew, car: Vehicle | undefined): void {
  if (!car || world.t - c.since < (c.phase === 'work' ? 3 : 0)) return;
  const captain = c.men[CAPTAIN]!;
  if (captain.gone || flat(captain) || captain.act === 'down') return;
  const all = blaze(world, c);
  const live = all.filter((x) => inShot(world, car, x));
  // What is left of it is round a corner.
  if (all.length && !live.length) return toHoses(world, c, car);
  const from = gunAt(car);
  const t = world.t;
  const line = atEngine(world);
  const on = line ? headOf(line) : (nearest(live, from) ?? c.at);
  const k = 1 - Math.exp(-(line ? 3 : 1.6) * DT);
  const a = (c.gun ??= { x: c.at.x, z: c.at.z });
  // It kicks. He gets his eye in, slowly.
  const wild = (line ? 0.35 : 1) * (0.45 + Math.exp(-(t - c.since) / 14));
  a.x += (on.x + Math.sin(t * 0.9) * 3.9 * wild - a.x) * k;
  a.z += (on.z + Math.cos(t * 0.7) * 3.3 * wild - a.z) * k;
  const main = aimJet(from, { x: a.x, y: 0, z: a.z }, GUN_SPEED);
  const yaw = Math.atan2(main.vx, main.vz);
  const dir = { x: Math.sin(yaw), z: Math.cos(yaw) };
  const people = onFoot(world);
  const w = waysOf(world);
  for (let n = 0; n < 3; n++) {
    const j = { ...main, vx: main.vx + (n - 1) * 0.35 * dir.z, vz: main.vz - (n - 1) * 0.35 * dir.x };
    let { end, hit } = untilWall(world, c, j);
    for (const p of people) {
      if (p.id === `fire:${CAPTAIN}` || (w.spare[p.id] ?? 0) > t) continue;
      const near = jetNear(j, p.pos, TALL, end);
      if (near.d > 0.7) continue;
      end = near.t;
      hit = true;
      w.spare[p.id] = t + 12;
      const l = { t, type: 'soaked' as const, at: { ...p.pos }, dir: { ...dir, y: 0 } };
      if (p.kind === 'officer') world.events.push({ ...l, ...(p.i ? { oi: p.i } : {}) });
      else if (p.kind === 'fire') world.events.push({ ...l, man: p.i });
      bowlOver(world, p, dir, 7, 'cannon');
    }
    const p = jetAt(j, end);
    douse(world, p.x, p.z, HOSE_COOL * DT * punch(world, c) * 0.5);
    c.jets.push({ ...j, man: GUN + n, t: end, ...(hit ? { hit } : {}) });
  }
  if (c.said.includes(-1)) return;
  c.said.push(-1);
  world.events.push({ t, type: 'fireCrew', phase: 'water' });
}

/** An officer has his hose, or nobody does: he goes after it instead of doing his job. */
function lent(world: World, c: FireCrew, m: FireMan, i: number): boolean {
  const l = lentTo(world, c, i);
  if (!l) return false;
  const d = far(m.pos, l.to);
  if (d > 3 || (m.path.length && d > 1.2)) {
    const end = m.path.at(-1);
    if (!end || far(end, l.to) > 1.5) m.path = route(world, m.pos, l.to);
    go(world, m, 'run');
    return true;
  }
  m.path = [];
  const step = Math.min(Math.max(0, d - l.near), 3.4 * DT);
  if (step > 0) shove(world, m, ((l.to.x - m.pos.x) / d) * step, ((l.to.z - m.pos.z) / d) * step);
  face(m, l.face, 12);
  doing(world, m, step >= 3.3 * DT ? 'run' : l.act);
  return true;
}

function role(world: World, c: FireCrew, f: Fire | undefined, m: FireMan, i: number): void {
  switch (i) {
    case PANICKER:
      return circle(world, c, m, 4.6);
    case BUCKET_A:
    case BUCKET_B:
      return bucket(world, c, f, m, i);
  }
  if (!m.spot) return;
  const line = atEngine(world);
  if (i === CAN && line) {
    // He gets himself in front of it, and lets it have the lot.
    const post = bitAt(line, Math.floor(bits(line) * 0.72));
    if (!m.path.length && far(m.pos, post) > 1.6) m.path = route(world, m.pos, post);
    if (!go(world, m, 'run', 4.6)) return;
    const head = headOf(line);
    face(m, towards(m.pos, head), 14);
    doing(world, m, 'extinguish');
    if (far(m.pos, head) < 2.4) douse(world, head.x, head.z, CAN_COOL * DT * 3);
    return;
  }
  // The one behind the nozzle goes wherever it swings him.
  const nozzle = i === BACK_A ? HOSE_A : i === BACK_B ? HOSE_B : null;
  const cop = nozzle === null ? undefined : holderOf(world, nozzle);
  // (Behind the officer who has it now: he faces the other way round from everybody else.)
  const front =
    cop !== undefined
      ? { pos: cop.pos, yaw: cop.yaw + Math.PI, gone: false, act: 'hose' as const, path: [] }
      : nozzle === null
        ? null
        : c.men[nozzle]!;
  if (front && !m.path.length && !front.gone && (front.act === 'hose' || front.path.length)) {
    // A wall right behind him: to one side of him then, not in the same boots.
    const to =
      [0, 0.7, -0.7, 1.4, -1.4]
        .map((r) => ahead(front.pos, front.yaw + Math.PI + r, r ? 0.75 : 0.95))
        .find((p) => walkable(world.level, front.pos, p)) ?? m.pos;
    const d = far(m.pos, to);
    const step = Math.min(d, Math.min(5.4, d * 7) * DT);
    if (d > 0.01) {
      shove(world, m, ((to.x - m.pos.x) / d) * step, ((to.z - m.pos.z) / d) * step);
    }
    face(m, towards(m.pos, front.pos), 14);
    return doing(world, m, d > 1.3 ? 'run' : 'hoseBack');
  }
  if (!go(world, m, 'run')) return;
  if (far(m.pos, m.spot) > 1.2 && m.act === 'getUp') {
    m.path = route(world, m.pos, m.spot);
    if (m.path.length) return;
  }
  if (!m.spin) face(m, towards(m.pos, c.at));
  switch (i) {
    case CAPTAIN:
      return doing(world, m, c.phase === 'soak' ? 'wave' : 'megaphone');
    case HOSE_A:
    case HOSE_B:
      return doing(world, m, 'hose');
    case BACK_A:
    case BACK_B:
      return doing(world, m, 'hoseBack');
    case LOOSE: {
      doing(world, m, 'whip');
      // The hose goes where it wants, and he goes with it.
      const t = world.t - m.since;
      const p = {
        x: m.spot.x + Math.sin(t * 2.1) * 1.3 + Math.sin(t * 5.3) * 0.35,
        y: 0,
        z: m.spot.z + Math.cos(t * 1.7) * 1.1 - 1.1 + Math.sin(t * 4.1) * 0.35,
      };
      const k = Math.min(1 - Math.exp(-6 * DT), 0.25 / Math.max(0.01, far(m.pos, p)));
      shove(world, m, (p.x - m.pos.x) * k, (p.z - m.pos.z) * k);
      m.yaw = wrapAngle(m.yaw + (Math.sin(t * 1.3) * 3.4 + Math.sin(t * 3.7) * 3) * DT);
      return;
    }
    case CAN:
      doing(world, m, 'extinguish');
      douse(world, c.at.x, c.at.z, CAN_COOL * DT * punch(world, c));
      return;
    case AXE:
      face(m, towards(c.at, m.pos), 14);
      return doing(world, m, 'chop');
    case LATE:
      return doing(world, m, world.t - m.since > 3 || m.act === 'wave' ? 'wave' : 'run');
  }
}

/** Keeps somebody who has been pushed out of the walls and the cars. */
/** Shoves him along by hand, but never through a wall. */
function shove(world: World, m: FireMan, x: number, z: number): void {
  const to = { x: m.pos.x + x, y: 0, z: m.pos.z + z };
  if (!walkable(world.level, m.pos, to) && walled(world, m.pos, to, 0.9)) return;
  const was = { ...m.pos };
  m.pos.x = to.x;
  m.pos.z = to.z;
  settle(world, m.pos);
  if (far(was, m.pos) < 0.6 && !walled(world, was, m.pos, 0.9)) return;
  m.pos.x = was.x;
  m.pos.z = was.z;
}
export function settle(world: World, p: Vec3): void {
  collide(p, RADIUS, geometryNow(world).solids, world.level.bounds);
  collideCars(world, p, RADIUS);
}

/** Runs to the fire, throws it, runs back for another. */
function bucket(world: World, c: FireCrew, main: Fire | undefined, m: FireMan, i: number): void {
  const f = main?.piece ? main : (nearest(blaze(world, c), m.pos) ?? main);
  const goal = f ? { x: f.x, y: f.y, z: f.z } : c.at;
  if (m.act === 'throw') {
    const t = world.t - m.since;
    face(m, towards(m.pos, goal), 14);
    if (m.full && t >= THROW_AT) {
      delete m.full;
      const from = { x: m.pos.x, y: 1, z: m.pos.z };
      const wrong = i === BUCKET_A && c.oops !== undefined && f && burning(f) && !f.flared;
      if (wrong) {
        flareUp(world, f);
        c.nextYell = world.t + 0.25;
        // Everyone near enough goes over backwards.
        for (const o of c.men) if (!o.gone && far(o.pos, goal) < f.size + 2.4) knock(world, c, o, goal);
      } else {
        douse(world, goal.x, goal.z, BUCKET_COOL * punch(world, c));
        const j = aimJet(from, { ...goal, y: 0.3 }, 6.5);
        c.jets.push({ ...j, man: i, t: jetTime(j) });
      }
    }
    if (t < THROW_S) return;
    m.path = route(world, m.pos, c.base);
  }
  if (!m.path.length) {
    if (far(m.pos, c.base) < 1.6) m.full = true;
    const at = ahead(goal, towards(goal, m.pos) + (i === BUCKET_A ? 0.2 : -0.2), (f?.size ?? 1) + 1.5);
    if (m.full && far(m.pos, goal) < (f?.size ?? 1) + 2.2) return doing(world, m, 'throw');
    m.path = route(world, m.pos, m.full ? at : c.base);
  }
  // Can't get there: throws it from where they are.
  if (world.t - m.since > 9) {
    m.path = [];
    m.full = true;
    return doing(world, m, 'throw');
  }
  go(world, m, 'bucketRun', 3.9);
}

// ---------------------------------------------------------------- water

/** The solids round each fire, once: a jet stops at a wall. Worked out from the level, so no need to send it. */
const NEAR = new WeakMap<FireCrew, World['level']['colliders']>();
function walls(world: World, c: FireCrew): World['level']['colliders'] {
  let w = NEAR.get(c);
  if (!w) {
    w = solids(world).filter(
      (b) =>
        Math.abs(b.center.x - c.at.x) < 24 + b.half.x &&
        Math.abs(b.center.z - c.at.z) < 24 + b.half.z &&
        b.half.y > 0.1 &&
        b.center.y + b.half.y > 0.2,
    );
    NEAR.set(c, w);
  }
  return w;
}

/** How long a jet flies before a wall or the ground stops it. */
export function untilWall(world: World, c: FireCrew, jet: Jet): { end: number; hit?: true } {
  const end = jetTime(jet);
  const solids = walls(world, c);
  const steps = Math.ceil(end / 0.06);
  for (let k = 1; k < steps; k++) {
    const p = jetAt(jet, (k * end) / steps);
    if (solids.some((b) => pointInBox(p, b, 0))) return { end: (k * end) / steps, hit: true };
  }
  return { end };
}

/** What a drop of their water is worth: the longer they are at it the more, unless this one has their number. */
function punch(world: World, c: FireCrew): number {
  if (c.doomed) return 0.5;
  const over = world.t - c.since - BEATEN_S;
  return over < 0 ? 2.4 : Math.min(9, 3 + over * 0.25);
}

/** Where this hose is pointed: a fire of its own for a few seconds, then another, the water dragged across between. */
function target(world: World, c: FireCrew, m: FireMan, i: number, f: Fire | undefined): Vec3 {
  const all = blaze(world, c);
  const seen = all.filter((x) => !walled(world, m.pos, x, 0.9));
  const live = seen.length ? seen : all;
  const a = (m.aim ??= { fire: -1, until: 0, ...c.at });
  let on = live.find((x) => x.id === a.fire);
  if (live.length && (!on || world.t > a.until)) {
    // Each takes the nearest, unless the other hose has it and there is one going spare.
    const other = c.men[i === HOSE_A ? HOSE_B : HOSE_A]!.aim?.fire;
    const spare = live.filter((x) => x.id !== other && (x.id !== a.fire || live.length < 3));
    const next = nearest(spare.length ? spare : live, m.pos)!;
    if (a.fire !== -1 && next.id !== a.fire && world.rng.next() < 0.45)
      m.spin = { from: world.t, yaw: m.yaw, dir: world.rng.next() < 0.5 ? 1 : -1 };
    a.fire = next.id;
    a.until = world.t + world.rng.range(5, 8);
    on = next;
  }
  // One of them drops everything for a line on its way to the truck, and once it is halfway they both do.
  const line = atEngine(world);
  const chase = line && (i === HOSE_A || line.lit.length > bits(line) * 0.5);
  // The other one keeps the ground round it from getting away.
  const edge = i === HOSE_B ? edgeOf(world, m.pos) : undefined;
  const to = chase ? headOf(line) : (edge ?? on ?? f ?? c.at);
  const k = 1 - Math.exp(-(chase ? 4 : 2.6) * DT);
  a.x += (to.x - a.x) * k;
  a.y += (to.y - a.y) * k;
  a.z += (to.z - a.z) * k;
  return a;
}

/** The nozzle has got away from him and he is going round with it. */
function whirl(world: World, m: FireMan): boolean {
  const s = m.spin;
  if (!s) return false;
  const k = (world.t - s.from) / SPIN_S;
  if (k >= 1 || m.act !== 'hose') {
    delete m.spin;
    return false;
  }
  m.yaw = wrapAngle(s.yaw + s.dir * Math.PI * 2 * k * k * (3 - 2 * k));
  return true;
}

/** Knocked over by the water, or tased: on the ground, and how long they stay there. */
export const up = (m: FireMan): boolean => !m.gone && !flat(m) && m.act !== 'down' && m.act !== 'getUp';
const flat = (m: FireMan): boolean => m.act === 'fallen' || m.act === 'tased';
const flatFor = (m: FireMan): number => (m.act === 'tased' ? TASED.cycle + 0.5 : (m.lieFor ?? 1.9));

function water(world: World, c: FireCrew, f: Fire | undefined): void {
  if (c.phase !== 'work' && c.phase !== 'soak') return;
  let started = false;
  for (const i of STREAMS) {
    const m = c.men[i]!;
    if (offHand(world, c, i)) continue;
    const low = flat(m) || m.act === 'getUp';
    // Running round to the other side with it still on.
    const dragging = m.act === 'run' && c.swapped !== undefined && m.path.length > 0;
    if (
      m.gone ||
      !(m.act === 'hose' || m.act === 'whip' || dragging || (low && m.spot && far(m.pos, m.spot) < 3))
    )
      continue;
    if (!low && !dragging && world.t - m.since < (c.swapped ? 0.15 : 0.6)) continue;
    started = true;
    const t = world.t + i * 7 + (world.seed % 97) + c.fire * 31;
    let jet: Jet;
    const spin = whirl(world, m);
    if (dragging || (m.act === 'hose' && spin)) {
      jet = jetFrom(
        { ...ahead(m.pos, m.yaw, 0.55), y: NOZZLE_Y },
        m.yaw + (spin ? 0 : Math.sin(t * 4.3) * 0.9),
        // Up in the air on the run: it rains on all of them, and mows nobody down.
        0.75 + Math.sin(t * 3.1) * 0.2,
        HOSE_SPEED * 0.8,
      );
    } else if (m.act === 'hose') {
      const on = target(world, c, m, i, f);
      // All over the place at first. They get their eye in, and lose it again.
      const wild =
        atEngine(world) && i === HOSE_A
          ? 0.8
          : 0.4 + 1.8 * Math.exp(-(world.t - c.since) / 6) + Math.max(0, Math.sin(t * 0.45)) * 0.8;
      const nose = { ...ahead(m.pos, m.yaw, 0.55), y: NOZZLE_Y };
      jet = aimJet(
        nose,
        {
          x: on.x + (Math.sin(t * 1.9) + Math.sin(t * 3.1)) * 0.5 * wild,
          y: Math.max(0, on.y),
          z: on.z + (Math.cos(t * 1.6) + Math.sin(t * 2.7)) * 0.5 * wild,
        },
        HOSE_SPEED,
      );
      face(m, Math.atan2(jet.vx, jet.vz), 20);
    } else {
      const up = low ? 1.15 + Math.sin(t * 3) * 0.25 : 0.55 + Math.sin(t * 2.3) * 0.5;
      jet = jetFrom(
        { ...ahead(m.pos, m.yaw, 0.4), y: low ? 0.4 : 1.2 },
        m.yaw + Math.sin(t * 5) * 0.3,
        up,
        low ? 9 : 10,
      );
    }
    let { end, hit } = untilWall(world, c, jet);
    // Anyone in the way. The one behind the nozzle is the only one who is safe.
    c.men.forEach((o, n) => {
      if (n === i || (i !== LOOSE && n === i + 1) || o.gone || o.act === 'down' || flat(o)) return;
      const near = jetNear(jet, o.pos, TALL, end);
      if (near.d > HIT_R || near.t < 0.06) return;
      end = near.t;
      hit = true;
      if (world.t < o.dryUntil) return;
      if (world.t - (c.fellAt ?? -9) < FALL_GAP_S) return;
      c.fellAt = world.t;
      knock(world, c, o, m.pos);
    });
    world.officers.forEach((o, oi) => {
      if (o.away || o.seated) return;
      const near = jetNear(jet, o.pos, TALL + 0.1, end);
      if (near.d > HIT_R || near.t < 0.04) return;
      end = near.t;
      hit = true;
      const l = Math.hypot(jet.vx, jet.vz) || 1;
      const dir = { x: jet.vx / l, y: 0, z: jet.vz / l };
      // A shove, not a knock-down: he can walk out of it.
      if (o.alive && !o.down) {
        o.pos.x += dir.x * 1.5 * DT;
        o.pos.z += dir.z * 1.5 * DT;
        settle(world, o.pos);
      }
      if (world.t - (c.wet[oi] ?? -9) < 1.2) return;
      c.wet[oi] = world.t;
      world.events.push({ t: world.t, type: 'soaked', at: { ...o.pos }, dir, ...(oi ? { oi } : {}) });
    });
    const p = jetAt(jet, end);
    if (c.fight === 'foam' && i !== LOOSE) foamAt(world, p.x, p.z);
    // The longer they are at it the more of it there is.
    douse(world, p.x, p.z, HOSE_COOL * DT * punch(world, c));
    c.jets.push({ ...jet, man: i, t: end, ...(hit ? { hit } : {}) });
  }
  if (started && !c.said.includes(-1)) {
    c.said.push(-1);
    world.events.push({ t: world.t, type: 'fireCrew', phase: 'water' });
  }
}

function knock(world: World, c: FireCrew, m: FireMan, from: Vec3): void {
  if (m.act === 'down' || flat(m)) return;
  doing(world, m, 'fallen');
  delete m.lieFor;
  m.path = [];
  m.yaw = towards(m.pos, from);
  m.dryUntil = world.t + 7;
  const i = c.men.indexOf(m);
  const l = Math.hypot(m.pos.x - from.x, m.pos.z - from.z) || 1;
  shove(world, m, ((m.pos.x - from.x) / l) * 0.35, ((m.pos.z - from.z) / l) * 0.35);
  world.events.push({
    t: world.t,
    type: 'soaked',
    man: i,
    at: { ...m.pos },
    dir: { x: (m.pos.x - from.x) / l, y: 0, z: (m.pos.z - from.z) / l },
  });
  if (world.rng.next() < 0.4 || !yell(world, c, i, 'hit')) yell(world, c, i, null);
}

// ---------------------------------------------------------------- yelling

/** One of them yells. `null` is a scream with no words in it. */
export function yell(world: World, c: FireCrew, man: number, when: YellWhen | null): boolean {
  const m = c.men[man]!;
  const lines = FIRE_YELLS.map((l, n) => ({ ...l, n })).filter(
    (l) => l.when === when && l.man === man && !c.said.includes(l.n),
  );
  if (when && !lines.length) return false;
  const line = when ? world.rng.pick(lines) : null;
  if (line) c.said.push(line.n);
  world.events.push({
    t: world.t,
    type: 'yell',
    man,
    at: { x: m.pos.x, y: 1.3, z: m.pos.z },
    ...(line ? { words: line.text } : {}),
    dur: line ? estimateLineSeconds(line.text) : 0.9,
  });
  return true;
}

/** Number `man` yells something for the moment, if they still have something to say about it. */
export const yellFrom = (world: World, man: number, when: YellWhen): boolean =>
  !!world.fireCrew && yell(world, world.fireCrew, man, when);

function yelling(world: World, c: FireCrew): void {
  if (world.t < c.nextYell) return;
  const f = fireOf(world, c);
  const lately = f?.flared && burning(f) && f.heat > 1.05;
  const alight = blaze(world, c).length;
  const more = alight > (c.alight ?? 0) && c.phase === 'work';
  c.alight = alight;
  const line = atEngine(world);
  const when: YellWhen =
    c.phase === 'leaving'
      ? 'left'
      : c.phase === 'pack'
        ? c.lost
          ? 'lost'
          : 'pack'
        : c.phase === 'soak'
          ? 'out'
          : line
            ? 'truck'
            : world.t - (c.savedAt ?? -9) < 2.5
              ? 'saved'
              : lately
                ? 'flare'
                : more
                  ? 'spread'
                  : world.t - (c.swapped ?? -9) < 3
                    ? 'swap'
                    : world.t - c.since < 2.5
                      ? 'arrive'
                      : 'work';
  const fit = c.men.map((m, i) => ({ m, i })).filter(({ m }) => !m.gone && !flat(m) && m.act !== 'down');
  if (fit.length) {
    // Somebody who still has something to say about it, or else a scream (they never run out of those).
    const some =
      when === 'spread' || when === 'swap' || when === 'lost' || when === 'truck' || when === 'saved'
        ? fit.filter(({ i }) =>
            FIRE_YELLS.some((l, n) => l.man === i && l.when === when && !c.said.includes(n)),
          )
        : fit;
    const { i } = world.rng.pick(some.length ? some : fit);
    const captain = when === 'out' && world.rng.next() < 0.5 && !c.men[CAPTAIN]!.gone ? CAPTAIN : i;
    if (!yell(world, c, captain, when) && when !== 'arrive' && when !== 'pack' && when !== 'out')
      yell(world, c, i, null);
  }
  c.nextYell =
    world.t +
    (when === 'flare' || when === 'lost' || when === 'truck'
      ? world.rng.range(0.15, 0.4)
      : when === 'pack'
        ? 1.6
        : world.rng.range(0.45, 1.15));
}

// ---------------------------------------------------------------- leaving

function leave(world: World, c: FireCrew, car: Vehicle | undefined): void {
  if (c.lost) {
    if (!c.said.includes(-2) && world.t - c.since > 3) {
      c.said.push(-2);
      radio(world, FIRE_RADIO.lost);
    }
    // With nobody helping it burns itself out, one after another.
    const live = blaze(world, c);
    if (world.t - c.since > 7)
      live.slice(0, 2).forEach((x) => {
        x.heat -= DT * (0.45 + 0.05);
        if (x.heat <= 0.02) putOut(world, x);
      });
    if (live.length && blaze(world, c).length === 0) yell(world, c, PANICKER, 'alone');
  }
  const last = c.men[PANICKER]!;
  // He never noticed them go.
  const busy = !!c.lost && (blaze(world, c).length > 0 || world.t - c.since < 8);
  const out = c.lane ? c.lane.start : c.base;
  if (car && c.lane) {
    const back =
      (car.pos.x - c.lane.start.x) * Math.sin(car.yaw) + (car.pos.z - c.lane.start.z) * Math.cos(car.yaw);
    car.input = { throttle: car.speed > -6.5 ? -1 : 0, steer: 0 };
    // A body in the road behind it, or stuck: it goes when nobody would see the difference.
    if (back <= 1 || world.t - c.since > 30) {
      world.cars.splice(world.cars.indexOf(car), 1);
      world.events.push({ t: world.t, type: 'fireCrew', phase: 'left' });
    }
  }
  if (!last.gone && last.act !== 'down') {
    // The engine is pulling out and he is not on it.
    if (flat(last) || (last.act === 'getUp' && world.t - last.since < GET_UP_S)) {
      if (flat(last) && world.t - last.since > flatFor(last)) doing(world, last, 'getUp');
    } else if (busy) circle(world, c, last, 4.6);
    else {
      if (c.lost && last.path.length === 1) last.path = [];
      if (!last.path.length) last.path = route(world, last.pos, out);
      if (go(world, last, 'panic', 5) || far(last.pos, out) < 1.5) last.gone = true;
    }
  }
  const here = world.cars.some((x) => x.id === ENGINE);
  if (!here && !busy && (last.gone || last.act === 'down' || world.t - c.since > 40))
    setPhase(world, c, 'gone');
}

/** Friendly fire: `i` is shot. The rest carry on; there are eleven more. */
/** Knocked off his feet with nothing worse than a sore back: up again after `secs`. The body is the caller's. */
export function fellOver(world: World, i: number, secs: number): void {
  const c = world.fireCrew;
  const m = c?.men[i];
  if (!c || !m) return;
  m.path = [];
  m.dryUntil = world.t + secs + 4;
  doing(world, m, 'fallen');
  m.lieFor = secs;
  yell(world, c, i, null);
}

export function shootFireman(
  world: World,
  i: number,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon,
  blow?: Blow,
): void {
  const c = world.fireCrew;
  const m = c?.men[i];
  if (!c || !m || m.gone) return;
  // The helmet takes the rest: only a round or a fast car kills one.
  const dead = blow?.dead ?? (weapon === 'pistol' && dmg >= 60);
  if (m.act === 'down') return hitAgain(world, `fire:${i}`, zone, weapon, { blow, by, dead });
  world.events.push({ t: world.t, type: 'civilianHit', id: `fire:${i}`, zone, dead, by, weapon });
  m.path = [];
  if (weapon === 'car' && !dead) {
    m.dryUntil = world.t + 9;
    dropPerson(world, `fire:${i}`, 'fall', { blow });
    doing(world, m, 'fallen');
    m.lieFor = 3.2;
    yell(world, c, i, null);
    return;
  }
  if (weapon === 'taser') {
    // Back up when the cycle is over.
    if (flat(m)) return;
    dropPerson(world, `fire:${i}`, 'tase');
    return doing(world, m, 'tased');
  }
  if (weapon === 'pistol' && getsUp(world, `fire:${i}`, zone, weapon, dead, blow)) {
    dropPerson(world, `fire:${i}`, 'shot', { zone, blow });
    return fellOver(world, i, WINDED_S);
  }
  if (weapon !== 'pistol' && weapon !== 'car') {
    m.dryUntil = 0;
    dropPerson(world, `fire:${i}`, 'beanbag', { zone, blow });
    knock(world, c, m, ahead(m.pos, m.yaw, 1));
    return;
  }
  dropPerson(world, `fire:${i}`, weapon === 'car' ? 'fall' : 'shot', { zone, blow, dead });
  doing(world, m, 'down');
  const near = c.men.findIndex((x) => x !== m && !x.gone && x.act !== 'down');
  if (near >= 0) yell(world, c, near, null);
}

// ---------------------------------------------------------------- the picture

const cm = (v: number) => Math.round(v * 100) / 100;

export const fireFrame = (world: World): NonNullable<Frame['fires']> =>
  world.fires!.map((f) => ({
    x: f.x,
    y: f.y,
    z: f.z,
    size: f.size,
    heat: cm(f.heat),
    steam: cm(f.steam),
    age: cm(world.t - f.litAt),
    ...(f.outAt !== undefined ? { out: cm(world.t - f.outAt) } : {}),
    ...(f.piece ? { own: true as const } : {}),
  }));

export const crewFrame = (world: World, c: FireCrew, now = world.t): NonNullable<Frame['fireCrew']> => ({
  crew: CREW,
  ...hoseFrame(world, c),
  men: c.men.flatMap((m, i) =>
    m.gone
      ? []
      : [
          {
            i,
            x: cm(m.pos.x),
            z: cm(m.pos.z),
            yaw: cm(m.yaw),
            act: m.act,
            for: cm(now - m.since),
            ...(m.up ? { y: cm(m.up) } : {}),
            ...(m.ride !== undefined ? { ride: cm(m.ride) } : {}),
            ...bodyFrame(world, `fire:${i}`),
          },
        ],
  ),
  jets: c.jets.map((j) => ({
    ...j,
    x: cm(j.x),
    y: cm(j.y),
    z: cm(j.z),
    vx: cm(j.vx),
    vy: cm(j.vy),
    vz: cm(j.vz),
    t: cm(j.t),
  })),
});
