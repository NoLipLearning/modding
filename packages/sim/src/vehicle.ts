import { offStreet } from './streetStop';
import { hitBuilding } from './townJokes';
import { inWorks, keepOffWorks, pitDrop, stepPit } from './roadwork';
import { carOnGround, levelGeometry, type Aabb2, type Vec3 } from '@ci/shared';
import { dentAt } from './carDents';
import { strikePeople } from './carHit';
import { solidsNearPoint } from './colliderGrid';
import { WEAR_BAD, wearCar } from './fleet';
import { noGrip, roundStands, sliding } from './mess';
import { DT, type PlayerInput, type Vehicle, type World } from './types';

/**
 * Drivable cars: a simple bicycle model (throttle, brake, steering, drag) that stops against walls,
 * cars and the map edge. A car faces (sin yaw, cos yaw), so yaw 0 is +z, the same way the car
 * models are built. The driver's door is on the car's left (+x when facing +z).
 */

/** Pull-away for cars people drive (punchier, PR 266) and for traffic and the ambulance (as before). */
const ACCEL = 10;
const AI_ACCEL = 6.5;
const BRAKE = 14;
const REVERSE = 3.5;
const MAX_SPEED = 24;
const MAX_REVERSE = 6;
const DRAG = 0.35;
const ROLL = 1.4;
const WHEELBASE = 2.8;
const MAX_STEER = 0.55;
/** Half the car's footprint: width and length. */
export const CAR_HALF = { x: 0.95, z: 2.4 };
/** Seat offsets in the car's own frame (x left, z forward): driver, front passenger. */
export const SEATS: readonly { x: number; z: number }[] = [
  { x: 0.4, z: -0.15 },
  { x: -0.4, z: -0.15 },
];
/** Where you stand to get in or out, per seat. */
export const DOORS: readonly { x: number; z: number }[] = [
  { x: 1.45, z: -0.15 },
  { x: -1.45, z: -0.15 },
];
/** The ambulance is longer and wider than a cruiser, and its cab is up front and higher off the road. */
export const AMBULANCE_HALF = { x: 1.06, z: 2.95 };
const VAN_SEATS: typeof SEATS = [
  { x: 0.46, z: 1.2 },
  { x: -0.46, z: 1.2 },
];
const VAN_DOORS: typeof DOORS = [
  { x: 1.6, z: 1.3 },
  { x: -1.6, z: 1.3 },
];
const isVan = (car: Vehicle) => !!car.ambulance && !car.engine;
/** Where people sit in this car, and where they stand to get in or out. */
export const seatsIn = (car: Vehicle): typeof SEATS => (isVan(car) ? VAN_SEATS : SEATS);
export const doorsOf = (car: Vehicle): typeof DOORS => (isVan(car) ? VAN_DOORS : DOORS);
/** How much higher than in a cruiser its seats are (m). */
export const VAN_PERCH = 0.42;
/** Driven by the people who came in it (the ambulance or fire crew), not by an officer. */
const byCrew = (car: Vehicle) => !!car.ambulance && car.seats[0]! < 0;
/** The driver's door, in the car's own frame. */
export const DRIVER_DOOR = DOORS[0]!;
/** How close to a door you must be to get in. */
export const DOOR_REACH = 1.5;
/** Too fast to jump out above this (m/s). */
const EXIT_SPEED = 2;
/** A car on flats: top speed (walking pace) and how hard the rims slow it (m/s, m/s²). */
export const FLAT_MAX = 1.6;
export const FLAT_BRAKE = 7;
/** Top speed of a cruiser that has hit too many things (m/s). Quick enough to be going on with. */
export const WORN_MAX = 17;

/**
 * The handbrake (Space at the wheel). It locks the back wheels: held with the wheel turned, the tail comes
 * round while the car goes on sliding the way it was going. Let go and the tyres bite: the way it is going
 * swings back to the way it points, at the cost of speed. A tap swings it out, a long pull turns it right round.
 */
const HAND_FROM = 4;
/** How hard the locked wheels slow it, and what sliding sideways costs on top (m/s²). */
const HAND_BRAKE = 6.5;
const SCRUB = 6;
/** How fast the tail comes round at full lock and speed (radians/s), and the speed (m/s) that takes. */
const SWING = 3.6;
const SWING_AT = 11;
/** How fast the tyres find their grip again (1/s), and the slide too small to be one (radians). */
const GRIP = 3.4;
/** The same on a wet road (see `mess.ts`), and how much further the wheel brings it round there. */
const WET_GRIP = 0.9;
const SPUN = 1.35;
const NO_SLIDE = 0.02;

