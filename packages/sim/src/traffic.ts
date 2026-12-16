import { runsAt, wrapAngle, type TimeOfDay } from '@ci/shared';
import { makeBrain } from './brain';
import { CAR_HALF, newCar } from './vehicle';
import { pursuitYield } from './pursuit';
import { DT, type Vehicle, type World } from './types';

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
  const routes = (world.level.routes ?? []).filter((r) => runsNow(world, r.when));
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
  const walks = (world.level.walks ?? []).filter((w) => runsNow(world, w.when));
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

/** Sets this tick's pedals and wheel for every ambient car (the car physics then moves them). */
export function updateTraffic(world: World): void {
  const routes = world.level.routes ?? [];
  for (const car of world.cars) {
    const ai = car.ai;
    if (!ai) continue;
    let cruise = ai.violator ? SPEEDING : CRUISE;
    let target: { x: number; z: number };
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
      const cop = world.cars.find((c) => c.police && c.lights && c !== car && c.rail === undefined);
      const rel = cop ? relative(car, cop.pos) : null;
      if (rel && !world.noPullover && rel.ahead < -3 && rel.ahead > -30 && Math.abs(rel.side) < 4)
        ai.behindT += DT;
      else ai.behindT = Math.max(0, ai.behindT - DT);
      // On flat tyres it limps to the kerb (see `spikes.ts`); that is not a traffic stop.
      if (car.flats) {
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
    // Slow for cars and people in the lane ahead.
    for (const other of world.cars) {
      if (other === car) continue;
      const rel = relative(car, other.pos);
      if (rel.ahead > 0 && rel.ahead < 14 && Math.abs(rel.side) < 2.2)
        cruise = Math.min(cruise, Math.max(0, (rel.ahead - 6.5) * 1.2));
    }
    for (const o of [...world.officers.filter((x) => x.alive && !x.seated), ...world.walkers]) {
      const rel = relative(car, o.pos);
      if (rel.ahead > 0 && rel.ahead < 12 && Math.abs(rel.side) < CLEAR_SIDE + 0.6)
        cruise = Math.min(cruise, Math.max(0, (rel.ahead - 4) * 1.2));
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
    const reach = CAR_HALF.z + 1.5 + Math.abs(v) * 1.5;
    if (ahead < -CAR_HALF.z || ahead > reach) continue;
    const side = Math.abs(rel.side);
    if (side < CLEAR_SIDE) {
      if (move) {
        // Out of the lane, to whichever side is nearer.
        const r = rightOf(car);
        const push = Math.min(CLEAR_SIDE + 0.1 - side, 8 * DT);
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

/** Walks every pedestrian along their loop. */
export function updateWalkers(world: World): void {
  const walks = world.level.walks ?? [];
  const waits = world.level.waits ?? [];
  for (const [wi, w] of world.walkers.entries()) {
    if (w.down) continue;
    // A car coming at them: jump out of its way, or wait at the kerb until it has passed.
    const threat = carComing(world, w.pos);
    if (threat === 'dodge') continue;
    if (threat === 'wait' && !w.waitT) {
      const p = walks.find((x) => x.id === w.walk)?.points[w.next];
      if (p && carComing(world, stepToward(w.pos, p, 0.6), false) !== 'clear') continue;
    }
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
    w.pos.x += (dx / d) * w.speed * DT;
    w.pos.z += (dz / d) * w.speed * DT;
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
