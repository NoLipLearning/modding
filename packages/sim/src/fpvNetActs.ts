import { clamp, dist2d, heightAt, type Vec3 } from '@ci/shared';
import { chase } from './driver/actions';
import { who, type Fpv } from './fpv';
import { P, particlesFromSkeleton, type Ragdoll } from './ragdoll/body';
import { logRoll, steer } from './ragdoll/forces';
import { forwardKinematics, pose } from './skeleton';
import type { World } from './types';

/**
 * What goes on around somebody in the drone's net. First they blunder about on their feet inside it, then they are
 * down and fight it: flop like a fish, ride a bicycle that isn't there, roll themselves in deeper, sit up and wear
 * it as a tent. The other one comes back and tries four ways to get it off, none of them good: heave at it, run
 * round and unwind it, drag them along by the ankles, and a foot on them and pull.
 */
export const RESCUES = ['haul', 'unwind', 'legs', 'boot'] as const;
export type Rescue = (typeof RESCUES)[number];
/** Seconds one try takes, and how many it takes. */
export const TRY_S = 1.4;
export const TRIES = 2;
/** On their feet in it before they go over, and blind under it when it lands on the wrong one (seconds). */
export const TANGLE_S = 1.25;
export const HOOD_S = 2;
/** Running on in it, and then off with it over the head in one go (seconds). */
export const NETRUN_S = 2;
export const PEEL_S = 1.1;
/** In a net and still on their feet, running. */
export const runsInNet = (m: string): boolean => m === 'netrun' || m === 'peel';
/** Each way of fighting it lasts this long. */
const FIT_S = 1.7;
/** Pulls per second (radians). */
const PULL = 7;
export const pullAt = (t: number): number => (1 - Math.cos(t * PULL)) / 2;

const TENT = pose({ hipsY: 0.24, spineX: 0.25, headX: -0.1, hipLx: -1.35, kneeL: 0.5, hipRx: -1.35, kneeR: 0.5, shLx: -2.5, shLz: 0.5, elL: -0.5, shRx: -2.5, shRz: -0.5, elR: -0.5 }); // prettier-ignore

const at = (rd: Ragdoll, i: number): Vec3 => ({
  x: rd.pos[i * 3]!,
  y: rd.pos[i * 3 + 1]!,
  z: rd.pos[i * 3 + 2]!,
});
const feet = (rd: Ragdoll): Vec3 => {
  const [a, b] = [at(rd, P.footL), at(rd, P.footR)];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
};
/** One step from `a` toward `b`, flat. */
const flat = (a: Vec3, b: Vec3): { x: number; z: number; l: number } => {
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  return l > 1e-4 ? { x: (b.x - a.x) / l, z: (b.z - a.z) / l, l } : { x: 0, z: 1, l: 0 };
};

/** Moves the body of whoever lies in a net this tick (acting as them). False when they are not in one. */
export function netBody(world: World, rd: Ragdoll): boolean {
  const f = world.fpv;
  const i = world.si;
  const r = i < 2 ? f?.runners[i] : undefined;
  if (!f || !r?.net) return false;
  rd.drive = null;
  rd.sleeping = false;
  rd.calmTime = 0;
  const mate = f.runners[1 - i]!;
  if (mate.mode === 'help') pulled(world, rd, RESCUES[mate.v]!, world.t - mate.at, who(world, 1 - i)!.pos);
  else fit(world, rd, world.t - r.net - TANGLE_S - 0.5, r.fit);
  return true;
}

