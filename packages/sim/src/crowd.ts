import { levelGeometry, wrapAngle } from '@ci/shared';
import { createRng, type Rng } from './rng';
import { collide } from './player';
import { DT, type Walker, type World } from './types';

/**
 * Plan 16 N5: bystanders on the patrol map react to noise. A gunshot (or a taser) makes people
 * within earshot duck, run from it, freeze, or stand off and film on a phone, then calm down and
 * go back to their walk. Cars nearby speed away. Pose and movement only: nothing is said, and
 * nobody here reads traits or personality.
 *
 * Randomness comes from this file's own stream (`world.crowd.rng`, a plain number so snapshots and
 * co-op twins carry it), never `world.rng`, so nothing else in a run shifts.
 */

/** How far a gunshot and a taser are noticed (m). */
export const SHOT_RANGE = 30;
export const TASE_RANGE = 14;
/** Most walkers reacting at once (frame rate, and a crowd you can read). */
export const REACT_CAP = 12;
/** Word travels this fast (m/s) plus a short personal pause, so a crowd reacts in a ripple. */
const WORD_SPEED = 60;
/** A phone-filmer stays at least this far from the shooter (m); nearer than this they run. */
export const FILM_MIN = 8;
/** Cars this close to a shot (m) put their foot down for a while. */
const CAR_RANGE = 35;
export const CAR_SCARE_SPEED = 1.7;

export type Reaction = {
  /** What they are doing once `delay` has run out. */
  mode: 'duck' | 'flee' | 'freeze' | 'film';
  /** Seconds before they notice (they carry on walking meanwhile). */
  delay: number;
  /** Seconds left in this mode. */
  t: number;
  /** After a duck: seconds they will then run for. */
  then: number;
  /** Running speed (m/s). */
  speed: number;
  /** Running round something in the way: heading turned by this many radians, and ticks stuck. */
  bend?: number;
  stuck?: number;
  /** Where the noise came from. */
  from: { x: number; z: number };
};

export type CrowdState = {
  /** State of the crowd's own random stream (`createRng`). */
  rng: number;
  /** How many of `world.events` have been looked at. */
  at: number;
};

const SEED_MIX = 0xc20d1d;

/** The pose name the picture should use for a walker right now (undefined: walk or run as normal). */
export function crowdPose(w: Walker): 'kneel' | 'handsUp' | 'holdPhone' | undefined {
  const r = w.react;
  if (!r || r.delay > 0 || w.down) return undefined;
  return r.mode === 'duck'
    ? 'kneel'
    : r.mode === 'freeze'
      ? 'handsUp'
      : r.mode === 'film'
        ? 'holdPhone'
        : undefined;
}

/** Looks at the events since last tick and starts reactions. Cheap on a quiet tick. */
export function noteNoise(world: World): void {
  const events = world.events;
  const from = world.crowd?.at ?? 0;
  if (from >= events.length) return;
  const rng = createRng(world.crowd?.rng ?? (world.seed ^ SEED_MIX) >>> 0);
  for (let i = from; i < events.length; i++) {
    const e = events[i]!;
    if (e.type === 'shot') hear(world, rng, e.from, SHOT_RANGE, true);
    else if (e.type === 'taser') hear(world, rng, e.a, TASE_RANGE, false);
  }
  world.crowd = { rng: rng.state(), at: events.length };
}

