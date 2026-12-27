import { offStreet, stopStep } from './streetStop';
import { levelGeometry, runsAt, surfaceAt, wrapAngle, type TimeOfDay } from '@ci/shared';
import { solidsNearPoint } from './colliderGrid';
import { collide } from './player';
import { makeBrain } from './brain';
import { createRng, type Rng } from './rng';
import { CAR_HALF, collideCars, newCar } from './vehicle';
import { pursuitYield } from './pursuit';
import { CAR_SCARE_SPEED, noteNoise, reactStep } from './crowd';
import { reeling } from './carHit';
import { offPost, postStep } from './residents';
import { walkerId } from './raycast';
import { needsWorks, standAbout } from './roadwork';
import { lifeDisturbed, lifeStep, walksOf } from './brain/life';
import { DT, type Vehicle, type Walker, type World } from './types';

/**
 * Ambient life on the patrol map: cars that drive the level's `routes` in their lanes, slow for
 * corners and for whatever is in front of them, and pull over for a police car with its lights
 * on; and pedestrians walking the `walks` loops. Kept light: no traffic lights, no crossings.
 */

/** Cruising speed, a speeder's speed, and corner speed (m/s). */
const CRUISE = 9;
const SPEEDING = 16;
const CORNER = 5;
/** A route corner counts as reached this close (m). */
const REACH = 3;
/** A route leg shorter than this (m) is a tight bend: slow down and look less far ahead. */
const TIGHT_LEG = 8;
/** Speed round a tight bend (m/s). */
const BEND = 2.5;
/** How far down the lane the driver looks (m), plus a bit more at speed. */
const LOOKAHEAD = 6;
/** How long lights must be on right behind a car before it pulls over (s). */
const PULLOVER_AFTER = 1.2;
/** Plan 16 N7: a police car with lights on this close behind (m), and this near its lane, makes a car yield. */
const YIELD_BEHIND = 30;
const YIELD_SIDE = 6;
/** A yielding car moves this far toward the kerb (m) and drives at this share of its speed. */
const YIELD_SHIFT = 1.5;
const YIELD_SPEED = 0.4;
/** Most a car will swerve sideways round something (m), and how fast it moves sideways (m/s). */
const SWERVE_MAX = 3.4;
const SWERVE_RATE = 2.5;
/** Speed while edging round a person or a stopped car (m/s). */
const SWERVE_SPEED = 4;
/** Seconds stuck behind something before the horn (plus up to PATIENCE_SPREAD, per driver). */
const HONK_AFTER = 2;
const PATIENCE_SPREAD = 1.5;
/** Road rage: odds per honk, the least time between two outbursts (s), and how long one lasts (s). */
export const RAGE_ODDS = 1 / 40;
export const RAGE_GAP = 300;
const RAGE_FOR = 4;
/** Least time between two honks anywhere on the map (s), so a queue of cars is a honk or two, not a chorus. */
export const HONK_GAP = 1.2;
/** A police car must be at least this fast (m/s) to count as "coming up behind" (a parked one is not). */
const YIELD_COP_SPEED = 2;
/** Whether a walk, route or wait point runs in this world's time of day (any time when unmarked). */
function runsNow(world: World, when: readonly TimeOfDay[] | undefined): boolean {
  return runsAt(when, world.time ?? 'night');
}

/**
 * Civilian paint: bright and varied, so traffic never reads as a patrol car at night (playtest:
 * the old greys, navies and blacks all looked like cop cars under the street lights).
 */
export const CIVILIAN_COLORS = [
  0xc8352a, 0x2f7fd0, 0xe0b52a, 0x2a9a6a, 0xd2702a, 0x7a3fb0, 0x8fc23a, 0x3fb8c0, 0xa52a4a,
];
const COLORS = CIVILIAN_COLORS;

