import type { AnimalPart, Vec3 } from '@ci/shared';
import { heightAt } from '@ci/shared';
import { wallsOver } from './animalRoom';
import { partKind, type Stance } from './animalShape';
import { carThrow, toss } from './animalToss';
import { solidsNearPoint } from './colliderGrid';
import { boo, booLine, dropAll, startBolt } from './k9Bolt';
import { isCrisis } from './k9Calm';
import type { K9Mode } from './k9';
import { radio } from './mission';
import { collide } from './player';
import { geometryNow } from './stopCar';
import { DT, type World } from './types';
import { CAR_HALF } from './vehicle';
import type { HurtBy } from './critters';

/**
 * The K9 can be hit like anybody else (Eric, Dec 23): the head, the body, the tail or any leg, by an
 * officer, a suspect or a car. A leg or a graze drops him for a moment, then he limps off to the police
 * car. The head, or enough of the rest, and he stays down. Nobody loses points for it: the handler, the
 * people watching and the department have opinions instead. Next shift he is back at work.
 */
export type K9Down = {
  at: number;
  /** Gets up again then; missing when he doesn't. */
  until?: number;
  vx: number;
  vz: number;
  /** Off the ground, and how fast that is changing. */
  y?: number;
  vy?: number;
  /** Nothing went into him: he shakes himself off before he goes. */
  shake?: true;
};
/** What is still to be said about it, and who among the people watching says it. */
export type K9Outcry = { at: number; dead: boolean; told?: true; asked?: true; booer?: string; leave?: true };

export const K9_TAG = 'k9';
/** As big as he is drawn (`dogView.ts`: 1.3 times a model of 0.86). */
export const DOG_SIZE = 1.118;
/** What is left of his run on three legs (m/s). */
export const K9_LAME = 2.6;
const FULL = 100;
/** Out of a hundred, by what and where. */
const DAMAGE: Record<HurtBy, Record<'head' | 'body' | 'leg' | 'tail', number>> = {
  gun: { head: 100, body: 55, leg: 25, tail: 12 },
  rifle: { head: 100, body: 100, leg: 45, tail: 15 },
  shotgun: { head: 34, body: 22, leg: 9, tail: 5 },
  beanbag: { head: 25, body: 15, leg: 10, tail: 5 },
  taser: { head: 0, body: 0, leg: 0, tail: 0 },
  punch: { head: 5, body: 5, leg: 5, tail: 5 },
  car: { head: 45, body: 45, leg: 45, tail: 45 },
};
const DOWN_S: Record<HurtBy, number> = {
  gun: 1.1,
  rifle: 1.4,
  shotgun: 1.4,
  beanbag: 1.8,
  taser: 3,
  punch: 0.8,
  car: 2.2,
};
/** How hard he is thrown (m/s): he weighs five raccoons. */
const THROW: Record<HurtBy, number> = {
  gun: 2.4,
  rifle: 4,
  shotgun: 5,
  beanbag: 4,
  taser: 0.2,
  punch: 1,
  car: 0,
};
/** And up, as a share of that. A car: see `carThrow`. */
const LIFT = 0.4;
/** Off a car and on the ground: this long before he gets up. */
const OFF_CAR_S = 0.8;
const ROUNDS: readonly HurtBy[] = ['gun', 'rifle', 'shotgun'];
/** Up on his feet and shaking himself, like out of a pond. */
const SHAKE_S = 1.5;
/** A car this fast is the end of him. */
const CAR_KILLS = 9;
const CAR_HITS = 3;
/** The handler, the people watching, and then the department (seconds after). */
const TOLD_S = 0.9;
const BOO_S = 2;
const LEAVE_S = 9;