/** A point in the car's frame, in world space. */
export function carPoint(car: Pick<Vehicle, 'pos' | 'yaw'>, local: { x: number; z: number }, y = 0): Vec3 {
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  return { x: car.pos.x + local.x * c + local.z * s, y, z: car.pos.z - local.x * s + local.z * c };
}

/** Where whoever has this seat is; up on a hill with the car, if it has driven onto one. */
const seatSpot = (world: World, car: Vehicle, seat: number): Vec3 =>
  carPoint(car, seatsIn(car)[seat]!, carOnGround(world.level, car.pos, car.yaw).y - pitDrop(car.pit));

export function newCar(id: string, pos: Vec3, yaw = 0, police = true): Vehicle {
  return {
    id,
    pos: { ...pos },
    yaw,
    speed: 0,
    steer: 0,
    lights: false,
    siren: false,
    seats: SEATS.map(() => -1),
    police,
  };
}

/** The yaw an officer has when looking out of the windshield (officers look along -sin, -cos). */
export function seatYaw(car: Vehicle): number {
  return car.yaw + Math.PI;
}

/** The car's footprint as a box around it (bigger than the car when it is turned). */
export function carBounds(car: Vehicle, pad = 0): Aabb2 {
  const s = Math.abs(Math.sin(car.yaw));
  const c = Math.abs(Math.cos(car.yaw));
  const half = car.half ?? CAR_HALF;
  const hx = half.x * c + half.z * s + pad;
  const hz = half.x * s + half.z * c + pad;
  return { minX: car.pos.x - hx, maxX: car.pos.x + hx, minZ: car.pos.z - hz, maxZ: car.pos.z + hz };
}

/** Three circles down the car's length (more for something as long as a fire engine), for collisions. */
function circles(car: Vehicle): Vec3[] {
  if (car.half && car.half.z > CAR_HALF.z + 0.3) {
    const end = car.half.z - R;
    return [-1, -0.5, 0, 0.5, 1].map((k) => carPoint(car, { x: 0, z: k * end }));
  }
  return [-1.45, 0, 1.45].map((z) => carPoint(car, { x: 0, z }));
}
const R = 1.0;

/** True when the car, where it is now, would touch a wall, another car or the map edge. */
export function carBlocked(world: World, car: Vehicle): boolean {
  return hits(world, car);
}

function hits(world: World, car: Vehicle): boolean {
  const b = world.level.bounds;
  const solids = levelGeometry(world.level).solids;
  for (const p of circles(car)) {
    if (p.x - R < b.minX || p.x + R > b.maxX || p.z - R < b.minZ || p.z + R > b.maxZ) return true;
    for (const s of solidsNearPoint(solids, p.x, p.z, R)) {
      const dx = p.x - Math.max(s.minX, Math.min(p.x, s.maxX));
      const dz = p.z - Math.max(s.minZ, Math.min(p.z, s.maxZ));
      if (dx * dx + dz * dz < R * R) return true;
    }
    for (const other of world.cars) {
      // Ambient cars ghost through each other at crossings rather than locking up.
      if (other === car || (car.ai && other.ai)) continue;
      for (const q of circles(other)) if (Math.hypot(p.x - q.x, p.z - q.z) < R * 2) return true;
    }
  }
  return false;
}

/** A standing person's radius against a car. */
const PERSON_R = 0.35;

/** Everyone on their feet outside a car: suspects, bystanders, pedestrians and officers. */
function peopleOnFoot(world: World): Vec3[] {
  const out: Vec3[] = [];
  for (const d of [world.driver, ...world.extras])
    if (d.state !== 'in_car' && d.state !== 'prone' && d.state !== 'down' && !d.ragdoll) out.push(d.pos);
  for (const c of world.civilians) if (c.state !== 'gone' && c.state !== 'down') out.push(c.pos);
  for (const k of world.walkers) if (!k.down && !offStreet(k)) out.push(k.pos);
  for (const o of world.officers) if (o.alive && !o.seated) out.push(o.pos);
  return out;
}

