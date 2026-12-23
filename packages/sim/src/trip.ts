import { dist2d, wrapAngle, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { asSuspect } from './suspects';
import { eyeOf, nearestPlayer } from './player';
import { lineOfSight } from './raycast';
import { POSE_KEYS, POSES, type PoseKey } from './skeleton';
import { DT, type DriverState, type Officer, type World } from './types';

/**
 * The powder (Eric, Dec 23: "the suspect throws some kind of drug at you and it instantly affects
 * you"). A call with a `trip` has a suspect who, once an officer gets near, grabs a fistful of
 * something and throws it in their face. It always lands. From then until the call is over the client
 * warps the colours and draws everyone with a big head (render/sculpt/bigHead.ts), and heads are that
 * much bigger to hit. Everyone on the call is in the cloud, so co-op players see the same thing.
 *
 * Plain data, stepped once a tick, no dice but the call's seed.
 */
export type TripState = {
  /** Seconds he has had an officer close and in plain view. */
  near: number;
  /** When his arm started back, and at which officer (by place in the list). */
  windAt?: number;
  oi?: number;
  /** When it left his hand, and when it burst. */
  threwAt?: number;
  hitAt?: number;
  /** How many of the lines after it have been said. */
  said: number;
};

/** Arm back, then the powder's time in the air (seconds). */
export const TRIP_WIND = 0.65;
export const TRIP_FLY = 0.3;
/** His arm comes back down over this long. */
const FOLLOW = 0.5;
const FACING = 8;
const CAN_THROW: readonly DriverState[] = ['standing', 'reaching', 'holding', 'armed', 'hands_up', 'flee'];

/** The powder is working: warped colours and big heads, until the call is over. */
export const tripping = (world: World): boolean => world.trip?.hitAt !== undefined && !world.mission.ended;

const free = (o: Officer) => o.alive && !o.away && !o.seated && !o.ai;

export function updateTrip(world: World): void {
  const def = world.incident.trip;
  if (!def || world.opts.patrol || world.opts.horde || world.mission.ended) return;
  const s = (world.trip ??= { near: 0, said: 0 });
  const d = world.driver;
  faceThem(world, s);
  if (s.hitAt !== undefined) {
    const next = def.after?.[s.said];
    if (next && world.t >= s.hitAt + next.at) {
      s.said += 1;
      const out = next.say.who === 'driver' && (d.ragdoll || d.escaped);
      if (!out) speak(world, next.say.who, next.say.text, speaker(world, s), 'butt');
    }
    if (s.threwAt !== undefined) throwPose(world, s);
    return;
  }
  if (s.threwAt !== undefined) {
    // In the air: it finds them whatever happens to him now.
    if (!d.ragdoll) throwPose(world, s);
    if (world.t < s.threwAt + TRIP_FLY - DT / 2) return;
    s.hitAt = world.t;
    const o = world.officers[s.oi!] ?? world.officers[0]!;
    world.events.push({ t: world.t, type: 'trip', phase: 'hit', at: eyeOf(o), oi: s.oi! });
    return;
  }
  const able = CAN_THROW.includes(d.state) && !d.ragdoll && !d.escaped;
  if (s.windAt !== undefined) {
    if (!able) {
      // Dropped before he could let go. If he gets another chance, he takes it.
      delete s.windAt;
      s.near = -1.5;
      return;
    }
    throwPose(world, s);
    if (world.t < s.windAt + TRIP_WIND - DT / 2) return;
    s.threwAt = world.t;
    const o = world.officers[s.oi!] ?? world.officers[0]!;
    world.events.push({ t: world.t, type: 'trip', phase: 'throw', at: hand(world), to: eyeOf(o), oi: s.oi! });
    return;
  }
  let oi = -1;
  let best = def.range;
  if (able)
    world.officers.forEach((o, i) => {
      const m = dist2d(o.pos, d.pos);
      if (free(o) && m < best && lineOfSight(world, { ...d.pos, y: 1.3 }, eyeOf(o))) [best, oi] = [m, i];
    });
  if (oi < 0) {
    s.near = Math.max(Math.min(s.near, 0), s.near - DT);
    return;
  }
  s.near += DT;
  if (s.near < def.after_s) return;
  s.windAt = world.t;
  s.oi = oi;
  speak(world, 'driver', def.throw[world.seed % def.throw.length]!.say.text, oi, 'cut');
}

/** Everyone is in the cloud: when the one it hit is down or has dropped out, whoever is left talks. */
function speaker(world: World, s: TripState): number {
  const o = world.officers[s.oi!];
  if (o?.alive && !o.away) return s.oi!;
  const by = nearestPlayer(world, world.driver.pos);
  return by < 0 ? s.oi! : by;
}

function speak(world: World, who: 'driver' | 'officer', text: string, oi: number, how: 'cut' | 'butt'): void {
  const was = world.oiTag;
  if (who === 'officer') world.oiTag = oi;
  asSuspect(world, 0, () => say(world, { type: 'speak', who, text }, { how }));
  world.oiTag = was;
}

/** About where his right hand is as he lets go. */
function hand(world: World): Vec3 {
  const { pos, yaw } = world.driver;
  const f = { x: Math.sin(yaw), z: Math.cos(yaw) };
  return { x: pos.x + f.x * 0.45 - f.z * 0.15, y: 1.25, z: pos.z + f.z * 0.45 + f.x * 0.15 };
}

/** He turns from the grill to whoever he is throwing at, and stays facing them while he works out what he did. */
function faceThem(world: World, s: TripState): void {
  const d = world.driver;
  const o = world.officers[s.oi ?? -1];
  if (!o || s.windAt === undefined || d.ragdoll || !['standing', 'holding', 'reaching'].includes(d.state))
    return;
  if (s.hitAt !== undefined && world.t > s.hitAt + FACING) return;
  const want = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
  d.yaw = wrapAngle(d.yaw + wrapAngle(want - d.yaw) * (1 - Math.exp(-14 * DT)));
}

const UPPER: readonly PoseKey[] = ['spineX', 'spineY', 'headY', 'shRx', 'shRz', 'elR'];
const IX = UPPER.map((k) => POSE_KEYS.indexOf(k));
/** Lays the throw over whatever he was doing: arm back, whipped across, and down again. His legs carry on. */
function throwPose(world: World, s: TripState): void {
  const d = world.driver;
  if (!d.pose || d.ragdoll) return;
  const t = world.t;
  const ease = (x: number) => {
    const k = Math.min(1, Math.max(0, x));
    return k * k * (3 - 2 * k);
  };
  const back = ease((t - s.windAt!) / (TRIP_WIND * 0.6));
  const across = s.threwAt === undefined ? 0 : ease((t - s.threwAt + 0.1) / 0.16);
  const left = s.threwAt === undefined ? 1 : 1 - ease((t - s.threwAt - TRIP_FLY) / FOLLOW);
  if (left <= 0) return;
  const pose = d.pose.slice();
  for (const i of IX) {
    const to = POSES.hookWindR[i]! + (POSES.hookR[i]! - POSES.hookWindR[i]!) * across;
    pose[i] = pose[i]! + (to - pose[i]!) * back * left;
  }
  d.pose = pose;
}
