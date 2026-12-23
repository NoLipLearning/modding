import { bodyFrame, dropPerson, hitAgain, type Blow } from './bodies';
import { TASED } from './tased';
import { estimateLineSeconds, wrapAngle, type Vec3, type Zone } from '@ci/shared';
import { planLane, walkInPoint, type Lane } from './backup';
import { ahead, standable, towards, wayTo } from './emsCrew';
import { burning, douse, flareUp, putOut, type Fire } from './fires';
import { FIRE_RADIO, FIRE_YELLS, type YellWhen } from './fireCrewLines';
import { GET_UP_S, THROW_AT, THROW_S, type CrewAct } from './fireCrewPose';
import { geometryNow } from './stopCar';
import { radio } from './mission';
import { collide } from './player';
import { pointInBox } from './raycastTags';
import { DT, type Frame, type Vehicle, type World } from './types';
import { carPoint, clearOfPeople, collideCars, newCar } from './vehicle';
import { walkStep } from './walk';
import { aimJet, jetAt, jetFrom, jetNear, jetTime, type Jet } from './water';

/**
 * The fire department. Any fire (see `fires.ts`) brings Engine 1: far too many of them pile out, and
 * between them they put it out, mostly by accident. Two hoses that hit everything else first, a third
 * hose nobody has hold of, buckets (one of which is not water), an axe and somebody running in circles.
 * It goes out, they keep hosing, and they leave one behind.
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
const LOOSE = 5;
const BUCKET_A = 6;
const BUCKET_B = 7;
const CAN = 8;
const PANICKER = 9;
const AXE = 10;
const LATE = 11;

const DRIVE_SPEED = 12;
const BRAKE = 5;
const RUN = 4.3;
const RADIUS = 0.28;
/** Water: speed off the nozzle, and how much of a fire's heat a second of it takes, dead on. */
const HOSE_SPEED = 13;
const HOSE_COOL = 0.085;
const BUCKET_COOL = 0.07;
const CAN_COOL = 0.02;
const NOZZLE_Y = 0.85;
const TALL = 1.5;
const HIT_R = 0.42;
/** They go on hosing this long after it is out, and are this long packing up at most. */
const SOAK_S = 9;
const PACK_S = 12;
/** Nobody works at one fire longer than this: it is out by then whatever they have done. */
const GIVE_UP_S = 60;

export type FireMan = {
  pos: Vec3;
  yaw: number;
  act: CrewAct;
  /** When he started doing it. */
  since: number;
  path: Vec3[];
  /** In the engine: not out yet, or back in. */
  gone: boolean;
  /** When he gets out. */
  outAt: number;
  /** Where he works, when he has one place. */
  spot?: Vec3;
  /** Can't be knocked over again before this. */
  dryUntil: number;
  /** On the ground this long, when it was a car. */
  lieFor?: number;
  /** Buckets: full. */
  full?: true;
};

export type FireCrew = {
  phase: 'enRoute' | 'driving' | 'work' | 'soak' | 'pack' | 'leaving' | 'gone';
  since: number;
  dueAt: number;
  fire: number;
  at: Vec3;
  lane?: Lane | null;
  base: Vec3;
  men: FireMan[];
  jets: (Jet & { man: number; t: number; hit?: true })[];
  nextYell: number;
  said: number[];
  /** When an officer was last soaked, by index. */
  wet: number[];
  /** When the wrong bucket goes on. */
  oops?: number;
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
  yelling(world, c);
}

const fireOf = (world: World, c: FireCrew): Fire | undefined => world.fires?.find((f) => f.id === c.fire);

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
  c.base = carPoint(car, { x: ENGINE_HALF.x + 0.5, z: 1.2 });
  onScene(world, c, car);
}

/** Where man `i` gets out: both cab doors, both crew doors and the back step. */
function door(c: FireCrew, car: Vehicle | null, i: number): Vec3 {
  if (!car) return ahead(c.base, i * 2.4, 0.3 + (i % 3) * 0.3);
  const x = (i % 2 ? 1 : -1) * (ENGINE_HALF.x + 0.6);
  return carPoint(car, i >= 8 ? { x: x * 0.4, z: -ENGINE_HALF.z - 0.7 } : { x, z: i % 4 < 2 ? 2.4 : 1.1 });
}