/** Metres of clear road before someone on foot, the way the car is heading (`dir` 1 forward, -1 back). */
export function clearOfPeople(world: World, car: Vehicle, dir: 1 | -1): number {
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  let clear = Infinity;
  const half = car.half ?? CAR_HALF;
  // The police dog counts as one of them, for as long as there is any helping him.
  const k = world.k9;
  const dog = k && k.phase !== 'waiting' && k.phase !== 'gone' && k.dog.mode !== 'dead' ? [k.dog.pos] : [];
  for (const p of [...peopleOnFoot(world), ...dog]) {
    const dx = p.x - car.pos.x;
    const dz = p.z - car.pos.z;
    const ahead = (dx * s + dz * c) * dir;
    if (ahead < 0 || Math.abs(dx * c - dz * s) > half.x + PERSON_R + 0.2) continue;
    clear = Math.min(clear, Math.max(0, ahead - half.z - PERSON_R));
  }
  return clear;
}

/** The car officer `oi` sits in, and which seat (or null). */
export function seatOf(world: World, oi: number): { car: Vehicle; seat: number } | null {
  for (const car of world.cars) {
    const seat = car.seats.indexOf(oi);
    if (seat >= 0) return { car, seat };
  }
  return null;
}

function officerIndex(world: World): number {
  return world.officers.indexOf(world.officer);
}

/** The nearest free seat whose door the acting officer stands at, if any. */
export function reachableSeat(world: World): { car: Vehicle; seat: number } | null {
  const o = world.officer;
  if (!o.alive || seatOf(world, officerIndex(world))) return null;
  let best: { car: Vehicle; seat: number; d: number } | null = null;
  for (const car of world.cars)
    if (!car.engine && !car.crewed && car.wreck === undefined)
      doorsOf(car).forEach((door, seat) => {
        if (car.seats[seat]! >= 0 || Math.abs(car.speed) > EXIT_SPEED || car.rail !== undefined) return;
        const p = carPoint(car, door);
        const d = Math.hypot(p.x - o.pos.x, p.z - o.pos.z);
        if (d < DOOR_REACH && (!best || d < best.d)) best = { car, seat, d };
      });
  const b = best as { car: Vehicle; seat: number } | null;
  return b ? { car: b.car, seat: b.seat } : null;
}

/** The use-key (F) hint for cars, or null when F does something else here. */
export function carHint(world: World): string | null {
  const mine = seatOf(world, officerIndex(world));
  if (mine) {
    if (mine.car.pit && mine.seat === 0)
      return `Hold ${mine.car.pit.end > 0 ? 'S  Back it out' : 'W  Pull it out'}   F  Get out`;
    const v = Math.abs(mine.car.speed);
    const slides = mine.seat === 0 && v > HAND_FROM * 2;
    const exit =
      v <= EXIT_SPEED ? 'F  Get out' : `Slow down to get out${slides ? '   Space  Handbrake' : ''}`;
    return mine.seat === 0
      ? `${exit}   L  ${mine.car.lights ? 'Lights off' : 'Lights'}   Hold L  ${mine.car.siren ? 'Siren off' : 'Siren'}`
      : exit;
  }
  const r = reachableSeat(world);
  return r ? (r.seat === 0 ? 'F  Get in (drive)' : 'F  Get in') : null;
}

/** Whoever is in this seat gets out, beside their door. */
export function outOf(world: World, car: Vehicle, seat: number): void {
  const o = world.officers[car.seats[seat]!];
  car.seats[seat] = -1;
  // A foot left on the pedal would go on driving it: an ambulance with nobody at the wheel is its crew's.
  if (seat === 0) delete car.input;
  if (!o) return;
  o.seated = false;
  delete o.perch;
  o.pos = carPoint(car, doorsOf(car)[seat]!);
  o.vel = { x: 0, y: 0, z: 0 };
}