/** Puts up to `cars` cars on the routes (spread along them) and `people` walkers on the walks. */
export function spawnAmbient(world: World, cars: number, people: number): void {
  // Nobody sets out on a loop with a hole in it (`roadwork.ts`).
  const routes = (world.level.routes ?? []).filter(
    (r) => runsNow(world, r.when) && !needsWorks(world.roadwork, r.points, true),
  );
  const slots: { route: string; i: number }[] = [];
  for (const r of routes) r.points.forEach((_p, i) => slots.push({ route: r.id, i }));
  for (let n = 0; n < cars && slots.length; n++) {
    const { route, i } = slots.splice(Math.floor(world.rng.next() * slots.length), 1)[0]!;
    const pts = routes.find((r) => r.id === route)!.points;
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const k = world.rng.range(0.2, 0.6);
    const pos = { x: a.x + (b.x - a.x) * k, y: 0, z: a.z + (b.z - a.z) * k };
    const car = newCar(`traffic${n}`, pos, Math.atan2(b.x - a.x, b.z - a.z), false);
    car.color = COLORS[n % COLORS.length]!;
    car.ai = { route, next: (i + 1) % pts.length, mode: 'drive', violator: false, behindT: 0 };
    car.speed = CRUISE * 0.6;
    // Don't start on top of another car.
    if (world.cars.some((c) => Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) < 9)) continue;
    world.cars.push(car);
  }
  const walks = walksOf(world.level).filter((w) => runsNow(world, w.when));
  for (let n = 0; n < people && walks.length; n++) {
    // Spread over every loop rather than filling the first few.
    const w = walks[Math.floor((n * walks.length) / people) % walks.length]!;
    const i = Math.floor(world.rng.next() * w.points.length);
    const a = w.points[i]!;
    const b = w.points[(i + 1) % w.points.length]!;
    const k = world.rng.next();
    world.walkers.push({
      pos: { x: a.x + (b.x - a.x) * k, y: 0, z: a.z + (b.z - a.z) * k },
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
      walk: w.id,
      next: (i + 1) % w.points.length,
      speed: world.rng.range(1.1, 1.5),
      phase: world.rng.range(0, 6.28),
      brain: makeBrain(world.seed, `walker${n}`),
    });
  }
}

