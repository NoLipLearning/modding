import { stealDonut } from './townJokes';
import { dist2d, type Vec3, type Zone } from '@ci/shared';
import { getsUp } from './bleed';
import { FALLS, HANDLER, dropPerson, hitAgain, type Blow, type Weapon } from './bodies';
import { K9_HINT, makeBrain, type Brain } from './brain';
import { officerSay, radio } from './mission';
import { isCrisis, updateCalm, type K9Calm } from './k9Calm';
import { updateBolt, type K9Bolt } from './k9Bolt';
import { roundPeople, type K9Round } from './k9Round';
import { updateHurt, type K9Down, type K9Outcry } from './k9Hurt';
import { updateChase } from './k9Chase';
import { dropFind, updateFind, type K9Find } from './k9Find';
import { dropTrack, updateTrack, type K9Track } from './k9Track';
import { findPath, walkable } from './nav';
import { pointAt } from './points';
import { createRng } from './rng';
import { rollFinds } from './search';
import { isStop } from './stop';
import { mainSuspect } from './suspects';
import { DT, type World } from './types';
import { solidsNearPoint } from './colliderGrid';
import { collide } from './player';
import { geometryNow } from './stopCar';
import { collideCars } from './vehicle';
import { wayTo } from './emsCrew';

/**
 * The K9 unit (playtest, Dec 10: "with certain missions, a K9 can be involved depending on the stop").
 * On about a third of traffic stops a handler and his dog walk up a while into the stop, the dog
 * sniffs round the stopped car, then sits by the driver's door (an alert: there are drugs on him) or
 * walks off (clear). The alert agrees with the pat-down, because both read the same seeded roll.
 * Chosen from the seed with its own dice, so it never moves the call's main random stream.
 */

export type K9Mode =
  | 'stand'
  | 'walk'
  | 'sniff'
  | 'sit'
  | 'bark'
  | 'pet'
  | 'play'
  | 'tug'
  | 'lean'
  | 'drool'
  | 'shake'
  | 'low'
  | 'down'
  | 'dead';
export type K9Phase = 'waiting' | 'approach' | 'sniff' | 'result' | 'leaving' | 'gone';

export type K9Unit = {
  phase: K9Phase;
  /** When it arrives (seconds into the call). */
  at: number;
  since: number;
  dog: { pos: Vec3; yaw: number; mode: K9Mode };
  /** `way`: the way round, while there is a wall between him and the dog. */
  handler: { pos: Vec3; yaw: number; down?: boolean; way?: { at: number; path: Vec3[] } };
  /** The way the dog is walking, corner by corner. */
  path: Vec3[];
  /** Where it came from (and goes back to). */
  home: Vec3;
  /** Being petted until then, and by whom (officer index). */
  petUntil?: number;
  petBy?: number;
  /** How many times he has been petted on this call. */
  pets?: number;
  /** After a runner (k9Chase.ts): which suspect, since when, and when he got him (-1: still running). */
  chase?: { who: number; at: number; pathAt: number; caught: number };
  /** When he first saw somebody run, and how often an officer has sent him. */
  sawRun?: number;
  sent?: number;
  /** He gave up on a chase: his handler won't start another. */
  tired?: true;
  /** Sitting with somebody frightened (k9Calm.ts), and everybody he has done that for. */
  calm?: K9Calm;
  calmed?: string[];
  /** An officer radioed for him (k9Find.ts), and he is on his way to them. */
  asked?: true;
  toOfficer?: true;
  /** What he is nosing out (k9Find.ts), what he has found already, and when he next looks for a way there. */
  find?: K9Find;
  found?: string[];
  pathAt?: number;
  /** Hiding from gunfire (k9Bolt.ts), how many of `world.events` he has listened to, and whether people have booed a near miss. */
  bolt?: K9Bolt;
  heard?: number;
  booed?: true;
  /** Shot, or run down (k9Hurt.ts). `down`: he can't be asked for anything until it is over. */
  hp?: number;
  lame?: number;
  down?: K9Down;
  outcry?: K9Outcry;
  /** Following somebody who hid (k9Track.ts), and the ones he could not get to. */
  track?: K9Track;
  tracked?: number[];
  /** The donut (townJokes.ts): out since `at`, when he got it and which way he went with it, and whether his handler has owned up. */
  donut?: { at: number; took?: { at: number; x: number; z: number }; said?: true };
  /** Drugs on the driver: the dog will alert. */
  hit: boolean;
  /** Going round somebody who stands in his way (k9Round.ts). */
  round?: K9Round;
  /** Plan 16 N1: traits and a short memory. */
  brain?: Brain;
};