/** Puts the acting officer in a seat, or back out of the car. Returns true if it did either. */
export function useCar(world: World): boolean {
  const oi = officerIndex(world);
  const o = world.officer;
  const mine = seatOf(world, oi);
  if (mine) {
    // A script's drive (`by`) lets them out where it ends, not on a second press of the key.
    if (mine.car.by || Math.abs(mine.car.speed) > EXIT_SPEED) return true;
    outOf(world, mine.car, mine.seat);
    world.events.push({ t: world.t, type: 'carExit', ...(oi > 0 ? { oi } : {}) });
    return true;
  }
  const r = reachableSeat(world);
  if (!r) return false;
  r.car.seats[r.seat] = oi;
  o.seated = true;
  if (isVan(r.car)) o.perch = VAN_PERCH;
  // Sit facing the road, not the door you walked up to (the client turns the camera to match).
  o.yaw = seatYaw(r.car);
  o.crouch = false;
  o.lean = 0;
  world.events.push({ t: world.t, type: 'carEnter', ...(oi > 0 ? { oi } : {}) });
  return true;
}

/** Keeps a seated officer in their seat; the driver's keys drive. L toggles the light bar; holding L toggles the siren. */
export function updateSeated(world: World, input: PlayerInput): boolean {
  const oi = officerIndex(world);
  const mine = seatOf(world, oi);
  if (!mine) return false;
  const o = world.officer;
  if (mine.seat === 0) {
    const car = mine.car;
    car.input = {
      throttle: Math.max(-1, Math.min(1, input.move.z)),
      steer: Math.max(-1, Math.min(1, input.move.x)),
      ...(input.jump ? { handbrake: true } : {}),
    };
    if ((input.flashlightToggle || input.siren) && !car.by) {
      if (input.siren) {
        car.siren = !car.siren;
        if (car.siren) car.lights = true;
      } else if (car.lights) car.lights = car.siren = false;
      else car.lights = true;
      world.events.push({ t: world.t, type: 'carLights', lights: car.lights, siren: car.siren });
    }
  }
  // Either seat can work the radio.
  if (input.carRadio) {
    mine.car.radio = !mine.car.radio;
    world.events.push({ t: world.t, type: 'carRadio', on: mine.car.radio });
  }
  o.yaw = input.yaw;
  o.pitch = Math.max(-1.35, Math.min(1.35, input.pitch));
  if (input.weapon !== undefined) o.weapon = input.weapon;
  o.vel = { x: 0, y: 0, z: 0 };
  o.pos = seatSpot(world, mine.car, mine.seat);
  // Also when they were sat in it as this call began.
  if (isVan(mine.car)) o.perch = VAN_PERCH;
  return true;
}