/** Fighting it alone. */
function fit(world: World, rd: Ragdoll, t: number, first: number): void {
  if (t < 0) return;
  strain(world, rd, t);
  const k = (first + Math.floor(t / FIT_S)) % 4;
  const u = t % FIT_S;
  const floor = heightAt(world.level, rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!);
  // A breath between two of them.
  if (u > FIT_S - 0.25) return;
  if (k !== 3 && rd.pos[P.head * 3 + 1]! > floor + 0.5) {
    // Still sitting up from the tent: over sideways, or they stay folded up like a parked chair.
    const s = Math.sin(world.driver.yaw + 1.3);
    const c = Math.cos(world.driver.yaw + 1.3);
    steer(rd, [P.head, P.neck, P.shoulderL, P.shoulderR], 0.35, () => ({ x: s * 2.2, y: -1.2, z: c * 2.2 }));
  } else if (k === 0) {
    // A fish on a deck: both ends up, then the middle.
    const ends = Math.sin(u * 11) > 0;
    const up = (i: number) =>
      rd.pos[i * 3 + 1]! < floor + 0.55 ? { x: undefined, y: 1.9, z: undefined } : null;
    steer(rd, ends ? [P.head, P.neck, P.kneeL, P.kneeR, P.footL, P.footR] : [P.pelvis, P.hipL, P.hipR], 0.22, up); // prettier-ignore
  } else if (k === 1) {
    // Legs going round and round.
    const along = flat(at(rd, P.neck), at(rd, P.pelvis));
    const turn = (i: number) => {
      const a = u * 15 + (i === P.footR || i === P.kneeR ? Math.PI : 0);
      const v = i === P.kneeL || i === P.kneeR ? 1.6 : 2.8;
      const low = rd.pos[i * 3 + 1]! < floor + 0.2 ? 1.2 : 0;
      return { x: along.x * Math.cos(a) * v, y: Math.sin(a) * v * 0.8 + low, z: along.z * Math.cos(a) * v };
    };
    steer(rd, [P.kneeL, P.footL, P.kneeR, P.footR], 0.3, turn);
  } else if (k === 2) {
    // Rolling out of it, which rolls them in. Then the other way.
    logRoll(rd, u < FIT_S * 0.55 ? 6.5 : -6.5, 0.22);
  } else {
    const [x, z] = [rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!];
    const target = particlesFromSkeleton(
      forwardKinematics(TENT, { x, y: floor, z }, world.driver.yaw + 0.35 * Math.sin(u * 9)),
    );
    rd.drive = { target, strength: u < 1.05 ? 0.9 : 0 };
  }
}

/**
 * Trying to get their hands out: one arm shoves out against the net as far as it goes, shakes there, and the net
 * snaps it back. Then the other one.
 */
function strain(world: World, rd: Ragdoll, t: number, k = 1): void {
  const neck = at(rd, P.neck);
  const across = flat(at(rd, P.shoulderR), at(rd, P.shoulderL));
  for (const [hand, side] of [
    [P.handL, 1],
    [P.handR, -1],
  ] as const) {
    const u = (t * 0.95 + (side > 0 ? 0 : 0.5)) % 1;
    const h = at(rd, hand);
    const floor = heightAt(world.level, h.x, h.z);
    // Out to the side and up, or back in to the chest.
    const out = { x: neck.x + across.x * side * 0.42, y: floor + 0.5, z: neck.z + across.z * side * 0.42 };
    const to = u < 0.7 ? out : { ...neck, y: neck.y - 0.05 };
    const shake = u > 0.35 && u < 0.7 ? Math.sin(t * 43) * 0.9 : 0;
    const by = u < 0.7 ? 6 : 11;
    steer(rd, [hand], 0.35 * k, () => ({
      x: clamp((to.x - h.x) * by, -3, 3) + shake * across.x,
      y: clamp((to.y - h.y) * by, -3, 3) + shake * 0.6,
      z: clamp((to.z - h.z) * by, -3, 3) + shake * across.z,
    }));
  }
}

/** Being helped. `by`: where the helper stands, `t` seconds into this try. */
function pulled(world: World, rd: Ragdoll, how: Rescue, t: number, by: Vec3): void {
  const ease = clamp(t / 0.3, 0, 1);
  const tug = Math.sin(t * PULL) > 0 ? pullAt(t) : 0;
  const to = flat(at(rd, P.pelvis), by);
  if (how !== 'legs') strain(world, rd, t, 0.8);
  if (how === 'haul') {
    // Jerked along, and turned over by every pull like a carpet.
    logRoll(rd, 7 * tug * (Math.floor((t * PULL) / 6.283) % 2 ? -1 : 1), 0.2 * tug);
    if (to.l > 0.75) steer(rd, null, 0.16 * tug, () => ({ x: to.x * 2.4, y: undefined, z: to.z * 2.4 }));
  } else if (how === 'unwind') {
    spinOnFloor(rd, 6.5 * ease);
  } else if (how === 'legs') {
    // The ankles are up at the helper's waist, and the rest comes along behind.
    const hold = { x: by.x - to.x * 0.42, y: by.y + 0.5, z: by.z - to.z * 0.42 };
    const pull = (i: number) => {
      const p = at(rd, i);
      const k = 7;
      const side = i === P.footL ? 0.07 : -0.07;
      return {
        x: clamp((hold.x + to.z * side - p.x) * k, -3.5, 3.5),
        y: clamp((hold.y - p.y) * k, -3, 3),
        z: clamp((hold.z - to.x * side - p.z) * k, -3.5, 3.5),
      };
    };
    steer(rd, [P.footL, P.footR], 0.6 * ease, pull);
    // Both hands scrabbling at the ground.
    const claw = (i: number) => ({
      x: -to.x * Math.sin(t * 16 + i) * 2,
      y: undefined,
      z: -to.z * Math.sin(t * 16 + i) * 2,
    });
    steer(rd, [P.handL, P.handR], 0.2, claw);
  } else {
    // Up by the net, and dropped again.
    const top = by.y + 0.62;
    const lift = (i: number) => (rd.pos[i * 3 + 1]! < top ? { x: undefined, y: 2.6, z: undefined } : null);
    steer(rd, [P.head, P.neck, P.shoulderL, P.shoulderR], 0.4 * tug, lift);
  }
}

