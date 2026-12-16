import { dist2d, type Vec3 } from '@ci/shared';
import { K9_HINT, makeBrain, type Brain } from './brain';
import { radio } from './mission';
import { pointAt } from './points';
import { createRng } from './rng';
import { rollFinds } from './search';
import { isStop } from './stop';
import { DT, type World } from './types';

/**
 * The K9 unit (playtest, Dec 10: "with certain missions, a K9 can be involved depending on the stop").
 * On about a third of traffic stops a handler and his dog walk up a while into the stop, the dog
 * sniffs round the stopped car, then sits by the driver's door (an alert: there are drugs on him) or
 * walks off (clear). The alert agrees with the pat-down, because both read the same seeded roll.
 * Chosen from the seed with its own dice, so it never moves the call's main random stream.
 */

export type K9Mode = 'stand' | 'walk' | 'sniff' | 'sit' | 'bark';
export type K9Phase = 'waiting' | 'approach' | 'sniff' | 'result' | 'leaving' | 'gone';

export type K9Unit = {
  phase: K9Phase;
  /** When it arrives (seconds into the call). */
  at: number;
  since: number;
  dog: { pos: Vec3; yaw: number; mode: K9Mode };
  handler: { pos: Vec3; yaw: number };
  /** The way the dog is walking, corner by corner. */
  path: Vec3[];
  /** Where it came from (and goes back to). */
  home: Vec3;
  /** Drugs on the driver: the dog will alert. */
  hit: boolean;
  /** Plan 16 N1: traits and a short memory. */
  brain?: Brain;
};

/** Share of traffic stops that get a dog. */
export const K9_CHANCE = 0.35;
const ARRIVE_S = 30;
const TROT = 2.6;
const SNIFF = 1.1;
const RING_M = 2.9;
export const K9_NAME = 'K9 Unit 9';
const DOGS = ['Brisket', 'Sergeant Biscuit', 'Lawsuit', 'Probable Cause', 'Chief'];

/** The dog's name for this call (the same for every player). */
export const dogName = (world: World): string => DOGS[(world.seed >>> 3) % DOGS.length]!;

/** Decides once, on the first tick, whether this stop gets a dog. `?k9=1` forces it (tests, previews). */
export function planK9(world: World, force = false): void {
  if (world.k9 !== undefined || !isStop(world)) return;
  const roll = createRng((world.seed ^ 0x9d09) >>> 0).next();
  if (!force && roll >= K9_CHANCE) {
    world.k9 = null;
    return;
  }
  const car = pointAt(world, 'suspectCar');
  const patrol = pointAt(world, 'patrolCar') ?? pointAt(world, 'playerStart');
  if (!car || !patrol) {
    world.k9 = null;
    return;
  }
  // They walk up from behind the patrol car, well back from it.
  const away = { x: patrol.x - car.x, z: patrol.z - car.z };
  const len = Math.hypot(away.x, away.z) || 1;
  const home = { x: patrol.x + (away.x / len) * 9, y: 0, z: patrol.z + (away.z / len) * 9 };
  world.k9 = {
    phase: 'waiting',
    at: force ? 1 : ARRIVE_S,
    since: 0,
    dog: { pos: { ...home }, yaw: 0, mode: 'stand' },
    handler: { pos: { x: home.x + 0.8, y: 0, z: home.z }, yaw: 0 },
    path: [],
    home,
    hit: rollFinds(world, false).some((f) => f.kind === 'drugs'),
    brain: makeBrain(world.seed, 'k9', K9_HINT),
  };
}

function ring(world: World): Vec3[] {
  const car = pointAt(world, 'suspectCar')!;
  const out: Vec3[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    out.push({ x: car.x + Math.sin(a) * RING_M, y: 0, z: car.z + Math.cos(a) * RING_M * 1.3 });
  }
  return out;
}

function step(world: World, speed: number): boolean {
  const k = world.k9!;
  const next = k.path[0];
  if (!next) return true;
  const p = k.dog.pos;
  const dx = next.x - p.x;
  const dz = next.z - p.z;
  const d = Math.hypot(dx, dz);
  const s = speed * DT;
  if (d > 1e-6) k.dog.yaw = Math.atan2(dx, dz);
  if (d <= s) {
    p.x = next.x;
    p.z = next.z;
    k.path.shift();
  } else {
    p.x += (dx / d) * s;
    p.z += (dz / d) * s;
  }
  return k.path.length === 0;
}

/** The handler keeps a lead's length behind the dog. */
function heel(world: World): void {
  const k = world.k9!;
  const h = k.handler;
  const d = dist2d(h.pos, k.dog.pos);
  if (d > 1.6) {
    const t = Math.min(1, (d - 1.6) / d);
    h.pos.x += (k.dog.pos.x - h.pos.x) * t;
    h.pos.z += (k.dog.pos.z - h.pos.z) * t;
  }
  h.yaw = Math.atan2(k.dog.pos.x - h.pos.x, k.dog.pos.z - h.pos.z);
}

function setPhase(world: World, phase: K9Phase): void {
  world.k9!.phase = phase;
  world.k9!.since = world.t;
}

export function updateK9(world: World): void {
  const k = world.k9;
  if (!k || k.phase === 'gone') return;
  switch (k.phase) {
    case 'waiting':
      if (world.t < k.at) return;
      // A call that is already over (or a suspect who has gone) doesn't need a dog.
      if (world.mission.ended || world.driver.escaped) return setPhase(world, 'gone');
      radio(world, `${K9_NAME} on scene. ${dogName(world)} is going to have a sniff round the vehicle.`);
      world.events.push({ t: world.t, type: 'k9', result: 'arrived' });
      k.path = [ring(world)[0]!];
      setPhase(world, 'approach');
      k.dog.mode = 'walk';
      break;
    case 'approach':
      if (step(world, TROT)) {
        k.path = ring(world).slice(1);
        k.dog.mode = 'sniff';
        setPhase(world, 'sniff');
      }
      break;
    case 'sniff':
      if (step(world, SNIFF)) {
        const door = pointAt(world, 'driverDoor') ?? k.dog.pos;
        k.dog.pos = {
          x: door.x + (k.dog.pos.x - door.x) * 0.2,
          y: 0,
          z: door.z + (k.dog.pos.z - door.z) * 0.2,
        };
        k.dog.mode = k.hit ? 'sit' : 'stand';
        world.events.push({ t: world.t, type: 'k9', result: k.hit ? 'alert' : 'clear' });
        radio(
          world,
          k.hit
            ? `${K9_NAME}: positive alert on the driver's side. ${dogName(world)} says that's probable cause.`
            : `${K9_NAME}: nothing. ${dogName(world)} would like it noted he is still a good boy.`,
        );
        setPhase(world, 'result');
      }
      break;
    case 'result':
      if (world.t - k.since > 10) {
        k.path = [{ ...k.home }];
        k.dog.mode = 'walk';
        setPhase(world, 'leaving');
      }
      break;
    case 'leaving':
      if (step(world, TROT * 0.8)) setPhase(world, 'gone');
      break;
  }
  heel(world);
}