export const DOG_DOWN_RADIO = [
  "K9 Unit 9: my dog's been shot! I need a vet out here, right now!",
  'K9 Unit 9: Biscuit is down! Who shot my dog? Who shot my dog?!',
];
export const DOG_RUN_OVER_RADIO = 'K9 Unit 9: somebody just hit my dog with a car! It was one of ours!';
export const DOG_HURT_RADIO = [
  "K9 Unit 9: hey! Hey! That's my dog! Quit shooting my dog!",
  "K9 Unit 9: he's hit, he's walking. Everybody stop shooting for a second!",
];
/** The K9 has rank, so he gets what everybody with rank gets. */
export const DOG_LEAVE_RADIO = 'All units, Sergeant Biscuit is now on paid leave. With pay.';
export const DOG_SHOT_BOOS = [
  'You shot the dog! Oh my God, you shot the dog!',
  'The dog?! What did the dog do?!',
  "Boo! He didn't even do anything! He's a dog!",
];

const SITS: readonly K9Mode[] = ['sit', 'pet', 'lean', 'bark', 'low'];
export const dogStance = (m: K9Mode): Exclude<Stance, 'up'> =>
  m === 'down' || m === 'dead' ? 'down' : SITS.includes(m) ? 'sit' : 'stand';

export function hurtDog(
  world: World,
  by: HurtBy,
  part: AnimalPart,
  dir: Vec3,
  p?: Vec3,
  from: 'officer' | 'driver' = 'officer',
  dmg = DAMAGE[by][partKind(part)],
  /** How fast the car was going. */
  speed = 9,
): void {
  const k = world.k9;
  if (!k || k.phase === 'waiting' || k.phase === 'gone') return;
  const pos = k.dog.pos;
  const body = !!k.down && k.down.until === undefined;
  // Beanbags and the taser flatten him. They never finish him off.
  const mild = by === 'beanbag' || by === 'taser' || by === 'punch';
  if (!body) k.hp = Math.max(mild ? 1 : 0, (k.hp ?? FULL) - dmg);
  const dead = !body && k.hp! <= 0;
  const oi = Math.max(0, world.officers.indexOf(world.officer));
  world.events.push({
    t: world.t,
    type: 'k9Hit',
    by,
    from,
    dead,
    part,
    p: p ?? { x: pos.x, y: heightAt(world.level, pos.x, pos.z) + 0.35, z: pos.z },
    dir: { x: dir.x, y: dir.y, z: dir.z },
    ...(body ? { body: true as const } : {}),
    ...(from === 'officer' && oi > 0 ? { oi } : {}),
  });
  const thrown = by === 'car' ? carThrow(speed, 0.65) : { push: THROW[by], up: LIFT * THROW[by] };
  const push = thrown.push * (body ? 0.5 : 1);
  const vy = thrown.up * (body ? 0.5 : 1);
  // The rest of the same shotgun shell adds nothing to the throw.
  const same = k.down?.at === world.t;
  const vx = same ? k.down!.vx : dir.x * push;
  const vz = same ? k.down!.vz : dir.z * push;
  if (body) {
    Object.assign(k.down!, { vx, vz, ...(same ? {} : { vy }) });
    return;
  }
  dropAll(world);
  k.path = [];
  // Nobody says he was nearly shot any more.
  k.booed = true;
  if (partKind(part) === 'leg' && !mild) k.lame = Math.min(2, (k.lame ?? 0) + 1);
  k.down = {
    at: world.t,
    vx,
    vz,
    y: k.down?.y ?? 0,
    vy: same ? k.down!.vy : vy,
    ...(dead ? {} : { until: world.t + DOWN_S[by] }),
    ...(ROUNDS.includes(by) ? {} : { shake: true as const }),
  };
  k.dog.mode = dead ? 'dead' : 'down';
  if (dead) {
    delete k.bolt;
    k.phase = 'result';
  }
  // A punch: he picks himself up. Nobody has to be told to stop shooting.
  if (by === 'punch') return;
  if (!k.outcry || (dead && !k.outcry.dead)) k.outcry = { at: world.t, dead };
  if (by === 'car') k.outcry.asked = true;
}