/** Round and round on the spot, on whatever side they lie. */
function spinOnFloor(rd: Ragdoll, w: number): void {
  const [px, pz] = [rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!];
  steer(rd, null, 0.3, (i) => ({
    x: (rd.pos[i * 3 + 2]! - pz) * w,
    y: undefined,
    z: -(rd.pos[i * 3]! - px) * w,
  }));
}

/** How far the body reaches from its middle that way (m): nobody stands in the one they are helping. */
function reach(rd: Ragdoll | null, mid: Vec3, way: { x: number; z: number }): number {
  let far = 0.3;
  for (let o = 0; rd && o < rd.pos.length; o += 3) {
    const [x, z] = [rd.pos[o]! - mid.x, rd.pos[o + 2]! - mid.z];
    // Only what lies in the way, not an arm out to the side.
    if (Math.abs(x * way.z - z * way.x) < 0.35) far = Math.max(far, x * way.x + z * way.z);
  }
  return far;
}

/** Where the helper goes during a try (acting as them), and which way they look. */
export function helperWalk(world: World, f: Fpv, i: 0 | 1): number {
  const r = f.runners[i];
  const d = world.driver;
  const you = who(world, 1 - i)!;
  const rd = you.ragdoll;
  const mid = rd ? at(rd, P.pelvis) : you.pos;
  const t = world.t - r.at;
  const how = RESCUES[r.v]!;
  const look = () => Math.atan2(mid.x - d.pos.x, mid.z - d.pos.z);
  d.pathAt = Math.min(d.pathAt, world.t);
  if (how === 'unwind') {
    const a = Math.atan2(d.pos.x - mid.x, d.pos.z - mid.z) + 0.6;
    const to = { x: mid.x + Math.sin(a) * 1.25, y: 0, z: mid.z + Math.cos(a) * 1.25 };
    return chase(world, to, 4.4);
  }
  let to: Vec3;
  if (how === 'boot') {
    const off = flat(mid, d.pos);
    const far = reach(rd, mid, off) + 0.34;
    to = { x: mid.x + off.x * far, y: 0, z: mid.z + off.z * far };
  } else {
    const end = rd ? feet(rd) : mid;
    const out = flat(mid, how === 'legs' && t < 0.35 ? end : d.pos);
    // Dragging: always a step further back than the body has come.
    const far = how === 'legs' ? (t < 0.35 ? 0.95 : 1.45) : reach(rd, mid, out) + 0.42 + 0.2 * pullAt(t);
    to = { x: mid.x + out.x * far, y: 0, z: mid.z + out.z * far };
  }
  if (dist2d(d.pos, to) > 0.08) chase(world, to, how === 'legs' && t > 0.35 ? 1.7 : 3.4);
  return look();
}

/** Blundering about in it on their feet (acting as them): the way they were going, and never straight. */
export function blunder(world: World, speed: number, swerve: number): number {
  const d = world.driver;
  const yaw = d.yaw + swerve * Math.sin(world.t * 5.2);
  const to = { x: d.pos.x + Math.sin(yaw) * 0.8, y: 0, z: d.pos.z + Math.cos(yaw) * 0.8 };
  d.pathAt = Math.min(d.pathAt, world.t);
  return chase(world, to, speed);
}
