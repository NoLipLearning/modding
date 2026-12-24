import { carOnGround, heightAt, type Box, type Vec3 } from '@ci/shared';
import { P, SUBSTEPS, TICK, type Ragdoll } from './ragdoll/body';
import { carSolid, type CarSolid } from './ragdoll/carSolid';
import { applyImpulse, cartwheel, pushBody } from './ragdoll/forces';
import { geometryNow } from './stopCar';
import type { Vehicle, World } from './types';

/** Limp bodies and cars: which cars a body can touch, and what happens to it on one (see `carHit.ts`). */

/** They wait this long after they have come off a car before they try to get up. */
export const OFF_CAR_S = 1.2;
/** Touching a car now, or a moment ago. */
export const onCar = (rd: Ragdoll): boolean => (rd.onCar ?? 99) < 5;

const near = (rd: Ragdoll, x: number, z: number, r: number): boolean =>
  Math.hypot(rd.pos[P.pelvis * 3]! - x, rd.pos[P.pelvis * 3 + 2]! - z) < r;

/** Where a car stands: on a grassy hill it is up on the slope. */
const stands = (world: World, car: Vehicle): Vec3 => ({
  ...car.pos,
  y: car.pos.y + carOnGround(world.level, car.pos, car.yaw).y,
});

/** What a limp body can run into: the level, and the cars in their own shape instead of as boxes. */
export function limpAmong(world: World, rd: Ragdoll): { colliders: readonly Box[]; cars: CarSolid[] } {
  const { colliders } = geometryNow(world);
  const close = world.cars.filter((c) => near(rd, c.pos.x, c.pos.z, (c.half?.z ?? 2.4) + 3));
  if (!close.length) return { colliders, cars: [] };
  const same = (b: Box) =>
    b.tag === 'car' && close.some((c) => Math.hypot(c.pos.x - b.center.x, c.pos.z - b.center.z) < 0.6);
  return {
    colliders: colliders.some(same) ? colliders.filter((b) => !same(b)) : colliders,
    cars: close.map((c) => carSolid({ ...c, pos: stands(world, c) })),
  };
}

const H = TICK / SUBSTEPS;
/** A car's nose this far up (radians) is pointing up a hill. */
const UPHILL = 0.1;
/** A thump this hard (m/s) against the metal is heard, and not more often than this (s). */
const LOUD = 3;
const AGAIN = 0.35;
/** The windshield throws them on: this share of the speed they hit it with goes into the air. */
const VAULT = 0.35;
/** How often a hard one is flung right off the car. */
const FLUNG = 0.4;

/** One tick, before the bodies move: woken by a car that is coming, run over, thrown on, or slid off. */
export function limpNearCars(world: World, id: string, rd: Ragdoll, dead: boolean): void {
  const thump = rd.thump ?? 0;
  delete rd.thump;
  // Pushing up onto their knees against a bumper is no crash: it used to fling them back down, over and over.
  if (thump > LOUD && !(rd.drive && !rd.tased) && world.t - (world.thumps?.[id] ?? -9) > AGAIN) {
    (world.thumps ??= {})[id] = world.t;
    const at = (k: number) => Math.round(rd.pos[P.pelvis * 3 + k]! * 100) / 100;
    world.events.push({
      t: world.t,
      type: 'carThump',
      who: id,
      speed: Math.round(thump * 10) / 10,
      at: { x: at(0), y: at(1), z: at(2) },
      ...(dead ? { dead } : {}),
    });
    // Off the glass and up: mostly a hop, and now and then right off the car, turning over as they go.
    if (at(1) - heightAt(world.level, at(0), at(2)) > 0.8) {
      const rng = world.rngFx;
      const big = thump > 4.5 && rng.next() < FLUNG;
      const up = big ? Math.min(6, thump * 0.75) : Math.min(3.6, thump * VAULT) * rng.range(0.3, 1.2);
      pushBody(rd, { x: rng.range(-0.25, 0.25), y: 1, z: rng.range(-0.25, 0.25) }, up);
      const turn = rng.range(0, Math.PI * 2);
      if (big) cartwheel(rd, Math.sin(turn), Math.cos(turn), rng.range(4, 8));
    }
  }
  for (const car of world.cars) {
    const fast = Math.abs(car.speed);
    if (!near(rd, car.pos.x, car.pos.z, (car.half?.z ?? 2.4) + 1.2)) continue;
    if (rd.sleeping && fast > 0.2) {
      rd.sleeping = false;
      rd.calmTime = 0;
    }
    const s = Math.sin(car.yaw);
    const c = Math.cos(car.yaw);
    const dx = rd.pos[P.pelvis * 3]! - car.pos.x;
    const dz = rd.pos[P.pelvis * 3 + 2]! - car.pos.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const half = car.half ?? { x: 0.95, z: 2.4 };
    const y = rd.pos[P.pelvis * 3 + 1]! - stands(world, car).y;
    // Hung over the edge, hips past the nose, is still on it: let go there, they stayed draped for half a minute.
    const edge = y > 0.6 && onCar(rd) ? 0.9 : 0.3;
    if (Math.abs(lx) > half.x + edge || Math.abs(lz) > half.z + edge) continue;
    if (y > 0.6) {
      // Lying on a car that has stopped: they slither off it, over the nose if they are on the hood
      // (off its side when it points up a hill: that way they were pushed into the slope and stuck there).
      if (fast > 2.5 || !onCar(rd) || rd.sleeping) continue;
      const nose = lz > 1 && carOnGround(world.level, car.pos, car.yaw).nose < UPHILL;
      const way = nose ? 1 : Math.sign(lx) || 1;
      // Hooked on something, it takes more and more to get them loose.
      rd.draped = (rd.draped ?? 0) + TICK;
      const go = (5 + 10 * Math.max(0, rd.draped - 1)) * TICK * H;
      for (let o = 0; o < rd.pos.length; o += 3) {
        rd.prev[o]! -= (nose ? s : c * way) * go;
        rd.prev[o + 2]! -= (nose ? c : -s * way) * go;
      }
    } else if (y < 0.3 && fast > 1.5 && world.rngFx.next() < 0.3) {
      // Run over where they lie: every wheel gives them a thump.
      const i = world.rngFx.pick([P.head, P.pelvis, P.kneeL, P.kneeR, P.handL, P.handR]);
      applyImpulse(
        rd,
        i,
        { x: s * car.speed * 0.1, y: 1, z: c * car.speed * 0.1 },
        Math.min(3, 1 + fast * 0.2),
      );
    }
  }
}