/** Share of traffic stops that get a dog. */
export const K9_CHANCE = 0.35;
const ARRIVE_S = 30;
export const TROT = 2.6;
export const SNIFF = 1.1;
const RING_M = 2.9;
export const K9_NAME = 'K9 Unit 9';
/** One dog, one name, every time (Eric's K9 plan, Dec 23). */
export const DOG_NAME = 'Sergeant Biscuit';
/** How close you stand to pet him, how long it lasts, and how long before he will have more (seconds). */
const PET_M = 1.7;
const PET_CLOSE_M = 0.88;
const PET_S = 3;
const PET_AGAIN_S = 2;
/** How long he waits about after his sniff before he goes home. */
const STAY_S = 20;
/** Called out on purpose, he stays longer. */
const STAY_ASKED_S = 60;
/** No drugs, but now and then there is food in the car: he drools at it, and his handler owns up to it. */
export const FOOD_CHANCE = 0.25;
export const FOOD_LINES = [
  "K9 Unit 9: that's not an alert. That's a cheeseburger.",
  "K9 Unit 9: no drugs. There's food in there and he knows it.",
  'K9 Unit 9: negative. Ignore the drool. He smells fries.',
];
/** Said while petting him, in turn. */
export const PET_LINES = [
  "Hey, buddy. Yeah. Who's a good boy.",
  "You're the only one here doing any work, you know that?",
  'Okay. Okay. Not the mouth.',
  "Don't tell the others I like you.",
];

/**
 * Decides once, on the first tick, whether this stop gets a dog. `?k9=1` forces it (tests, previews);
 * `opts.k9` false keeps him away (a shift that has had him already, a first shift). Never on a Real Call.
 */
export function planK9(world: World, force = false): void {
  if (world.k9 !== undefined) return;
  if (!(isStop(world) || isCrisis(world)) || world.opts.k9 === false || (world.incident.real && !force)) {
    world.k9 = null;
    return;
  }
  const roll = createRng((world.seed ^ 0x9d09) >>> 0).next();
  if (!force && roll >= K9_CHANCE) {
    world.k9 = null;
    return;
  }
  const car = isCrisis(world) ? mainSuspect(world).pos : pointAt(world, 'suspectCar');
  const patrol = pointAt(world, 'patrolCar') ?? pointAt(world, 'playerStart');
  if (!car || !patrol) {
    world.k9 = null;
    return;
  }
  // They walk up from behind the patrol car, well back from it.
  const away = { x: patrol.x - car.x, z: patrol.z - car.z };
  const len = Math.hypot(away.x, away.z) || 1;
  const home = { x: patrol.x + (away.x / len) * 9, y: 0, z: patrol.z + (away.z / len) * 9 };
  world.k9 = k9Unit(world, force ? 1 : ARRIVE_S, home);
}

/** The dog and his handler, due at `at`, getting out at `home`. */
export function k9Unit(world: World, at: number, home: Vec3): K9Unit {
  return {
    phase: 'waiting',
    at,
    since: 0,
    dog: { pos: { ...home }, yaw: 0, mode: 'stand' },
    handler: { pos: { x: home.x + 0.8, y: 0, z: home.z }, yaw: 0 },
    path: [],
    home,
    hit: !isCrisis(world) && rollFinds(world, false).some((f) => f.kind === 'drugs'),
    brain: makeBrain(world.seed, 'k9', K9_HINT),
  };
}