const fwdOf = (c: Vehicle) => ({ x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
/** The car's right-hand side (toward -x when facing +z). */
const rightOf = (c: Vehicle) => ({ x: -Math.cos(c.yaw), z: Math.sin(c.yaw) });

/** Where something is relative to a car: metres ahead and to the side. */
function relative(c: Vehicle, p: { x: number; z: number }) {
  const dx = p.x - c.pos.x;
  const dz = p.z - c.pos.z;
  const f = fwdOf(c);
  const r = rightOf(c);
  return { ahead: dx * f.x + dz * f.z, side: dx * r.x + dz * r.z };
}

/**
 * Lane keeping: the point a little way down the route from where the car is (pure pursuit), so it
 * holds its lane and swings wide enough at corners. Moves on to the next leg at each corner.
 */
function followLane(
  car: Vehicle,
  pts: readonly { x: number; z: number }[],
  ai: NonNullable<Vehicle['ai']>,
): { target: { x: number; z: number }; turnIn: number; tight: boolean } {
  const n = pts.length;
  for (let guard = 0; guard < n; guard++) {
    const a = pts[(ai.next - 1 + n) % n]!;
    const b = pts[ai.next]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const t = ((car.pos.x - a.x) * (b.x - a.x) + (car.pos.z - a.z) * (b.z - a.z)) / (len * len);
    if (t < 1 && Math.hypot(b.x - car.pos.x, b.z - car.pos.z) > REACH) {
      // A short leg is a tight bend (the cul-de-sac turnaround): look less far ahead so the car
      // follows the bend instead of cutting across it and ending up in a yard.
      const tight = len < TIGHT_LEG;
      const look = tight ? Math.min(LOOKAHEAD, len * 0.7) : LOOKAHEAD + Math.abs(car.speed) * 0.4;
      const along = Math.max(0, t) * len + look;
      if (along <= len)
        return {
          target: { x: a.x + ((b.x - a.x) * along) / len, z: a.z + ((b.z - a.z) * along) / len },
          turnIn: len - t * len,
          tight,
        };
      // Past the corner: aim down the next leg.
      const c = pts[(ai.next + 1) % n]!;
      const len2 = Math.hypot(c.x - b.x, c.z - b.z) || 1;
      const extra = Math.min(len2, along - len);
      return {
        target: { x: b.x + ((c.x - b.x) * extra) / len2, z: b.z + ((c.z - b.z) * extra) / len2 },
        turnIn: len - t * len,
        tight,
      };
    }
    ai.next = (ai.next + 1) % n;
  }
  return { target: pts[ai.next]!, turnIn: Infinity, tight: false };
}

/** Plan 16 N7: traffic's own dice (never `world.rng`), resumed from `world.traffic.rng`. */
function trafficRng(world: World): Rng {
  return createRng(world.traffic?.rng ?? (world.seed ^ 0x7a771c) >>> 0);
}
/** Remembers when the last honk was (the dice state stays as it was). */
const noteHonk = (world: World): void => {
  world.traffic = {
    ...world.traffic,
    rng: world.traffic?.rng ?? trafficRng(world).state(),
    lastHonk: world.t,
  };
};
const keepRng = (world: World, rng: Rng): void => {
  world.traffic = { ...world.traffic, rng: rng.state() };
};

/** How patient this driver is, 0 to 1, from the car's name (no dice, so it never shifts a run). */
function patience(world: World, car: Vehicle): number {
  let h = (world.seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < car.id.length; i++) h = Math.imul(h ^ car.id.charCodeAt(i), 2654435761) >>> 0;
  return h / 4294967296;
}

/**
 * Whether an outburst of road rage starts now: one in 40 honks, and never within 5 minutes of the
 * last one. Always draws once, so the stream moves the same either way.
 */
export function rollRage(world: World, rng: Rng): boolean {
  const roll = rng.next() < RAGE_ODDS;
  const last = world.traffic?.lastRage;
  if (!roll || (last !== undefined && world.t - last < RAGE_GAP)) return false;
  world.traffic = { ...world.traffic, rng: rng.state(), lastRage: world.t };
  return true;
}

/** Whether there is tarmac `d` metres ahead of the car, `off` metres to its right. */
function roadAhead(world: World, car: Vehicle, off: number, d: number): boolean {
  const f = fwdOf(car);
  const r = rightOf(car);
  const k = surfaceAt(world.level, car.pos.x + f.x * d + r.x * off, car.pos.z + f.z * d + r.z * off);
  return k === 'road' || k === 'concrete';
}

/** How far down the road two drivers look for where their ways cross (m), and how near counts as crossing. */
const CROSS_LOOK = 14;
const CROSS_NEAR = 2.6;
/** The tail of a car is still in the crossing this far behind its middle (m). */
const TAIL = 3;
/** Whoever gives way stops this far short of the crossing (m, middle of the car)... */
const CROSS_STOP = 2.5;
/** ...and stops waiting after this long, so three cars can never wait for each other for good (s). */
const CROSS_PATIENCE = 12;

/** Where the car will be, metre by metre, from its tail to `CROSS_LOOK` metres down its route. */
function wayAhead(car: Vehicle, pts: readonly XZ[], ai: NonNullable<Vehicle['ai']>): XZ[] {
  const f = fwdOf(car);
  const out: XZ[] = [];
  for (let d = -TAIL; d < 0; d++) out.push({ x: car.pos.x + f.x * d, z: car.pos.z + f.z * d });
  // Steered as it will be, corners and all.
  const ghost = { ...car, pos: { ...car.pos } };
  const mind = { ...ai };
  for (let d = 0; d <= CROSS_LOOK; d++) {
    out.push({ x: ghost.pos.x, z: ghost.pos.z });
    Object.assign(ghost.pos, stepToward(ghost.pos, followLane(ghost, pts, mind).target, 1));
  }
  return out;
}

/**
 * Who gives way at a junction. Two cars whose ways cross used to stop nose to nose, one inside the other,
 * each waiting for the other for the rest of the shift (Eric, Dec 24). Now the one nearer the crossing goes
 * and the other stops short of it. Returns, for each car, whom it waits for and how far it has left.
 */
function crossings(world: World): Map<Vehicle, Map<Vehicle, number>> {
  const out = new Map<Vehicle, Map<Vehicle, number>>();
  const going: { car: Vehicle; way: XZ[] }[] = [];
  for (const car of world.cars) {
    if (car.ai?.mode !== 'drive' || car.rail !== undefined) continue;
    const pts = world.level.routes?.find((r) => r.id === car.ai!.route)?.points;
    if (pts) going.push({ car, way: wayAhead(car, pts, car.ai) });
  }
  going.forEach((a, i) => {
    for (const b of going.slice(i + 1)) {
      if (Math.hypot(a.car.pos.x - b.car.pos.x, a.car.pos.z - b.car.pos.z) > 2 * CROSS_LOOK) continue;
      // One behind the other: keeping the distance does it.
      if (Math.abs(wrapAngle(a.car.yaw - b.car.yaw)) < 0.5) continue;
      const near = (p: XZ, q: XZ) => Math.hypot(p.x - q.x, p.z - q.z) < CROSS_NEAR;
      const da = a.way.findIndex((p) => b.way.some((q) => near(p, q))) - TAIL;
      if (da < -TAIL) continue;
      const db = b.way.findIndex((q) => a.way.some((p) => near(p, q))) - TAIL;
      const [waits, goes, left] = db < da ? [a.car, b.car, da] : [b.car, a.car, db];
      if (!out.has(waits)) out.set(waits, new Map());
      out.get(waits)!.set(goes, left);
    }
  });
  return out;
}

type Avoid = {
  /** The lane shift that clears what is in the way (undefined: nothing, or nowhere to go). */
  off?: number;
  /** What it is edging round (not slowed for). */
  around?: unknown;
};

/**
 * Plan 16 N7: something stands in the car's lane (a person, or a stopped car): swing out round it
 * toward the kerb if there is tarmac and nobody there, else the far side, else give up (it stops).
 */
function planAvoid(
  world: World,
  car: Vehicle,
  ai: NonNullable<Vehicle['ai']>,
  crossing: (other: Vehicle) => boolean,
): Avoid {
  const cur = ai.off ?? 0;
  const things: { o: { pos: XZ }; clear: number }[] = [];
  for (const o of world.officers) if (o.alive && !o.seated) things.push({ o, clear: CLEAR_SIDE + 0.1 });
  for (const w of world.walkers) if (!offStreet(w)) things.push({ o: w, clear: CLEAR_SIDE + 0.1 });
  // Traffic that is only waiting its turn is queued behind, not overtaken into the corner.
  const queueing = (c: Vehicle) =>
    c.ai?.mode === 'drive' && !c.ai.rageT && (c.ai.blockedT ?? 0) < CROSS_PATIENCE;
  for (const c of world.cars)
    if (c !== car && c.rail === undefined && Math.abs(c.speed) < 1.5 && !crossing(c) && !queueing(c))
      things.push({ o: c, clear: CAR_HALF.x * 2 + 0.25 });
  let best: { o: { pos: XZ }; clear: number; ahead: number; lat: number } | null = null;
  for (const t of things) {
    const rel = relative(car, t.o.pos);
    const lat = rel.side + cur;
    if (rel.ahead < -CAR_HALF.z || rel.ahead > 16 || Math.abs(lat) >= t.clear) continue;
    if (!best || rel.ahead < best.ahead) best = { ...t, ahead: rel.ahead, lat };
  }
  if (!best) return {};
  // Right (toward the kerb) first, then left; the nearer one if the right is no good.
  const right = best.lat + best.clear + 0.4;
  const left = best.lat - best.clear - 0.4;
  const order = Math.abs(left) + 0.6 < Math.abs(right) ? [left, right] : [right, left];
  for (const off of order) {
    if (Math.abs(off) > SWERVE_MAX) continue;
    if (!roadAhead(world, car, off, 6) || !roadAhead(world, car, off, 12)) continue;
    let free = true;
    for (const t of things) {
      if (t.o === best.o) continue;
      const rel = relative(car, t.o.pos);
      if (rel.ahead > -3 && rel.ahead < 16 && Math.abs(rel.side + cur - off) < t.clear) free = false;
    }
    // Moving cars in that lane too.
    for (const c of world.cars) {
      if (c === car || Math.abs(c.speed) < 1.5) continue;
      const rel = relative(car, c.pos);
      if (rel.ahead > -3 && rel.ahead < 16 && Math.abs(rel.side + cur - off) < CAR_HALF.x * 2 + 0.25)
        free = false;
    }
    if (free) return { off, around: best.o };
  }
  return {};
}

/** One honk, and maybe the rare outburst after it. */
function honk(world: World, car: Vehicle, ai: NonNullable<Vehicle['ai']>): void {
  // Someone else just leaned on the horn: wait a moment and ask again (nothing is rolled, no dice move).
  const last = world.traffic?.lastHonk;
  if (last !== undefined && world.t - last < HONK_GAP) return;
  const rng = trafficRng(world);
  noteHonk(world);
  world.events.push({ t: world.t, type: 'carHonk', id: car.id });
  ai.honkCool = 3.5 + rng.next() * 2.5;
  keepRng(world, rng);
  if (rollRage(world, rng)) {
    ai.rageT = RAGE_FOR;
    ai.honkCool = 0.7;
    world.events.push({ t: world.t, type: 'roadRage', id: car.id });
  }
}

/** The lit police car nearest this car, other than itself. */
function nearestCop(world: World, car: Vehicle, lit: Vehicle[]): Vehicle | undefined {
  let best: Vehicle | undefined;
  let bestD = Infinity;
  for (const c of lit) {
    if (c === car) continue;
    const d = Math.hypot(c.pos.x - car.pos.x, c.pos.z - car.pos.z);
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** Sets this tick's pedals and wheel for every ambient car (the car physics then moves them). */
export function updateTraffic(world: World): void {
  const routes = world.level.routes ?? [];
  // Police cars with lights on, found once a tick (not once per car).
  const lit = world.cars.filter((c) => c.police && c.lights && c.rail === undefined);
  const cross = crossings(world);
  for (const car of world.cars) {
    const ai = car.ai;
    if (!ai) continue;
    // Waiting for them at a junction, or they for this one.
    const crossing = (o: Vehicle) => !!(cross.get(car)?.has(o) || cross.get(o)?.has(car));
    let cruise = ai.violator ? SPEEDING : CRUISE;
    // Plan 16 N5: a shot nearby: foot down for a few seconds (corners and traffic still slow it).
    if (ai.scareT) {
      ai.scareT = Math.max(0, ai.scareT - DT) || undefined;
      if (ai.mode === 'drive') cruise *= CAR_SCARE_SPEED;
    }
    let target: { x: number; z: number };
    let avoid: Avoid = {};
    // A pursuit or a stop took over mid-outburst: it is over.
    if (ai.rageT && ai.mode !== 'drive') delete ai.rageT;
    if (ai.mode === 'drive' && ai.rageT) {
      // A driver having a moment: stopped, leaning on the horn.
      ai.rageT = Math.max(0, ai.rageT - DT);
      ai.honkCool = Math.max(0, (ai.honkCool ?? 0) - DT);
      if (!ai.honkCool) {
        world.events.push({ t: world.t, type: 'carHonk', id: car.id });
        ai.honkCool = 0.7;
        noteHonk(world);
      }
      car.input = { throttle: car.speed > 0.3 ? -1 : 0, steer: 0 };
      continue;
    }
    if (ai.mode === 'drive') {
      const pts = routes.find((r) => r.id === ai.route)?.points;
      if (!pts) continue;
      const lane = followLane(car, pts, ai);
      target = lane.target;
      if (lane.turnIn < 16) cruise = Math.min(cruise, CORNER);
      if (lane.tight) cruise = Math.min(cruise, BEND);
      // A chase is coming: pull in to the kerb and wait, unless it is in the way and has to get clear first.
      const chase = pursuitYield(world, car);
      if (chase && chase !== 'clear') {
        ai.mode = 'yield';
        ai.stopAt = chase.stopAt;
      }
      // Pulls over for a police car right behind it with its lights on.
      // (The cars in a pursuit are not stopping anybody.)
      const cop = nearestCop(world, car, lit);
      const rel = cop ? relative(car, cop.pos) : null;
      if (rel && !world.noPullover && rel.ahead < -3 && rel.ahead > -30 && Math.abs(rel.side) < 4)
        ai.behindT += DT;
      else ai.behindT = Math.max(0, ai.behindT - DT);
      // Plan 16 N7: lights and siren coming up behind (a call or not): ease over toward the kerb and
      // slow down, so the police car can get by. A stop is the lights staying right behind.
      const yielding =
        rel &&
        cop &&
        Math.abs(cop.speed) > YIELD_COP_SPEED &&
        !car.flats &&
        rel.ahead < -3 &&
        rel.ahead > -YIELD_BEHIND &&
        Math.abs(rel.side) < YIELD_SIDE;
      avoid = planAvoid(world, car, ai, crossing);
      let want = avoid.off ?? 0;
      if (yielding) {
        cruise *= YIELD_SPEED;
        if (avoid.off === undefined && roadAhead(world, car, YIELD_SHIFT, 6)) want = YIELD_SHIFT;
      }
      if (avoid.off !== undefined) cruise = Math.min(cruise, SWERVE_SPEED);
      const cur = ai.off ?? 0;
      ai.off = cur + Math.max(-SWERVE_RATE * DT, Math.min(SWERVE_RATE * DT, want - cur));
      if (Math.abs(ai.off) < 1e-3) delete ai.off;
      if (ai.off) {
        const r = rightOf(car);
        target = { x: target.x + r.x * ai.off, z: target.z + r.z * ai.off };
      }
      // On flat tyres it limps to the kerb (see `spikes.ts`); that is not a traffic stop.
      if (car.flats && car.flatT !== undefined) {
        // On a pursuit strip, keep following the lane or yielding to the convoy.
        ai.behindT = 0;
      } else if (car.flats) {
        ai.mode = 'pullover';
        ai.violator = false;
        const f = fwdOf(car);
        const r = rightOf(car);
        const k = 6 + Math.abs(car.speed) * 1.2;
        ai.stopAt = { x: car.pos.x + f.x * k + r.x * 1.6, z: car.pos.z + f.z * k + r.z * 1.6 };
      } else if (ai.behindT >= PULLOVER_AFTER) {
        ai.mode = 'pullover';
        ai.violator = false;
        const f = fwdOf(car);
        const r = rightOf(car);
        ai.stopAt = { x: car.pos.x + f.x * 14 + r.x * 1.6, z: car.pos.z + f.z * 14 + r.z * 1.6 };
        world.events.push({ t: world.t, type: 'pullingOver', id: car.id });
      }
    } else if (ai.mode === 'yield') {
      if (!pursuitYield(world, car)) {
        // The chase has gone by: carry on.
        ai.mode = 'drive';
        delete ai.stopAt;
        car.input = { throttle: 0, steer: 0 };
        continue;
      }
      target = ai.stopAt!;
      const left = Math.hypot(target.x - car.pos.x, target.z - car.pos.z);
      cruise = left < 1.2 || relative(car, target).ahead < 0 ? 0 : Math.min(6, left * 0.9);
      if (!cruise && Math.abs(car.speed) < 0.3) {
        car.speed = 0;
        car.input = { throttle: 0, steer: 0 };
        continue;
      }
    } else if (ai.mode === 'pullover') {
      target = ai.stopAt!;
      const left = Math.hypot(target.x - car.pos.x, target.z - car.pos.z);
      cruise = Math.min(5, left * 0.8);
      if (left < 2.5 || relative(car, target).ahead < 0) {
        cruise = 0;
        if (Math.abs(car.speed) < 0.3) {
          ai.mode = car.flats ? 'flat' : 'stopped';
          car.speed = 0;
          if (!car.flats) world.events.push({ t: world.t, type: 'pulledOver', id: car.id });
        }
      }
    } else {
      car.input = { throttle: 0, steer: 0 };
      continue;
    }
    const want = Math.atan2(target.x - car.pos.x, target.z - car.pos.z);
    const err = wrapAngle(want - car.yaw);
    // Slow for cars and people in the lane ahead (unless it is swinging out round them).
    let held = false;
    for (const other of world.cars) {
      if (other === car || other === avoid.around || crossing(other)) continue;
      const rel = relative(car, other.pos);
      if (rel.ahead > 0 && rel.ahead < 14 && Math.abs(rel.side) < 2.2) {
        cruise = Math.min(cruise, Math.max(0, (rel.ahead - 6.5) * 1.2));
        if (rel.ahead < 9) held = true;
      }
    }
    if ((ai.blockedT ?? 0) < CROSS_PATIENCE)
      for (const left of cross.get(car)?.values() ?? []) {
        cruise = Math.min(cruise, Math.max(0, (left - CROSS_STOP) * 1.2));
        if (left < CROSS_STOP + 1) held = true;
      }
    for (const o of [
      ...world.officers.filter((x) => x.alive && !x.seated),
      ...world.walkers.filter((x) => !offStreet(x)),
    ]) {
      if (o === avoid.around) continue;
      const rel = relative(car, o.pos);
      if (rel.ahead > 0 && rel.ahead < 12 && Math.abs(rel.side) < CLEAR_SIDE + 0.6) {
        cruise = Math.min(cruise, Math.max(0, (rel.ahead - 4) * 1.2));
        if (rel.ahead < 9) held = true;
      }
    }
    if (avoid.around) {
      // Edging round: very close and still in the way means stopping after all.
      const rel = relative(car, (avoid.around as { pos: XZ }).pos);
      if (rel.ahead > 0 && rel.ahead < CAR_HALF.z + 1 && Math.abs(rel.side) < CAR_HALF.x + 0.3) cruise = 0;
    }
    if (ai.mode === 'drive') {
      // Plan 16 N7: stuck behind something: the horn (and, rarely, road rage).
      ai.honkCool = Math.max(0, (ai.honkCool ?? 0) - DT);
      if (held && Math.abs(car.speed) < 0.5) ai.blockedT = (ai.blockedT ?? 0) + DT;
      else if (ai.blockedT) ai.blockedT = Math.max(0, ai.blockedT - 2 * DT) || undefined;
      if ((ai.blockedT ?? 0) >= HONK_AFTER + patience(world, car) * PATIENCE_SPREAD && !ai.honkCool)
        honk(world, car, ai);
    }
    const v = car.speed;
    const throttle =
      v < cruise - 0.4
        ? Math.min(1, Math.max(0.25, (cruise - v) / 3))
        : v > cruise + 0.4
          ? -Math.min(1, Math.max(0.2, (v - cruise) / 4))
          : 0;
    car.input = { throttle, steer: Math.max(-1, Math.min(1, -err * 2.2)) };
  }
}

/** Where `from` would be after `d` metres toward `to`. */
function stepToward(from: XZ, to: XZ, d: number): XZ {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: from.x + (dx / l) * d, z: from.z + (dz / l) * d };
}

type XZ = { x: number; z: number };
/** Half the car's width, plus room for a person's shoulders. */
const CLEAR_SIDE = CAR_HALF.x + 0.6;

/**
 * Whether a moving car is about to reach someone at `pos`. In its path and close: 'dodge' (they are
 * moved sideways out of the lane here, quick as a jump). Just beside its path: 'wait' (don't step
 * in). Otherwise 'clear'. Cars on a pursuit rail can't brake for anyone, so walkers watch for them.
 */
function carComing(world: World, pos: XZ, move = true): 'dodge' | 'wait' | 'clear' {
  let out: 'dodge' | 'wait' | 'clear' = 'clear';
  for (const car of world.cars) {
    const v = car.speed;
    if (Math.abs(v) < 0.5) continue;
    const rel = relative(car, pos);
    const ahead = v > 0 ? rel.ahead : -rel.ahead;
    // From the back bumper to where the car will be in about a second and a half.
    // A driver from the academy gives no such warning: they see it late and only step aside, unless the
    // siren is on (Eric, Dec 23: being hit by a car should happen).
    const late = (car.seats[0] ?? -1) >= 0 && !car.siren;
    const reach = late ? CAR_HALF.z + 0.6 + Math.abs(v) * 0.45 : CAR_HALF.z + 1.5 + Math.abs(v) * 1.5;
    if (ahead < -CAR_HALF.z || ahead > reach) continue;
    const side = Math.abs(rel.side);
    if (side < CLEAR_SIDE) {
      if (move) {
        // Out of the lane, to whichever side is nearer.
        const r = rightOf(car);
        const push = Math.min(CLEAR_SIDE + 0.1 - side, (late ? 3 : 8) * DT);
        // The nearer side first; if another car is there, the far side; if both, stand still.
        const near = rel.side >= 0 ? 1 : -1;
        for (const dir of [near, -near]) {
          const to = { x: pos.x + r.x * push * dir, z: pos.z + r.z * push * dir };
          if (insideCar(world, to, car)) continue;
          pos.x = to.x;
          pos.z = to.z;
          break;
        }
      }
      return 'dodge';
    }
    if (side < CLEAR_SIDE + 1.2) out = 'wait';
  }
  return out;
}

/** Whether `p` is inside (or within a shoulder's width of) any car but `skip`. */
function insideCar(world: World, p: XZ, skip: Vehicle): boolean {
  for (const c of world.cars) {
    if (c === skip) continue;
    const rel = relative(c, p);
    if (Math.abs(rel.ahead) < CAR_HALF.z + 0.4 && Math.abs(rel.side) < CLEAR_SIDE) return true;
  }
  return false;
}

/** Shoulders of somebody walking by. */
const WALKER_R = 0.25;

/**
 * A step along the walk. Cars that stand there (the officer's, or one waiting in the road), posts and walls
 * are solid: they go round the nearer end, not through (Eric, Dec 24).
 */
function strollStep(world: World, w: Walker, dir: XZ): void {
  const step = w.speed * DT;
  const was = { x: w.pos.x, z: w.pos.z };
  const solids = solidsNearPoint(levelGeometry(world.level).solids, was.x, was.z, 1);
  const move = (x: number, z: number) => {
    w.pos.x = was.x + x * step;
    w.pos.z = was.z + z * step;
    const [ax, az] = [w.pos.x, w.pos.z];
    collideCars(world, w.pos, WALKER_R);
    collide(w.pos, WALKER_R, solids, world.level.bounds);
    return Math.hypot(w.pos.x - ax, w.pos.z - az) > 1e-6;
  };
  if (!move(dir.x, dir.z)) return;
  if ((w.pos.x - was.x) * dir.x + (w.pos.z - was.z) * dir.z > step * 0.3) return;
  // Square on to it: along it instead, away from the middle of whatever it is.
  const side = { x: dir.z, z: -dir.x };
  let at: XZ | undefined;
  let least = Infinity;
  const consider = (x: number, z: number, gap: number) => {
    if (gap < least) [least, at] = [gap, { x, z }];
  };
  for (const c of world.cars) {
    const rel = relative(c, was);
    const half = c.half ?? CAR_HALF;
    consider(
      c.pos.x,
      c.pos.z,
      Math.hypot(Math.max(0, Math.abs(rel.side) - half.x), Math.max(0, Math.abs(rel.ahead) - half.z)),
    );
  }
  for (const s of solids)
    consider(
      (s.minX + s.maxX) / 2,
      (s.minZ + s.maxZ) / 2,
      Math.hypot(Math.max(0, s.minX - was.x, was.x - s.maxX), Math.max(0, s.minZ - was.z, was.z - s.maxZ)),
    );
  const k = at && (was.x - at.x) * side.x + (was.z - at.z) * side.z < 0 ? -1 : 1;
  move(side.x * k, side.z * k);
}

/** Walks every pedestrian along their loop. */
export function updateWalkers(world: World): void {
  noteNoise(world);
  const walks = walksOf(world.level);
  const waits = world.level.waits ?? [];
  for (const [wi, w] of world.walkers.entries()) {
    if (w.down) {
      delete w.react;
      offPost(w);
      continue;
    }
    if (w.stop && !reeling(world, walkerId(wi)) && stopStep(world, w, wi)) continue;
    if (w.post) {
      if (!reeling(world, walkerId(wi))) postStep(world, w);
      continue;
    }
    // Wherever last tick's step, scare or dodge put them: not in a car.
    if (!reeling(world, walkerId(wi))) collideCars(world, w.pos, WALKER_R);
    if (reeling(world, walkerId(wi))) {
      // Knocked off the wall they leaned on.
      delete w.life?.leans;
      continue;
    }
    // Plan 16 N5: ducking, running, frozen or filming after a shot: not on the walk for now.
    if (w.react) lifeDisturbed(w);
    if (w.react && reactStep(world, w)) continue;
    // A car coming at them: jump out of its way, or wait at the kerb until it has passed.
    const threat = carComing(world, w.pos);
    if (threat === 'dodge') continue;
    if (threat === 'wait' && !w.waitT) {
      const p = walks.find((x) => x.id === w.walk)?.points[w.next];
      if (p && carComing(world, stepToward(w.pos, p, 0.6), false) !== 'clear') continue;
    }
    if (w.job !== undefined) {
      standAbout(world, w, (dir) => strollStep(world, w, dir));
      continue;
    }
    // NPC life: errands, idling at a bench or a shop door, chats, keeping clear of you.
    if (!w.waitT && lifeStep(world, w, wi)) continue;
    if (w.waitT) {
      // Waiting: stand still (the walk cycle stops) until the time is up.
      w.waitT = Math.max(0, w.waitT - DT);
      if (!w.waitT) {
        delete w.pose;
        w.waitCool = 25;
      }
      continue;
    }
    if (w.waitCool) w.waitCool = Math.max(0, w.waitCool - DT);
    else
      for (const k of waits) {
        if (!runsNow(world, k.when) || Math.hypot(k.at.x - w.pos.x, k.at.z - w.pos.z) > 0.35) continue;
        // How long is picked from the tick and the walker, not the dice, so it can't shift a run.
        const u = (((world.tick + wi * 977) * 2654435761) >>> 0) / 4294967296;
        w.waitT = k.secs[0] + (k.secs[1] - k.secs[0]) * u;
        w.pose = k.pose;
        break;
      }
    if (w.waitT) continue;
    const pts = walks.find((x) => x.id === w.walk)?.points;
    if (!pts) continue;
    let p = pts[w.next]!;
    if (Math.hypot(p.x - w.pos.x, p.z - w.pos.z) < 0.5) {
      w.next = (w.next + 1) % pts.length;
      p = pts[w.next]!;
    }
    const dx = p.x - w.pos.x;
    const dz = p.z - w.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    strollStep(world, w, { x: dx / d, z: dz / d });
    w.yaw = wrapAngle(w.yaw + wrapAngle(Math.atan2(dx, dz) - w.yaw) * Math.min(1, 6 * DT));
    w.phase += DT * 7;
  }
}

/** The ambient car pulled over at the curb, waiting for the officer, if any. */
export function pulledOver(world: World): Vehicle | null {
  return world.cars.find((c) => c.ai?.mode === 'stopped') ?? null;
}

/** Marks a car near `from` (between `min` and `max` metres away) as speeding. Returns it, if any. */
export function pickViolator(
  world: World,
  from: { x: number; z: number },
  min: number,
  max: number,
): Vehicle | null {
  const options = world.cars.filter((c) => {
    if (!c.ai || c.ai.mode !== 'drive' || c.ai.violator) return false;
    const d = Math.hypot(c.pos.x - from.x, c.pos.z - from.z);
    return d >= min && d <= max;
  });
  if (!options.length) return null;
  const car = world.rng.pick(options);
  car.ai!.violator = true;
  world.events.push({ t: world.t, type: 'violation', id: car.id });
  return car;
}
