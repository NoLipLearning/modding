import type { Level, Vec3 } from '@ci/shared';
import { medicSay } from './emsCare';
import { dogClear, handlerClear } from './k9';
import { radio } from './mission';
import { scenePlaying } from './scene';
import { DT, type World } from './types';

/**
 * Small jokes around town (Eric, Dec 25). Each one is told once a shift at most (`world.told`, which goes
 * from the patrol to the calls and back) and none of them holds up a call.
 */
const once = (world: World, joke: string): boolean => {
  if (world.told?.includes(joke)) return false;
  (world.told ??= []).push(joke);
  return true;
};

export const TOWN_HALL_LINE = 'Twelve, the mayor says you hit his building. He was in it.';
/** How far from its walls the middle of a car can be when the car is up against it. */
const AGAINST = 3.2;
const CALLS_AFTER = 1.6;

/** One of our cars hit something hard at `at`: was it Town Hall? The mayor's office rings a moment later. */
export function hitBuilding(world: World, at: { x: number; z: number }): void {
  const hall = world.level.buildings?.find((b) => b.sign === 'TOWN HALL')?.area;
  if (!hall || world.pursuit) return;
  if (at.x < hall.minX - AGAINST || at.x > hall.maxX + AGAINST) return;
  if (at.z < hall.minZ - AGAINST || at.z > hall.maxZ + AGAINST) return;
  if (once(world, 'townHall')) world.mayorCallsAt = world.t + CALLS_AFTER;
}

export function updateTownJokes(world: World): void {
  if (world.mayorCallsAt === undefined || world.t < world.mayorCallsAt) return;
  delete world.mayorCallsAt;
  radio(world, TOWN_HALL_LINE);
}

/** What the medic with the clipboard makes of a car with this many wheels on the road, or left across it. */
export const PARKING_LINES: Record<0 | 1 | 2 | 3 | 'across', readonly [string, string]> = {
  0: ["None of that's on the road.", "I'm writing down parked."],
  1: ['One wheel on the road this time.', "I'm writing down four."],
  2: ['Two wheels on the road this time.', "I'm writing down four."],
  3: ['Three wheels. You were so close.', "I'm writing down four."],
  across: ["That's the whole street you're parked in.", "I'm writing down half."],
};

/** Half the wheelbase and half the track of a patrol car (m). */
const AXLE = 1.35;
const TRACK = 0.8;

/** What there is to say about how a car stands, if anything. */
export function parking(
  level: Level,
  car: { pos: { x: number; z: number }; yaw: number },
): keyof typeof PARKING_LINES | null {
  const roads = (level.surfaces ?? []).filter((s) => s.kind === 'road').map((s) => s.area);
  if (!roads.length) return null;
  const paved = [...roads, ...(level.lots ?? []).map((l) => l.area)];
  const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  let on = 0;
  for (const f of [AXLE, -AXLE])
    for (const r of [TRACK, -TRACK]) {
      const x = car.pos.x + s * f + c * r;
      const z = car.pos.z + c * f - s * r;
      if (paved.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ)) on++;
    }
  if (on < 4) return on as 0 | 1 | 2 | 3;
  const here = roads.filter(
    (a) => car.pos.x > a.minX && car.pos.x < a.maxX && car.pos.z > a.minZ && car.pos.z < a.maxZ,
  );
  if (here.length !== 1) return null;
  // Square across the one road it stands in.
  const long = here[0]!.maxX - here[0]!.minX > here[0]!.maxZ - here[0]!.minZ;
  return Math.abs(long ? c : s) > 0.8 ? 'across' : null;
}

/** The medic who has nothing to do but write looks at how you parked. Only about a car you drove here yourself. */
export function judgeParking(world: World): void {
  if (!world.drove || scenePlaying(world) || !world.officers.some((o) => o.alive && !o.seated)) return;
  const car = world.cars.find((c) => !c.ai && c.rail === undefined && !c.seats.some((s) => s >= 0));
  const seen = car && parking(world.level, car);
  if (seen === undefined || seen === null || !once(world, 'parking')) return;
  for (const line of PARKING_LINES[seen]) medicSay(world, line);
}

export const DONUT_LINE = 'K9 Unit 9: I had a donut.';
/**
 * Seconds: how long after his sniff the donut comes out, how long he only looks at it, how long he has to
 * get to it, and after he has it how long he trots, when his handler owns up, and when it is gone.
 */
const DONUT = { out: 3, looks: 1.6, tries: 6.5, trot: 1.3, says: 1.8, gone: 6 };

/** He takes it from here (m between the middle of him and of his handler). */
const REACH = 0.68;

/** One step that way, or along whatever car or wall is there. False when there is no going on. */
function creep(world: World, p: Vec3, x: number, z: number, speed: number, clear = dogClear): boolean {
  for (const [dx, dz] of [
    [x, z],
    [0, z],
    [x, 0],
  ] as const) {
    if (Math.hypot(dx, dz) < 0.3) continue;
    const go = { x: p.x + dx * speed * DT, y: 0, z: p.z + dz * speed * DT };
    const stood = { ...go };
    clear(world, stood);
    if (Math.hypot(stood.x - go.x, stood.z - go.z) > 0.005) continue;
    p.x = go.x;
    p.z = go.z;
    return true;
  }
  return false;
}

/**
 * The dog's work is done and there was nothing in the car, so his handler gets out a donut. Biscuit has
 * been waiting for that all day. Runs only while nothing else wants him.
 */
export function stealDonut(world: World): boolean {
  const k = world.k9!;
  if (k.phase !== 'result' || k.hit || k.handler.down) {
    delete k.donut;
    return false;
  }
  const { dog, handler } = k;
  const t = world.t - k.since;
  if (!k.donut) {
    if (t < DONUT.out || t > DONUT.out + 4 || dog.mode === 'drool' || !once(world, 'donut')) return false;
    k.donut = { at: world.t };
  }
  if (!k.donut.took) {
    const u = world.t - k.donut.at;
    const dx = handler.pos.x - dog.pos.x;
    const dz = handler.pos.z - dog.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    dog.yaw = Math.atan2(dx, dz);
    if (u < DONUT.looks) dog.mode = 'sit';
    else if (d > REACH) {
      dog.mode = creep(world, dog.pos, dx / d, dz / d, 1.2) ? 'walk' : 'stand';
      // He holds it out, the fool.
      creep(world, handler.pos, -dx / d, -dz / d, 0.7, handlerClear);
    } else {
      // Off with it, the way he has the most room: back where they came from.
      const [hx, hz] = [k.home.x - dog.pos.x, k.home.z - dog.pos.z];
      const l = Math.hypot(hx, hz) || 1;
      k.donut.took = { at: world.t, x: hx / l, z: hz / l };
    }
    // Something is in between them. No donut, no line.
    if (u < DONUT.tries) return true;
  }
  const { took } = k.donut;
  const u = took ? world.t - took.at : DONUT.gone;
  if (!took || u >= DONUT.gone) {
    delete k.donut;
    dog.mode = 'sit';
    return false;
  }
  if (u < DONUT.trot) {
    dog.yaw = Math.atan2(took.x, took.z);
    dog.mode = creep(world, dog.pos, took.x, took.z, 1.9) ? 'walk' : 'stand';
  } else dog.mode = 'play';
  if (u >= DONUT.says && !k.donut.said) {
    k.donut.said = true;
    radio(world, DONUT_LINE);
  }
  return true;
}