/** Once round the stopped car. */
export function ring(world: World): Vec3[] {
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
    clearOfThings(world, p, DOG_R);
  } else {
    const was = { x: p.x, z: p.z };
    p.x += (dx / d) * s;
    p.z += (dz / d) * s;
    clearOfThings(world, p, DOG_R);
    // Brushing along a car or a wall he keeps his pace, rather than drag himself round its corner.
    const [mx, mz] = [p.x - was.x, p.z - was.z];
    const went = Math.hypot(mx, mz);
    if (went > s * 0.3 && went < s * 0.98) {
      p.x += (mx / went) * (s - went);
      p.z += (mz / went) * (s - went);
      clearOfThings(world, p, DOG_R);
    }
    // That spot is up against something: this is as near as he gets, and on to the next.
    if (
      d < 1 &&
      d - Math.hypot(next.x - p.x, next.z - p.z) < s * 0.1 &&
      Math.hypot(p.x - was.x, p.z - was.z) < s * 0.3
    )
      k.path.shift();
  }
  return k.path.length === 0;
}

/** How much room the dog and his handler take up (m). */
const DOG_R = 0.2;
const HANDLER_R = 0.32;
/** Out of the cars and the walls (Eric, Dec 24: the two of them walked through the police car). */
function clearOfThings(world: World, p: Vec3, r: number): void {
  collide(p, r, solidsNearPoint(geometryNow(world).solids, p.x, p.z, r + 0.2), world.level.bounds);
  collideCars(world, p, r);
}

/** The same for the dog and for his handler, for whoever else moves them. */
export const dogClear = (world: World, p: Vec3): void => clearOfThings(world, p, DOG_R);
export const handlerClear = (world: World, p: Vec3): void => clearOfThings(world, p, HANDLER_R);

/** The next spot on the handler's way round whatever is between him and the dog, if anything is. */
function wayRound(world: World): Vec3 | undefined {
  const { dog, handler: h } = world.k9!;
  if (walkable(world.level, h.pos, dog.pos)) {
    delete h.way;
    return undefined;
  }
  if (!h.way || world.t - h.way.at > 0.5)
    h.way = { at: world.t, path: findPath(world.level, h.pos, dog.pos) ?? [] };
  const { path } = h.way;
  while (path.length && dist2d(path[0]!, h.pos) < 0.1) path.shift();
  return path[0];
}

/** The handler keeps a lead's length behind the dog. */
function heel(world: World): void {
  const k = world.k9!;
  const h = k.handler;
  if (h.down) return;
  follow(world);
  const { pos } = h;
  const near = dist2d(pos, k.dog.pos);
  // The dog comes back past him: he takes a step back rather than stand in him.
  if (near < BESIDE && near > 0.01) {
    const s = Math.min(BESIDE - near, 2 * DT) / near;
    pos.x += (pos.x - k.dog.pos.x) * s;
    pos.z += (pos.z - k.dog.pos.z) * s;
  }
  clearOfThings(world, pos, HANDLER_R);
}
const BESIDE = 0.6;
function follow(world: World): void {
  const k = world.k9!;
  const h = k.handler;
  const d = dist2d(h.pos, k.dog.pos);
  if (d > 1.6) {
    // Left behind by a chase or a hug, he walks to catch up.
    const next = wayRound(world);
    const to = next ?? k.dog.pos;
    const t = Math.min(1, Math.min(d - 1.6, 4.5 * DT) / (next ? dist2d(to, h.pos) : d));
    const x = h.pos.x + (to.x - h.pos.x) * t;
    const z = h.pos.z + (to.z - h.pos.z) * t;
    // He gives the dog more lead rather than walk into the stopped car.
    const car = pointAt(world, 'suspectCar');
    const inCar = car && ((x - car.x) / RING_M) ** 2 + ((z - car.z) / (RING_M * 1.3)) ** 2 < 0.62;
    if (!inCar) {
      if (next) h.yaw = Math.atan2(x - h.pos.x, z - h.pos.z);
      h.pos.x = x;
      h.pos.z = z;
      if (next) return;
    }
  }
  h.yaw = Math.atan2(k.dog.pos.x - h.pos.x, k.dog.pos.z - h.pos.z);
}