/** A car going at some speed, over the top of him. Only one a player drives can kill him, or is the officer's doing. */
function runOver(world: World): void {
  const k = world.k9!;
  if (k.down) return;
  for (const car of world.cars) {
    const v = Math.abs(car.speed);
    if (v < CAR_HITS) continue;
    const s = Math.sin(car.yaw);
    const c = Math.cos(car.yaw);
    const dx = k.dog.pos.x - car.pos.x;
    const dz = k.dog.pos.z - car.pos.z;
    const half = car.half ?? CAR_HALF;
    if (Math.abs(dx * c - dz * s) > half.x + 0.1 || Math.abs(dx * s + dz * c) > half.z + 0.2) continue;
    const way = Math.sign(car.speed);
    const dir = { x: s * way, y: 0.3, z: c * way };
    const at = world.officers[car.seats[0] ?? -1];
    if (at && !at.ai && !car.by)
      return hurtDog(world, 'car', 'body', dir, undefined, 'officer', v > CAR_KILLS ? FULL : undefined, v);
    // The ambulance, the fire engine, the backup: off their bumper he goes, they hit the brakes, he gets up.
    const out = half.z + 0.3 - (dx * s + dz * c) * way;
    k.dog.pos.x += dir.x * out;
    k.dog.pos.z += dir.z * out;
    hurtDog(world, 'car', 'body', dir, undefined, 'driver', Math.min(DAMAGE.car.body, (k.hp ?? FULL) - 1), v);
    car.speed *= 0.1;
    return;
  }
}

/** What people have to say about it, each in turn, whether he is up again by then or not. */
function outcry(world: World): void {
  const k = world.k9!;
  const o = k.outcry!;
  const age = world.t - o.at;
  if (!o.told && age >= TOLD_S) {
    o.told = true;
    // Somebody who has been shot himself has other things to say.
    if (k.handler.down) return;
    const lines = o.dead ? DOG_DOWN_RADIO : DOG_HURT_RADIO;
    radio(
      world,
      o.asked && !isCrisis(world) ? DOG_RUN_OVER_RADIO : lines[(world.seed >>> 4) % lines.length]!,
    );
    // Beside the man at the pond nobody says a word more about it.
    if (isCrisis(world)) o.leave = true;
  }
  if (isCrisis(world)) return;
  if (age >= BOO_S && age < BOO_S + DT * 1.5) o.booer = boo(world);
  if (o.booer && booLine(world, o.booer, o.asked ? DOG_SHOT_BOOS.slice(1) : DOG_SHOT_BOOS)) delete o.booer;
  if (o.dead && !o.leave && age >= LEAVE_S) {
    o.leave = true;
    radio(world, DOG_LEAVE_RADIO);
  }
}

/** True while he is on the ground (his visit waits, for good when he doesn't get up). */
export function updateHurt(world: World): boolean {
  const k = world.k9!;
  if (k.phase === 'waiting' || k.phase === 'gone') return false;
  runOver(world);
  if (k.outcry) outcry(world);
  const d = k.down;
  if (!d) return false;
  if (d.vx || d.vz || d.vy || d.y) {
    const p = k.dog.pos;
    const b = { x: p.x, y: d.y ?? 0, z: p.z, vx: d.vx, vy: d.vy ?? 0, vz: d.vz };
    const on = toss(world, b);
    Object.assign(p, { x: b.x, z: b.z });
    Object.assign(d, { vx: b.vx, vz: b.vz, y: b.y, vy: b.vy });
    const up = b.y > 0.05 ? b.y : 0;
    collide(
      p,
      0.3,
      up ? wallsOver(world, p, up) : solidsNearPoint(geometryNow(world).solids, p.x, p.z, 1),
      world.level.bounds,
    );
    // He finds his feet once he is off the car.
    if (on && d.until !== undefined) d.until = Math.max(d.until, world.t + OFF_CAR_S);
  }
  if (d.until === undefined || world.t < d.until) return true;
  if (d.shake && world.t < d.until + SHAKE_S) {
    k.dog.mode = 'shake';
    return true;
  }
  delete k.down;
  k.dog.mode = 'walk';
  // Off to the car, and away from whoever did it.
  startBolt(world, { x: k.dog.pos.x - Math.sin(k.dog.yaw), y: 0, z: k.dog.pos.z - Math.cos(k.dog.yaw) });
  return false;
}
