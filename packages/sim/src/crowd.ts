import { collideDoors } from './doors';
import { openDoors } from './walk';
import { levelGeometry, wrapAngle, type SimEvent } from '@ci/shared';
import { createRng, type Rng } from './rng';
import { collide } from './player';
import { postsHear } from './residents';
import { DT, type Walker, type World } from './types';

/**
 * Plan 16 N5: bystanders on the patrol map react to noise. A gunshot (or a taser) makes people
 * within earshot duck, run from it, freeze, or stand off and film on a phone, then calm down and
 * go back to their walk. Cars nearby speed away. Pose and movement only (what they
 * say about it is in `streetTalk.ts`), and nobody here reads traits or personality.
 *
 * Randomness comes from this file's own stream (`world.crowd.rng`, a plain number so snapshots and
 * co-op twins carry it), never `world.rng`, so nothing else in a run shifts.
 */

/** How far a gunshot and a taser are noticed (m). */
export const SHOT_RANGE = 30;
export const TASE_RANGE = 14;
/** How far a fistfight or a scuffle is noticed (m): close enough to see it, not the whole street. */
export const FIGHT_RANGE = 14;
/** Most a returning walker will spend finding the way back to the walk (s) before giving up. */
const RETURN_FOR = 14;
/** How fast they hurry back (m/s). */
const RETURN_SPEED = 3;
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
  indirect?: boolean;
  /** A nearby friend broke the initial freeze. Follow after a short beat. */
  followFriend?: boolean;
  /** What set it off, so they can say something about it (see `streetTalk.ts`). */
  why?: 'shot' | 'taser' | 'fight' | 'gun';
  /** What they are doing once `delay` has run out. */
  mode: 'duck' | 'flee' | 'freeze' | 'film' | 'return';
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
  /** Where they were on their walk when it started: after calming down they go back there, round walls. */
  home?: { x: number; z: number };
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
    if (e.type === 'shot') hear(world, rng, e.from, SHOT_RANGE, 'shot');
    else if (e.type === 'taser') hear(world, rng, e.a, TASE_RANGE, 'taser');
    else if (e.type === 'punch' && e.phase === 'land') {
      // The punch has no position of its own: it is where whoever threw it stands.
      const at = fighterAt(world, e);
      if (at) hear(world, rng, at, FIGHT_RANGE, 'fight');
    }
  }
  world.crowd = { rng: rng.state(), at: events.length };
}

type Punch = Extract<SimEvent, { type: 'punch' }>;

/** Something to look at that made no noise of its own (a pump on fire): people near back off, or film it. */
export function startle(world: World, at: { x: number; z: number }, range = SHOT_RANGE): void {
  const rng = createRng(world.crowd?.rng ?? (world.seed ^ SEED_MIX) >>> 0);
  hear(world, rng, at, range, 'fight');
  world.crowd = { rng: rng.state(), at: world.crowd?.at ?? world.events.length };
}

/** Where a punch was thrown from: the officer's spot, the rioter's, or the suspect's. */
function fighterAt(world: World, e: Punch): { x: number; z: number } | null {
  if (e.by === 'officer') return world.officers[e.oi ?? 0]?.pos ?? null;
  const civ = e.from ? world.civilians.find((c) => c.id === e.from) : undefined;
  if (civ) return civ.pos;
  return e.from ? null : world.driver.pos;
}