/** True when this officer can pet him right now: he is done working, close by, in front of them, and nobody is a danger. */
export function canPet(world: World): boolean {
  const k = world.k9;
  const o = world.officer;
  if (
    !k ||
    isCrisis(world) ||
    k.down ||
    k.bolt ||
    k.chase ||
    k.calm ||
    k.find ||
    k.track ||
    (k.phase !== 'result' && k.phase !== 'leaving') ||
    !o.alive ||
    o.down ||
    o.seated
  )
    return false;
  if (world.t < (k.petUntil ?? -99) + PET_AGAIN_S || dist2d(o.pos, k.dog.pos) > PET_M) return false;
  const d = dist2d(o.pos, k.dog.pos) || 1;
  const facing = (-Math.sin(o.yaw) * (k.dog.pos.x - o.pos.x) - Math.cos(o.yaw) * (k.dog.pos.z - o.pos.z)) / d;
  if (facing < 0.4) return false;
  return ![world.driver, ...world.extras].some(
    (d) => d.gunOut || d.knifeOut || d.state === 'armed' || d.state === 'flee' || d.state === 'struggling',
  );
}

export function petDog(world: World): void {
  const k = world.k9!;
  k.petUntil = world.t + PET_S;
  k.petBy = world.officers.indexOf(world.officer);
  k.pets = (k.pets ?? 0) + 1;
  k.dog.mode = 'pet';
  world.events.push({ t: world.t, type: 'k9', result: 'pet' });
  officerSay(world, PET_LINES[((world.seed >>> 3) + k.pets) % PET_LINES.length]!);
}

/** Holds everything while he is petted: he turns to whoever is doing it. True while it lasts. */
function beingPetted(world: World): boolean {
  const k = world.k9!;
  if (k.petUntil === undefined || k.dog.mode !== 'pet') return false;
  if (world.t < k.petUntil) {
    const o = world.officers[k.petBy ?? 0];
    if (o) {
      k.dog.yaw = Math.atan2(o.pos.x - k.dog.pos.x, o.pos.z - k.dog.pos.z);
      // He comes in under the hand.
      if (dist2d(o.pos, k.dog.pos) > PET_CLOSE_M) {
        k.dog.pos.x += Math.sin(k.dog.yaw) * SNIFF * DT;
        k.dog.pos.z += Math.cos(k.dog.yaw) * SNIFF * DT;
      }
    }
    k.since += DT;
    return true;
  }
  // After a pet he is off duty: a play bow if he is staying, or on his way.
  k.dog.mode = k.phase === 'leaving' ? 'walk' : 'play';
  return false;
}

/** His handler is on the ground: he comes to them and sits there, whatever he was doing. */
function stayWith(world: World): void {
  const { dog, handler } = world.k9!;
  const d = dist2d(dog.pos, handler.pos);
  dog.yaw = Math.atan2(handler.pos.x - dog.pos.x, handler.pos.z - dog.pos.z);
  if (d <= 0.9) {
    dog.mode = 'sit';
    return;
  }
  dog.mode = 'walk';
  const s = Math.min(d - 0.8, TROT * DT);
  dog.pos.x += Math.sin(dog.yaw) * s;
  dog.pos.z += Math.cos(dog.yaw) * s;
}

const HANDLER_SHOT = [
  'You shot me? The DOG has a better record than you.',
  'Officer down! By officer! The dog saw everything!',
];

const HANDLER_RUN_OVER = [
  'You hit me with the CAR? The dog is not even allowed to drive and he is better at it.',
  'I got run over. By us. The dog is laughing.',
];

/** Friendly fire on the handler: they go down as a limp body, like anybody else. */
export function shootHandler(
  world: World,
  zone: Zone,
  dmg: number,
  by: 'officer' | 'driver',
  weapon: Weapon,
  blow?: Blow,
): void {
  const h = world.k9?.handler;
  if (!h) return;
  const dead = weapon === 'car' ? !!blow?.dead : dmg >= 60;
  if (h.down) return hitAgain(world, HANDLER, zone, weapon, { blow, by, dead });
  dropPerson(world, HANDLER, FALLS[weapon], {
    zone,
    blow,
    dead,
    up: getsUp(world, HANDLER, zone, weapon, dead, blow),
  });
  h.down = true;
  world.events.push({ t: world.t, type: 'civilianHit', id: HANDLER, zone, dead, by, weapon });
  const lines = weapon === 'car' ? HANDLER_RUN_OVER : HANDLER_SHOT;
  if (!dead) radio(world, `${K9_NAME}: ${lines[world.seed % lines.length]!}`);
}