/** Moves every car one tick from its driver's last input (a car nobody drives rolls to a stop). */
export function updateCars(world: World): void {
  for (const car of world.cars) {
    // The pursuit moves its own cars (see `pursuit.ts`).
    if (car.rail !== undefined) continue;
    if (sliding(world, car)) continue;
    if (car.loading) {
      car.speed = 0;
      continue;
    }
    if (car.pit) {
      stepPit(world, car);
      continue;
    }
    const drv = car.seats[0]!;
    const driving = !!car.ai || byCrew(car) || (drv >= 0 && world.officers[drv]?.alive);
    const { throttle, steer } = driving && car.input ? car.input : { throttle: 0, steer: 0 };
    let v = car.speed;
    const pull = car.ai || byCrew(car) ? AI_ACCEL * (1 - v / MAX_SPEED) : ACCEL * (1 - (v / MAX_SPEED) ** 2);
    if (throttle > 0) v += (v < 0 ? BRAKE : pull) * throttle * DT;
    else if (throttle < 0) v += (v > 0 ? -BRAKE : -REVERSE) * -throttle * DT;
    else v -= Math.sign(v) * Math.min(Math.abs(v), ROLL * DT);
    v -= v * DRAG * DT * (Math.abs(v) / MAX_SPEED);
    // On flat tyres the rims drag it down to walking pace (see `spikes.ts`).
    if (car.flats && Math.abs(v) > FLAT_MAX)
      v -= Math.sign(v) * Math.min(Math.abs(v) - FLAT_MAX, (FLAT_BRAKE + ACCEL) * DT);
    // Beat up badly enough, it won't do its top speed (see `fleet.ts`).
    if ((car.wear ?? 0) >= WEAR_BAD && v > WORN_MAX) v -= Math.min(v - WORN_MAX, (FLAT_BRAKE + ACCEL) * DT);
    // The handbrake: no pull while it is on, and whatever slides sideways scrubs speed off.
    const pulled = !!driving && !car.ai && !!car.input?.handbrake;
    if (pulled) {
      v = Math.min(Math.abs(car.speed), Math.abs(v)) * Math.sign(car.speed);
      v -= Math.sign(v) * Math.min(Math.abs(v), HAND_BRAKE * DT);
    }
    if (car.drift) v -= Math.sign(v) * Math.min(Math.abs(v), Math.abs(Math.sin(car.drift)) * SCRUB * DT);
    // Swung right round it may be sliding backwards faster than it can reverse.
    car.speed = Math.max(car.drift || pulled ? -MAX_SPEED : -MAX_REVERSE, Math.min(MAX_SPEED, v));
    // Steering: right (+x) turns toward -x when facing +z; less lock at speed.
    const lock = MAX_STEER * (1 - 0.55 * Math.min(1, Math.abs(car.speed) / MAX_SPEED));
    car.steer += (-steer * lock - car.steer) * Math.min(1, 8 * DT);
    if (Math.abs(car.speed) < 1e-3) {
      delete car.drift;
      continue;
    }
    const was = { pos: { ...car.pos }, yaw: car.yaw };
    const turn = (car.speed / WHEELBASE) * Math.tan(car.steer) * DT;
    const wet = !car.ai && noGrip(world, car);
    if (pulled || car.drift || wet) swing(car, pulled, turn, car.steer / lock, wet);
    else car.yaw += turn;
    const course = car.yaw + (car.drift ?? 0);
    car.pos.x += Math.sin(course) * car.speed * DT;
    car.pos.z += Math.cos(course) * car.speed * DT;
    if (!car.ai && !byCrew(car) && hits(world, car) && slide(world, car, was)) {
      // Scraped along a wall: kept going (the speed into the wall is gone).
    }
    if (hits(world, car)) {
      delete car.drift;
      const hard = Math.abs(car.speed);
      if (hard > CRASH) {
        world.events.push({
          t: world.t,
          type: 'carCrash',
          speed: Math.abs(car.speed),
          car: car.id,
          at: { ...car.pos },
        });
        wearCar(car, hard);
        const hit = touched(world, car);
        if (hit) {
          dentAt(car, hit.at, hard);
          if (hit.other && hit.other.rail === undefined) dentAt(hit.other, hit.at, hard);
        }
        if (!car.ai && !byCrew(car)) hitBuilding(world, car.pos);
      }
      const hitAt = car.speed;
      if (hard > CRASH) stopThere(world, car, was);
      else {
        car.pos = was.pos;
        car.yaw = was.yaw;
        car.speed = -car.speed * 0.15;
      }
      // A player's car glances off the way a hit corner pushes it, rather than freezing square on.
      if (!car.ai && !byCrew(car)) glance(world, car, hitAt);
      // A player pressing on against a wall for a few seconds is wedged: back on the road (plan W5).
      if (!car.ai && !byCrew(car) && Math.abs(throttle) > 0.3) car.stuck = (car.stuck ?? 0) + DT;
      if ((car.stuck ?? 0) >= UNSTICK_AFTER) unstick(world, car);
    } else if (strikePeople(world, car)) {
      // Only creeping, or they have a wall behind them: people are solid (see `carHit.ts` for the rest).
      car.pos = was.pos;
      car.yaw = was.yaw;
      car.speed = 0;
    } else if (car.stuck && Math.abs(car.speed) > 1) car.stuck = 0;
  }
  // Whoever is inside rides along.
  for (const car of world.cars)
    car.seats.forEach((oi, seat) => {
      const o = oi >= 0 ? world.officers[oi] : undefined;
      if (o) o.pos = seatSpot(world, car, seat);
    });
}

/** From this fast (m/s) running into something is a crash; slower it is a bump. */
const CRASH = 6;
/** How much of its speed a crashed car is thrown back with, and the most of it (m/s): the metal takes the rest. */
const BOUNCE = { share: 0.05, most: 0.6 };

/**
 * A crashed car stops where it touched, not where it was a tick before (up to a metre short of the wall). Halving the last
 * tick's move leaves it within a centimetre or two, and always on the side that is clear.
 */