function hear(
  world: World,
  rng: Rng,
  at: { x: number; z: number },
  range: number,
  kind: 'shot' | 'taser' | 'fight',
): void {
  const loud = kind === 'shot';
  postsHear(world, at, kind);
  const near: { w: Walker; d: number }[] = [];
  for (const w of world.walkers) {
    if (w.down || w.post || w.stop) continue;
    const d = Math.hypot(w.pos.x - at.x, w.pos.z - at.z);
    if (d <= range) near.push({ w, d });
  }
  near.sort((a, b) => a.d - b.d);
  let busy = world.walkers.filter((w) => !w.post && w.react && w.react.mode !== 'return' && !w.down).length;
  for (const { w, d } of near) {
    const r = w.react;
    // Someone walking back to the walk is startled all over again (and still remembers the way home).
    if (r && r.mode !== 'return') {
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
    if (kind === 'fight')
      // A scuffle is for watching: most hang back and film, the nearest back away.
      mode = d < 4 ? 'flee' : roll < 0.25 ? 'flee' : roll < 0.45 ? 'freeze' : d > FILM_MIN ? 'film' : 'flee';
    else if (d < 6) mode = roll < 0.4 ? 'duck' : 'flee';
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
    w.react = {
      mode,
      delay: d / WORD_SPEED + pause,
      t,
      then: flee,
      speed,
      from: { x: at.x, z: at.z },
      why: kind,
      ...(r?.home ? { home: r.home } : {}),
    };
    delete w.waitT;
    delete w.pose;
  }
  if (!loud) return;
  // Capture the pair before lifeDisturbed releases it. No extra crowd slots or RNG draws.
  for (const { w } of near) {
    const mate = w.life?.mate;
    if (mate === undefined) continue;
    const f = world.walkers[mate];
    const leader = f?.life?.follow;
    if (
      !f ||
      f.down ||
      leader === undefined ||
      world.walkers[leader] !== w ||
      f.life?.phase !== 'tag' ||
      Math.hypot(w.pos.x - f.pos.x, w.pos.z - f.pos.z) > 3.5
    )
      continue;
    const a = w.react,
      b = f.react;
    if (
      !a ||
      !b ||
      a.delay <= 0 ||
      b.delay <= 0 ||
      a.from.x !== at.x ||
      a.from.z !== at.z ||
      b.from.x !== at.x ||
      b.from.z !== at.z
    )
      continue;
    const [runner, friend] = a.mode === 'flee' ? [a, b] : [b, a];
    if (runner.mode !== 'flee' || friend.mode !== 'freeze') continue;
    friend.followFriend = true;
    friend.t = Math.min(friend.t, 0.55);
    runner.delay = Math.max(runner.delay, friend.delay + 0.3);
    friend.speed = runner.speed;
    friend.then = runner.t;
    const other = runner === a ? f : w;
    const helper = runner === a ? w : f;
    helper.yaw = Math.atan2(other.pos.x - helper.pos.x, other.pos.z - helper.pos.z);
  }
  // Only direct witnesses can start a ripple. No per-frame searches or random draws.
  let remaining = Math.min(2, REACT_CAP - busy);
  for (const { w, d } of near) {
    if (remaining <= 0) break;
    const r = w.react;
    if (d < range - 2.6 || r?.mode !== 'flee' || r.indirect) continue;
    for (const other of world.walkers) {
      if (other.down || other.react || other.post || other.stop) continue;
      const a = w.pos,
        b = other.pos;
      if (Math.hypot(a.x - b.x, a.z - b.z) > 2.6 || Math.hypot(b.x - at.x, b.z - at.z) <= range) continue;
      if (
        levelGeometry(world.level).solids.some(
          (s) =>
            Math.max(a.x, b.x) >= s.minX &&
            Math.min(a.x, b.x) <= s.maxX &&
            Math.max(a.z, b.z) >= s.minZ &&
            Math.min(a.z, b.z) <= s.maxZ,
        )
      )
        continue;
      other.react = {
        mode: 'flee',
        indirect: true,
        from: { x: at.x, z: at.z },
        delay: Math.max(0, r.delay) + 0.35,
        speed: r.speed,
        t: 3,
        then: 3,
      };
      delete other.waitT;
      delete other.pose;
      if (--remaining === 0) break;
    }
  }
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
  r.home ??= { x: w.pos.x, z: w.pos.z };
  r.t -= DT;
  if (r.t <= 0) {
    if (r.mode === 'duck' || (r.mode === 'freeze' && r.followFriend)) {
      delete r.followFriend;
      r.mode = 'flee';
      r.t = r.then;
    } else if (r.mode !== 'return') {
      // Calmed down. If they ran off, they go back to where they were on the walk (round the
      // buildings), not in a straight line through them.
      if (Math.hypot(r.home.x - w.pos.x, r.home.z - w.pos.z) > 1) {
        r.mode = 'return';
        r.t = RETURN_FOR;
        delete r.bend;
        delete r.stuck;
      } else {
        delete w.react;
        return false;
      }
    } else {
      // Could not find the way back in time: carry on from here.
      delete w.react;
      return false;
    }
  }
  if (r.mode === 'flee' || r.mode === 'return') {
    let dx: number;
    let dz: number;
    let speed = r.speed;
    if (r.mode === 'return') {
      dx = r.home.x - w.pos.x;
      dz = r.home.z - w.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.6) {
        delete w.react;
        return false;
      }
      dx /= d;
      dz /= d;
      // A brisk walk back (a hurry, not a sprint), easing off for the last couple of metres.
      speed = Math.min(RETURN_SPEED, Math.max(0.8, d * 1.5));
    } else {
      dx = w.pos.x - r.from.x;
      dz = w.pos.z - r.from.z;
      const d = Math.hypot(dx, dz);
      // Standing on the spot of the noise: pick the way the walker already faces.
      if (d < 0.01) {
        dx = Math.sin(w.yaw);
        dz = Math.cos(w.yaw);
      } else {
        dx /= d;
        dz /= d;
      }
    }
    if (r.bend) {
      const c = Math.cos(r.bend);
      const sn = Math.sin(r.bend);
      [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
    }
    const x0 = w.pos.x;
    const z0 = w.pos.z;
    w.pos.x += dx * speed * DT;
    w.pos.z += dz * speed * DT;
    const { solids } = levelGeometry(world.level);
    openDoors(world, w.pos);
    collide(w.pos, 0.35, solids, world.level.bounds);
    collideDoors(world, w.pos, 0.3);
    // A wall in the way: after a moment, turn off to one side (the same way every run) and keep going.
    if (Math.hypot(w.pos.x - x0, w.pos.z - z0) < speed * DT * 0.5) {
      r.stuck = (r.stuck ?? 0) + 1;
      if (r.stuck >= 6) {
        r.stuck = 0;
        r.bend = r.bend ? -r.bend : Math.floor(w.pos.x * 7 + w.pos.z * 13) & 1 ? 1.3 : -1.3;
      }
    } else r.stuck = 0;
    w.yaw = wrapAngle(w.yaw + wrapAngle(Math.atan2(dx, dz) - w.yaw) * Math.min(1, 10 * DT));
    w.phase += DT * (r.mode === 'flee' ? 11 : 7);
  } else if (r.mode === 'film') {
    // Face the trouble and hold the phone up.
    const to = Math.atan2(r.from.x - w.pos.x, r.from.z - w.pos.z);
    w.yaw = wrapAngle(w.yaw + wrapAngle(to - w.yaw) * Math.min(1, 6 * DT));
  }
  return true;
}