function hear(world: World, rng: Rng, at: { x: number; z: number }, range: number, loud: boolean): void {
  const near: { w: Walker; d: number }[] = [];
  for (const w of world.walkers) {
    if (w.down) continue;
    const d = Math.hypot(w.pos.x - at.x, w.pos.z - at.z);
    if (d <= range) near.push({ w, d });
  }
  near.sort((a, b) => a.d - b.d);
  let busy = world.walkers.filter((w) => w.react && !w.down).length;
  for (const { w, d } of near) {
    const r = w.react;
    if (r) {
      // Already reacting: a second bang spooks a filmer or a frozen person into running.
      r.from = { x: at.x, z: at.z };
      if (loud && (r.mode === 'film' || r.mode === 'freeze')) {
        r.mode = 'flee';
        r.t = 4 + rng.next() * 3;
        r.delay = Math.max(r.delay, 0);
      } else if (r.mode === 'flee') r.t = Math.max(r.t, 3);
      continue;
    }
    if (busy >= REACT_CAP) break;
    busy++;
    const roll = rng.next();
    const pause = rng.next() * 0.5;
    const dur = rng.next();
    const flee = 4 + rng.next() * 3;
    const speed = 3.4 + rng.next() * 1.0;
    let mode: Reaction['mode'];
    if (d < 6) mode = roll < 0.4 ? 'duck' : 'flee';
    else if (!loud) mode = roll < 0.5 ? 'freeze' : roll < 0.75 || d <= FILM_MIN ? 'flee' : 'film';
    else
      mode =
        roll < 0.3 ? 'duck' : roll < 0.6 ? 'flee' : roll < 0.78 ? 'freeze' : d > FILM_MIN ? 'film' : 'flee';
    const t =
      mode === 'duck'
        ? 1.2 + dur
        : mode === 'freeze'
          ? 2.5 + dur * 2.5
          : mode === 'film'
            ? 6 + dur * 4
            : flee;
    w.react = { mode, delay: d / WORD_SPEED + pause, t, then: flee, speed, from: { x: at.x, z: at.z } };
    delete w.waitT;
    delete w.pose;
  }
  if (!loud) return;
  for (const c of world.cars) {
    const ai = c.ai;
    if (!ai || ai.mode !== 'drive') continue;
    if (Math.hypot(c.pos.x - at.x, c.pos.z - at.z) > CAR_RANGE) continue;
    ai.scareT = 6 + rng.next() * 3;
  }
}

/**
 * One tick for a reacting walker. Returns true when they have taken over this tick (the normal
 * walk must not move them); false when they are not reacting, have not noticed yet, or have calmed.
 */
export function reactStep(world: World, w: Walker): boolean {
  const r = w.react;
  if (!r) return false;
  if (w.down) {
    delete w.react;
    return false;
  }
  if (r.delay > 0) {
    r.delay -= DT;
    return false;
  }
  r.t -= DT;
  if (r.t <= 0) {
    if (r.mode === 'duck') {
      r.mode = 'flee';
      r.t = r.then;
    } else {
      // Calmed down: back to the walk.
      delete w.react;
      return false;
    }
  }
  if (r.mode === 'flee') {
    let dx = w.pos.x - r.from.x;
    let dz = w.pos.z - r.from.z;
    const d = Math.hypot(dx, dz);
    // Standing on the spot of the noise: pick the way the walker already faces.
    if (d < 0.01) {
      dx = Math.sin(w.yaw);
      dz = Math.cos(w.yaw);
    } else {
      dx /= d;
      dz /= d;
    }
    if (r.bend) {
      const c = Math.cos(r.bend);
      const sn = Math.sin(r.bend);
      [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
    }
    const x0 = w.pos.x;
    const z0 = w.pos.z;
    w.pos.x += dx * r.speed * DT;
    w.pos.z += dz * r.speed * DT;
    const { solids } = levelGeometry(world.level);
    collide(w.pos, 0.35, solids, world.level.bounds);
    // A wall in the way: after a moment, turn off to one side (the same way every run) and keep going.
    if (Math.hypot(w.pos.x - x0, w.pos.z - z0) < r.speed * DT * 0.5) {
      r.stuck = (r.stuck ?? 0) + 1;
      if (r.stuck >= 6) {
        r.stuck = 0;
        r.bend = r.bend ? -r.bend : Math.floor(w.pos.x * 7 + w.pos.z * 13) & 1 ? 1.3 : -1.3;
      }
    } else r.stuck = 0;
    w.yaw = wrapAngle(w.yaw + wrapAngle(Math.atan2(dx, dz) - w.yaw) * Math.min(1, 10 * DT));
    w.phase += DT * 11;
  } else if (r.mode === 'film') {
    // Face the trouble and hold the phone up.
    const to = Math.atan2(r.from.x - w.pos.x, r.from.z - w.pos.z);
    w.yaw = wrapAngle(w.yaw + wrapAngle(to - w.yaw) * Math.min(1, 6 * DT));
  }
  return true;
}