function stopThere(world: World, car: Vehicle, was: { pos: Vec3; yaw: number }): void {
  const [x, z, turn] = [car.pos.x - was.pos.x, car.pos.z - was.pos.z, car.yaw - was.yaw];
  const at = (k: number) => {
    car.pos = { ...was.pos, x: was.pos.x + x * k, z: was.pos.z + z * k };
    car.yaw = was.yaw + turn * k;
  };
  let clear = 0;
  for (let step = 0.5; step > 0.01; step /= 2) {
    at(clear + step);
    if (!hits(world, car) && !cornerIn(world, car, Math.sign(car.speed))) clear += step;
  }
  at(clear);
  const speed = car.speed;
  // Its corner can have been in already a tick before.
  if (!clear) backOff(world, car, Math.sign(speed), 0.3);
  // Somebody stood between it and the wall.
  if (clear && strikePeople(world, car)) at(0);
  car.speed = -Math.sign(speed) * Math.min(BOUNCE.most, Math.abs(speed) * BOUNCE.share);
}

/**
 * Is a corner of the end it is going toward inside something? The three rings that stand for a car leave its corners out
 * (up to 20 cm when it comes in at an angle), and a crashed car stays where it stopped, for everybody to see.
 */
function cornerIn(world: World, car: Vehicle, way: number): boolean {
  const half = car.half ?? CAR_HALF;
  // (Back along its side too: a corner can be right through a thin wall.)
  return [half.x, -half.x].some((x) =>
    [0, 0.1, 0.2, 0.3].some((back) =>
      pointBlocked(world, car, carPoint(car, { x, z: way * (half.z - back) })),
    ),
  );
}

/** Backs a crashed car off just far enough that no corner is in anything, `most` metres at most; false: no room, it stays. */
function backOff(world: World, car: Vehicle, way: number, most: number): boolean {
  const from = car.pos;
  for (let back = 0; back <= most; back += 0.02) {
    const by = -way * back;
    car.pos = { ...from, x: from.x + Math.sin(car.yaw) * by, z: from.z + Math.cos(car.yaw) * by };
    if (!hits(world, car) && !cornerIn(world, car, way)) return true;
  }
  car.pos = from;
  return false;
}

/** One tick of sliding: `turn` is how far it would have turned on its wheels, `wheel` how far they are over (-1 to 1). */
function swing(car: Vehicle, pulled: boolean, turn: number, wheel: number, wet = false): void {
  let drift = car.drift ?? 0;
  if (pulled && Math.abs(car.speed) > HAND_FROM) {
    const round = wheel * SWING * Math.min(1, Math.abs(car.speed) / SWING_AT) * Math.sign(car.speed) * DT;
    car.yaw += round;
    drift -= round;
  } else {
    // On water or fruit it comes round too far, and goes on the way it was going.
    car.yaw += wet ? turn * SPUN : turn;
    if (wet) drift -= turn * SPUN;
    // More than sideways: it is going backwards now, and the tyres bite that way.
    if (Math.abs(drift) > Math.PI / 2) {
      car.speed = -car.speed;
      drift -= Math.sign(drift) * Math.PI;
    }
    drift *= Math.exp(-(wet ? WET_GRIP : GRIP) * DT);
  }
  drift = Math.atan2(Math.sin(drift), Math.cos(drift));
  if (Math.abs(drift) < NO_SLIDE) delete car.drift;
  else car.drift = drift;
}

/** What the car, where it is now, is touching: the spot, and the other car if it is one. */
function touched(world: World, car: Vehicle): { at: Vec3; other?: Vehicle } | null {
  const b = world.level.bounds;
  const solids = levelGeometry(world.level).solids;
  const rings = circles(car);
  // From the end it is going toward, so a car run flat along a wall is hit at the front.
  if (car.speed > 0) rings.reverse();
  for (const p of rings) {
    for (const s of solidsNearPoint(solids, p.x, p.z, R)) {
      const x = Math.max(s.minX, Math.min(p.x, s.maxX));
      const z = Math.max(s.minZ, Math.min(p.z, s.maxZ));
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < R * R) return { at: { x, y: 0, z } };
    }
    for (const other of world.cars) {
      if (other === car || (car.ai && other.ai)) continue;
      for (const q of circles(other))
        if (Math.hypot(p.x - q.x, p.z - q.z) < R * 2)
          return { at: { x: (p.x + q.x) / 2, y: 0, z: (p.z + q.z) / 2 }, other };
    }
    const x = Math.max(b.minX, Math.min(b.maxX, p.x + Math.sign(p.x) * R));
    if (Math.abs(p.x - x) < R - 0.001) return { at: { x, y: 0, z: p.z } };
    const z = Math.max(b.minZ, Math.min(b.maxZ, p.z + Math.sign(p.z) * R));
    if (Math.abs(p.z - z) < R - 0.001) return { at: { x: p.x, y: 0, z } };
  }
  return null;
}