function setPhase(world: World, phase: K9Phase): void {
  world.k9!.phase = phase;
  world.k9!.since = world.t;
}

export function updateK9(world: World): void {
  const k = world.k9;
  if (!k || k.phase === 'gone') return;
  const was = { ...k.dog.pos };
  visit(world, k);
  roundPeople(world, was, (p) => clearOfThings(world, p, DOG_R));
}

/** Whichever of his jobs is the one that counts just now. */
function visit(world: World, k: K9Unit): void {
  const donut = k.donut;
  delete k.donut;
  if (updateHurt(world)) return heel(world);
  if (updateBolt(world)) return heel(world);
  if (updateChase(world)) {
    delete k.calm;
    dropTrack(world);
    dropFind(world);
    return;
  }
  if (k.handler.down) return stayWith(world);
  if (beingPetted(world)) return heel(world);
  if (updateTrack(world)) return heel(world);
  if (!k.find && updateCalm(world)) return;
  if (updateFind(world)) return heel(world);
  // Nobody needs him for anything: back to the donut.
  if (donut) k.donut = donut;
  if (stealDonut(world)) return k.donut?.took ? undefined : heel(world);
  switch (k.phase) {
    case 'waiting':
      if (world.t < k.at) return;
      // A call that is already over (or a suspect who has gone) doesn't need a dog.
      if (world.mission.ended || world.driver.escaped) return setPhase(world, 'gone');
      radio(world, `${K9_NAME} on scene. ${DOG_NAME} is gonna take a walk around the car.`);
      world.events.push({ t: world.t, type: 'k9', result: 'arrived' });
      k.path = wayTo(world, k.dog.pos, ring(world)[0]!);
      setPhase(world, 'approach');
      k.dog.mode = 'walk';
      break;
    case 'approach':
      if (step(world, TROT)) {
        const last = ring(world).at(-1)!;
        const door = pointAt(world, 'driverDoor') ?? last;
        // Round the car, then in to the driver's door on his own feet.
        k.path = [
          ...ring(world).slice(1),
          { x: door.x + (last.x - door.x) * 0.2, y: 0, z: door.z + (last.z - door.z) * 0.2 },
        ];
        k.dog.mode = 'sniff';
        setPhase(world, 'sniff');
      }
      break;
    case 'sniff':
      // Done with the ring, he goes in to the door a little quicker than he sniffs.
      if (step(world, k.path.length > 1 ? SNIFF : SNIFF * 1.4)) {
        const dice = createRng((world.seed ^ 0xf00d) >>> 0);
        const food = !k.hit && dice.next() < FOOD_CHANCE;
        k.dog.mode = k.hit ? 'sit' : food ? 'drool' : 'stand';
        const car = pointAt(world, 'suspectCar');
        if (food && car) k.dog.yaw = Math.atan2(car.x - k.dog.pos.x, car.z - k.dog.pos.z);
        world.events.push({ t: world.t, type: 'k9', result: k.hit ? 'alert' : 'clear' });
        radio(
          world,
          k.hit
            ? `${K9_NAME}: positive alert on the driver's side. ${DOG_NAME} says that's probable cause.`
            : food
              ? dice.pick(FOOD_LINES)
              : `${K9_NAME}: nothing. ${DOG_NAME} would like it noted he is still a good boy.`,
        );
        setPhase(world, 'result');
      }
      break;
    case 'result':
      if (world.t - k.since > (k.asked ? STAY_ASKED_S : STAY_S)) {
        k.path = findPath(world.level, k.dog.pos, k.home) ?? [{ ...k.home }];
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