function onScene(world: World, c: FireCrew, car: Vehicle | null): void {
  world.events.push({ t: world.t, type: 'fireCrew', phase: 'arrived' });
  setPhase(world, c, 'work');
  const from = car ? car.pos : c.base;
  // Two hoses side on to the way they came in, so they have each other in the line of fire.
  const home = towards(c.at, from);
  const spot = (off: number, d: number): Vec3 => {
    for (const k of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1])
      for (const near of [d, d * 0.8, d * 1.2]) {
        const p = ahead(c.at, home + off + k, near);
        if (
          standable(world, p) &&
          !world.cars.some((v) => Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < (v.half?.z ?? 2.4) + 0.3)
        )
          return p;
      }
    return ahead(c.at, home + off, d);
  };
  const spots: Partial<Record<number, Vec3>> = {
    [CAPTAIN]: spot(0.15, 7),
    [HOSE_A]: spot(-0.75, 5.6),
    [BACK_A]: spot(-0.8, 6.5),
    [HOSE_B]: spot(0.85, 5.4),
    [BACK_B]: spot(0.9, 6.3),
    [LOOSE]: spot(-1.7, 6.2),
    [CAN]: spot(1.7, 2.6),
    [AXE]: toChop(world, c.at) ?? spot(2.6, 4),
    [LATE]: spot(0.4, 5.4),
  };
  c.men = Array.from({ length: CREW }, (_, i): FireMan => {
    const pos = { ...door(c, car, i), y: 0 };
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
}

/** Something near the fire to take an axe to: a parked car, a bin, a sign. Not the thing on fire. */
function toChop(world: World, at: Vec3): Vec3 | null {
  let best: { p: Vec3; d: number } | null = null;
  for (const b of world.level.colliders) {
    if (!b.tag || !/^(car|trashcan|prop|streetprop|pump)$/.test(b.tag) || b.center.y - b.half.y > 0.5)
      continue;
    const d = Math.hypot(b.center.x - at.x, b.center.z - at.z);
    if (d < 3 || d > 11 || (best && d >= best.d)) continue;
    const l = Math.hypot(at.x - b.center.x, at.z - b.center.z);
    const ux = (at.x - b.center.x) / l;
    const uz = (at.z - b.center.z) / l;
    const out =
      Math.min(b.half.x / Math.max(0.01, Math.abs(ux)), b.half.z / Math.max(0.01, Math.abs(uz))) + 0.6;
    const p = { x: b.center.x + ux * out, y: 0, z: b.center.z + uz * out };
    if (standable(world, p)) best = { p, d };
  }
  return best?.p ?? null;
}

// ---------------------------------------------------------------- working

const doing = (world: World, m: FireMan, act: CrewAct): void => {
  if (m.act === act) return;
  m.act = act;
  m.since = world.t;
};
const face = (m: FireMan, yaw: number, rate = 9): void => {
  m.yaw = wrapAngle(m.yaw + wrapAngle(yaw - m.yaw) * (1 - Math.exp(-rate * DT)));
};
const far = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

function go(world: World, m: FireMan, act: CrewAct, speed = RUN): boolean {
  if (!m.path.length) return true;
  doing(world, m, act);
  const { yaw, arrived } = walkStep(world, m.pos, m.path, speed, RADIUS);
  collideCars(world, m.pos, RADIUS);
  face(m, yaw);
  return arrived;
}

function work(world: World, c: FireCrew, car: Vehicle | undefined): void {
  const f = fireOf(world, c);
  const on = world.t - c.since;
  if (c.phase === 'work') {
    if (f && burning(f) && on > GIVE_UP_S) {
      if (f.piece) world.pieces = { ...world.pieces, [f.piece]: { set: 'out', t: world.t } };
      putOut(world, f);
    }
    // Out already when they got here: that is no reason not to hose it.
    if (!f || (!burning(f) && on > (f.outAt! < c.since ? 6 : 0))) {
      setPhase(world, c, 'soak');
      c.nextYell = world.t + 0.4;
    }
    // One of the buckets came off the wrong shelf. It goes on as soon as they are winning.
    if (f && burning(f) && !f.flared && !f.piece && c.oops === undefined && on > 5 && f.heat < 0.65)
      c.oops = world.t;
  } else if (c.phase === 'soak' && on > SOAK_S) {
    setPhase(world, c, 'pack');
    world.events.push({ t: world.t, type: 'fireCrew', phase: 'off' });
    for (const m of c.men) m.path = [];
  }
  c.men.forEach((m, i) => {
    if (m.gone && m.outAt > 0 && world.t >= m.outAt) {
      m.gone = false;
      m.outAt = 0;
      doing(world, m, 'run');
      if (m.spot) m.path = wayTo(world, m.pos, m.spot);
    }
    if (m.gone || m.act === 'down') return;
    if (flat(m)) {
      if (world.t - m.since > flatFor(m)) doing(world, m, 'getUp');
      return;
    }
    if (m.act === 'getUp' && world.t - m.since < GET_UP_S) return;
    if (c.phase === 'pack') pack(world, c, car, m, i);
    else role(world, c, f, m, i);
  });
  water(world, c, f);
  if (c.phase === 'pack') {
    const waiting = c.men.some((m, i) => i !== PANICKER && !m.gone && m.act !== 'down');
    if (!waiting || on > PACK_S) {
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

function pack(world: World, c: FireCrew, car: Vehicle | undefined, m: FireMan, i: number): void {
  if (i === PANICKER) {
    circle(world, c, m, 4.6);
    return;
  }
  const to = door(c, car ?? null, i);
  if (!m.path.length) {
    if (far(m.pos, to) < 1) {
      m.gone = true;
      return;
    }
    m.path = wayTo(world, m.pos, to);
  }
  go(world, m, 'run');
  if (far(m.pos, to) < 0.9) m.gone = true;
}

/** Round and round the fire with their arms up. */
function circle(world: World, c: FireCrew, m: FireMan, r: number): void {
  if (!m.path.length) {
    const a = towards(c.at, m.pos);
    for (const step of [0.9, 1.5, 2.2, -0.9]) {
      const p = ahead(c.at, a + step, r + world.rng.range(-0.8, 0.8));
      if (!standable(world, p)) continue;
      m.path = [p];
      break;
    }
  }
  if (go(world, m, 'panic', 4.8)) return;
  // Up against something: turn round and try the other way.
  if (world.t - m.since > 2.5 && world.rng.next() < 0.01) m.path = [];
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
  if (!go(world, m, 'run')) return;
  if (far(m.pos, m.spot) > 1.2 && m.act === 'getUp') m.path = wayTo(world, m.pos, m.spot);
  face(m, towards(m.pos, c.at));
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
      const k = 1 - Math.exp(-6 * DT);
      m.pos.x += (p.x - m.pos.x) * k;
      m.pos.z += (p.z - m.pos.z) * k;
      settle(world, m.pos);
      m.yaw = wrapAngle(m.yaw + (Math.sin(t * 1.3) * 3.4 + Math.sin(t * 3.7) * 3) * DT);
      return;
    }
    case CAN:
      doing(world, m, 'extinguish');
      douse(world, c.at.x, c.at.z, CAN_COOL * DT);
      return;
    case AXE:
      face(m, towards(c.at, m.pos), 14);
      return doing(world, m, 'chop');
    case LATE:
      return doing(world, m, world.t - m.since > 3 || m.act === 'wave' ? 'wave' : 'run');
  }
}

/** Keeps somebody who has been pushed out of the walls and the cars. */
function settle(world: World, p: Vec3): void {
  collide(p, RADIUS, geometryNow(world).solids, world.level.bounds);
  collideCars(world, p, RADIUS);
}

/** Runs to the fire, throws it, runs back for another. */
function bucket(world: World, c: FireCrew, f: Fire | undefined, m: FireMan, i: number): void {
  if (m.act === 'throw') {
    const t = world.t - m.since;
    face(m, towards(m.pos, c.at), 14);
    if (m.full && t >= THROW_AT) {
      delete m.full;
      const from = { x: m.pos.x, y: 1, z: m.pos.z };
      const wrong = i === BUCKET_A && c.oops !== undefined && f && burning(f) && !f.flared;
      if (wrong) {
        flareUp(world, f);
        c.nextYell = world.t + 0.25;
        // Everyone near enough goes over backwards.
        for (const o of c.men) if (!o.gone && far(o.pos, c.at) < f.size + 2.4) knock(world, c, o, c.at);
      } else {
        douse(world, c.at.x, c.at.z, BUCKET_COOL);
        const j = aimJet(from, { ...c.at, y: 0.3 }, 6.5);
        c.jets.push({ ...j, man: i, t: jetTime(j) });
      }
    }
    if (t < THROW_S) return;
    m.path = wayTo(world, m.pos, c.base);
  }
  if (!m.path.length) {
    if (far(m.pos, c.base) < 1.6) m.full = true;
    const at = ahead(c.at, towards(c.at, m.pos) + (i === BUCKET_A ? 0.2 : -0.2), (f?.size ?? 1) + 1.5);
    if (m.full && far(m.pos, c.at) < (f?.size ?? 1) + 2.2) return doing(world, m, 'throw');
    m.path = wayTo(world, m.pos, m.full ? at : c.base);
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
    w = world.level.colliders.filter(
      (b) =>
        Math.abs(b.center.x - c.at.x) < 16 + b.half.x &&
        Math.abs(b.center.z - c.at.z) < 16 + b.half.z &&
        b.half.y > 0.1 &&
        b.center.y + b.half.y > 0.2,
    );
    NEAR.set(c, w);
  }
  return w;
}

/** Knocked over by the water, or tased: on the ground, and how long they stay there. */
const flat = (m: FireMan): boolean => m.act === 'fallen' || m.act === 'tased';
const flatFor = (m: FireMan): number => (m.act === 'tased' ? TASED.cycle + TASED.slack : (m.lieFor ?? 1.9));

function water(world: World, c: FireCrew, f: Fire | undefined): void {
  if (c.phase !== 'work' && c.phase !== 'soak') return;
  let started = false;
  for (const i of [HOSE_A, HOSE_B, LOOSE]) {
    const m = c.men[i]!;
    const low = flat(m) || m.act === 'getUp';
    if (m.gone || !(m.act === 'hose' || m.act === 'whip' || (low && m.spot && far(m.pos, m.spot) < 3)))
      continue;
    if (!low && world.t - m.since < 0.6) continue;
    started = true;
    const t = world.t + i * 7 + (world.seed % 97) + c.fire * 31;
    let jet: Jet;
    if (m.act === 'hose') {
      // All over the place at first. They get their eye in, and lose it again.
      const wild = 0.45 + 2.3 * Math.exp(-(world.t - c.since) / 9) + Math.max(0, Math.sin(t * 0.45)) * 1.3;
      const nose = { ...ahead(m.pos, m.yaw, 0.55), y: NOZZLE_Y };
      jet = aimJet(
        nose,
        {
          x: c.at.x + (Math.sin(t * 1.9) + Math.sin(t * 3.1)) * 0.5 * wild,
          y: Math.max(0, f?.y ?? 0),
          z: c.at.z + (Math.cos(t * 1.6) + Math.sin(t * 2.7)) * 0.5 * wild,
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
    let end = jetTime(jet);
    let hit: true | undefined;
    // The first wall in the way.
    const solids = walls(world, c);
    const steps = Math.ceil(end / 0.06);
    for (let k = 1; k < steps; k++) {
      const p = jetAt(jet, (k * end) / steps);
      if (!solids.some((b) => pointInBox(p, b, 0))) continue;
      end = (k * end) / steps;
      hit = true;
      break;
    }
    // Anyone in the way. The one behind the nozzle is the only one who is safe.
    c.men.forEach((o, n) => {
      if (n === i || (i !== LOOSE && n === i + 1) || o.gone || o.act === 'down' || flat(o)) return;
      const near = jetNear(jet, o.pos, TALL, end);
      if (near.d > HIT_R || near.t < 0.06) return;
      end = near.t;
      hit = true;
      if (world.t >= o.dryUntil) knock(world, c, o, m.pos);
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
    // The longer they are at it the more of it there is.
    douse(world, p.x, p.z, HOSE_COOL * DT * (world.t - c.since > 30 ? 2.5 : 1));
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
  m.pos.x += ((m.pos.x - from.x) / l) * 0.35;
  m.pos.z += ((m.pos.z - from.z) / l) * 0.35;
  settle(world, m.pos);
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
function yell(world: World, c: FireCrew, man: number, when: YellWhen | null): boolean {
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
  const when: YellWhen =
    c.phase === 'leaving'
      ? 'left'
      : c.phase === 'pack'
        ? 'pack'
        : c.phase === 'soak'
          ? 'out'
          : lately
            ? 'flare'
            : world.t - c.since < 2.5
              ? 'arrive'
              : 'work';
  const up = c.men.map((m, i) => ({ m, i })).filter(({ m }) => !m.gone && !flat(m) && m.act !== 'down');
  if (up.length) {
    // Somebody who still has something to say about it, or else a scream (they never run out of those).
    const { i } = world.rng.pick(up);
    const captain = when === 'out' && world.rng.next() < 0.5 && !c.men[CAPTAIN]!.gone ? CAPTAIN : i;
    if (!yell(world, c, captain, when) && (when === 'work' || when === 'flare' || when === 'left'))
      yell(world, c, i, null);
  }
  c.nextYell =
    world.t +
    (when === 'flare' ? world.rng.range(0.15, 0.4) : when === 'pack' ? 1.6 : world.rng.range(0.45, 1.15));
}

// ---------------------------------------------------------------- leaving

function leave(world: World, c: FireCrew, car: Vehicle | undefined): void {
  const last = c.men[PANICKER]!;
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
    } else {
      if (!last.path.length) last.path = wayTo(world, last.pos, out);
      if (go(world, last, 'panic', 5) || far(last.pos, out) < 1.5) last.gone = true;
    }
  }
  const here = world.cars.some((x) => x.id === ENGINE);
  if (!here && (last.gone || last.act === 'down' || world.t - c.since > 40)) setPhase(world, c, 'gone');
}

/** Friendly fire: `i` is shot. The rest carry on; there are eleven more. */
export function shootFireman(
  world: World,
  i: number,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: 'pistol' | 'taser' | 'spray' | 'beanbag' | 'car',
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
    // Facing whoever did it, and back up when the cycle is over.
    if (flat(m)) return;
    m.yaw = towards(m.pos, world.officer.pos);
    return doing(world, m, 'tased');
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