/** Below this share of its speed along the wall, a hit is head-on: the car stops (about 70 degrees). */
const SLIDE_MIN = 0.35;
/** How much of the gap to the wall's line the car turns each tick while it scrapes along. */
const SLIDE_ALIGN = 0.3;
/** Speed into the wall (m/s) from which a scrape leaves a dent. */
const SCRAPE = 6;

/**
 * A glancing hit: instead of stopping dead, the car keeps the part of its move along the wall
 * (walls are boxes on the x/z axes), loses the part going into it, and swings toward the wall's line.
 * Returns false (nothing changed) for a head-on hit or when no slide is clear.
 */
function slide(world: World, car: Vehicle, was: { pos: Vec3; yaw: number }): boolean {
  const dx = car.pos.x - was.pos.x;
  const dz = car.pos.z - was.pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return false;
  const tried = { pos: { ...car.pos }, yaw: car.yaw };
  const spot = touched(world, car)?.at;
  // The bigger part of the move first: that is the way along the wall.
  const tries =
    Math.abs(dx) >= Math.abs(dz)
      ? [
          { x: dx, z: 0 },
          { x: 0, z: dz },
        ]
      : [
          { x: 0, z: dz },
          { x: dx, z: 0 },
        ];
  for (const m of tries) {
    const share = Math.hypot(m.x, m.z) / len;
    if (share < SLIDE_MIN) continue;
    for (const yaw of [tried.yaw, was.yaw]) {
      car.pos = { ...was.pos, x: was.pos.x + m.x, z: was.pos.z + m.z };
      car.yaw = yaw;
      if (hits(world, car)) continue;
      // Went into it hard before it slid off: that side has a dent now.
      const into = Math.abs(car.speed) * Math.sqrt(Math.max(0, 1 - share * share));
      if (into > SCRAPE && spot) dentAt(car, spot, into);
      car.speed *= share;
      // Sliding: it goes on along the wall, whichever way it is pointing.
      if (car.drift) {
        const way = Math.atan2(m.x, m.z) + (car.speed < 0 ? Math.PI : 0) - car.yaw;
        car.drift = Math.atan2(Math.sin(way), Math.cos(way));
        return true;
      }
      // Swing the car toward the wall's line (either end of it, whichever is nearer its heading).
      const line = m.x !== 0 ? Math.PI / 2 : 0;
      const turn = wrapHalf(line - car.yaw);
      car.yaw += turn * SLIDE_ALIGN;
      if (hits(world, car)) car.yaw -= turn * SLIDE_ALIGN;
      return true;
    }
  }
  car.pos = tried.pos;
  car.yaw = tried.yaw;
  return false;
}

/** The most a head-on hit turns the car (radians), reached at 15 m/s. */
const GLANCE_MAX = 0.14;
/** The most a crashed car backs off from the wall to make that turn (m). */
const GLANCE_ROOM = 0.16;

/**
 * Head-on hit: if one front (or rear, when reversing) corner is in the wall and the other is
 * clear, the car turns away from the hit corner, a little more the harder it hit. Deterministic,
 * so co-op agrees; never turns the car into something.
 */
function glance(world: World, car: Vehicle, speed: number): void {
  // Every few centimetres on the way: a building's wall is only 12 cm thick since they can be entered,
  // and one look 25 cm ahead went straight through it.
  const half = car.half ?? CAR_HALF;
  const blocked = (x: number) =>
    [0.05, 0.1, 0.15, 0.2, 0.25].some((ahead) =>
      pointBlocked(world, car, carPoint(car, { x, z: Math.sign(speed) * (half.z + ahead) })),
    );
  const left = blocked(half.x);
  const right = blocked(-half.x);
  if (left === right) return;
  // Hit on the left (+x) corner going forward: swing the nose right (yaw down), and the mirror.
  const turn = (left ? -1 : 1) * Math.sign(speed) * GLANCE_MAX * Math.min(1, Math.abs(speed) / 15);
  car.yaw += turn;
  if (Math.abs(speed) <= CRASH) {
    if (hits(world, car)) car.yaw -= turn;
    return;
  }
  // The hit corner needs a little room to come round.
  if (!backOff(world, car, Math.sign(speed), GLANCE_ROOM)) car.yaw -= turn;
}

/** True when a point is inside a wall or another car's footprint, or off the map. */
function pointBlocked(world: World, car: Vehicle, p: Vec3): boolean {
  const b = world.level.bounds;
  if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ) return true;
  for (const s of levelGeometry(world.level).solids)
    if (p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ) return true;
  for (const other of world.cars) {
    if (other === car) continue;
    const s = Math.sin(other.yaw);
    const c = Math.cos(other.yaw);
    const dx = p.x - other.pos.x;
    const dz = p.z - other.pos.z;
    const half = other.half ?? CAR_HALF;
    if (Math.abs(dx * c - dz * s) < half.x && Math.abs(dx * s + dz * c) < half.z) return true;
  }
  return false;
}

/** An angle folded into (-pi/2, pi/2]: the turn to a line, which has two ends. */
function wrapHalf(a: number): number {
  return a - Math.PI * Math.round(a / Math.PI);
}

/** Seconds of driving into a wall before the car is put back on the road. */
export const UNSTICK_AFTER = 4;

/** Puts a wedged car on the nearest clear stretch of road, pointing along it, stopped. */
export function unstick(world: World, car: Vehicle): boolean {
  car.stuck = 0;
  const spots: { pos: Vec3; yaw: number; d: number }[] = [];
  for (const s of world.level.surfaces ?? []) {
    if (s.kind !== 'road') continue;
    const a = s.area;
    const alongX = a.maxX - a.minX > a.maxZ - a.minZ;
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    const x = alongX ? Math.max(a.minX + 3, Math.min(a.maxX - 3, car.pos.x)) : cx;
    const z = alongX ? cz : Math.max(a.minZ + 3, Math.min(a.maxZ - 3, car.pos.z));
    // Keep roughly the way it was pointing.
    const base = alongX ? Math.PI / 2 : 0;
    const yaw = Math.cos(car.yaw - base) >= 0 ? base : base + Math.PI;
    spots.push({ pos: { x, y: car.pos.y, z }, yaw, d: Math.hypot(x - car.pos.x, z - car.pos.z) });
  }
  spots.sort((p, q) => p.d - q.d);
  const was = { pos: { ...car.pos }, yaw: car.yaw };
  for (const sp of spots) {
    if (inWorks(world.roadwork, sp.pos, 3)) continue;
    car.pos = { ...sp.pos };
    car.yaw = sp.yaw;
    if (!hits(world, car)) {
      car.speed = 0;
      car.steer = 0;
      return true;
    }
  }
  car.pos = was.pos;
  car.yaw = was.yaw;
  return false;
}

/** Pushes a walker out of every car (cars are solid to people on foot). */
export function collideCars(world: World, p: Vec3, r: number): void {
  roundStands(world, p, r);
  for (const car of world.cars) {
    // Work in the car's frame, where its footprint is an axis-aligned box.
    const s = Math.sin(car.yaw);
    const c = Math.cos(car.yaw);
    const dx = p.x - car.pos.x;
    const dz = p.z - car.pos.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const half = car.half ?? CAR_HALF;
    const nx = Math.max(-half.x, Math.min(lx, half.x));
    const nz = Math.max(-half.z, Math.min(lz, half.z));
    let ox = lx - nx;
    let oz = lz - nz;
    const d = Math.hypot(ox, oz);
    if (d >= r) continue;
    if (d > 1e-6) {
      ox = nx + (ox / d) * r;
      oz = nz + (oz / d) * r;
    } else {
      // Inside: out through the nearest side.
      const toX = half.x - Math.abs(lx);
      const toZ = half.z - Math.abs(lz);
      ox = toX < toZ ? Math.sign(lx || 1) * (half.x + r) : lx;
      oz = toX < toZ ? lz : Math.sign(lz || 1) * (half.z + r);
    }
    p.x = car.pos.x + ox * c + oz * s;
    p.z = car.pos.z - ox * s + oz * c;
  }
  keepOffWorks(world, p, r);
}
