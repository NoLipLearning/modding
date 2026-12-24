import { heightAt } from '@ci/shared';
import { createRng } from '../rng';
import { POSES, forwardKinematics } from '../skeleton';
import { TASED, lockedPose, tasedPower } from '../tased';
import type { World } from '../types';
import { seedOf } from '../unsteady';
import { P, lockShape, particlesFromSkeleton, type Ragdoll } from './body';
import { convulse, topple, twirl } from './forces';
import { RIGID } from './solver';

/**
 * The taser on a limp body, whoever's it is: suspects (`control.ts`) and everyone else (`bodies.ts`). The
 * rule is the same for all of them, every time (see `tased.ts`): locked, shaking, over, shaking on the
 * ground. How it LOOKS is dealt from a deck, so no two in a row are alike (Eric, Dec 23: "dont make every
 * taser fall the same", "remember funny comes from the ragdolls").
 */
export const TASE_FALLS = {
  /** Timber: flat on his back. */
  back: { way: Math.PI },
  /** Flat on his face, no hands. */
  face: { way: 0 },
  left: { way: Math.PI / 2 },
  right: { way: -Math.PI / 2 },
  /** The knees go first. He kneels there shaking, then his face follows. */
  knees: { way: 0, via: 'knees' },
  /** Sits down hard, legs straight out, and tips over backwards with his feet in the air. */
  seat: { way: Math.PI, via: 'seat' },
  /** Turns on the spot, stiff as a post, and is still turning when he goes over. */
  spin: { way: 0, spin: 5.5 },
} as const satisfies Record<string, { way: number; via?: 'knees' | 'seat'; spin?: number }>;
export type TaseFall = keyof typeof TASE_FALLS;
const DECK = Object.keys(TASE_FALLS) as TaseFall[];

/** One taser cycle in a body. */
export type TaseRun = {
  fall: TaseFall;
  /** When it began for the fall, and for the shaking (another cycle starts only the shaking again). */
  at: number;
  zap: number;
  /** Seconds locked on their feet, and then on their knees or their backside. */
  lock: number;
  low: number;
  yaw: number;
  /** Which way they go over (world), how fast it starts (radians a second) and how fast they turn. */
  way: number;
  speed: number;
  spin: number;
  pose: number[];
  /** The pose they drop to first, if they do. */
  lowPose?: number[];
  vx: number;
  vz: number;
  over: boolean;
  /** The shape they locked in, and which way up that is by now (`holdShape` in solver.ts). */
  shape?: number[];
  turn: number[];
  /** Was propped up against something, and is sliding down it. */
  slid?: boolean;
};

/** The most a runner is carried along (m/s). */
const CARRY = 2.6;
/** Getting from their feet to their knees or their backside (s). */
const DROP_S = 0.3;
/** How long going over may take (s) before the body counts as down. */
const GOING_OVER = 1.3;
/** Not lying down yet: the head is this high (m). */
const PROPPED = 0.45;

/** Where the arms lock (indexes of a pose: shoulders 6, 7, 9, 10, elbows 8, 11). */
const ARMS: readonly ((pose: number[], from: readonly number[], onFace: boolean) => void)[] = [
  // Clenched in at the chest: what `lockedPose` does.
  () => {},
  // Straight down, like a guardsman.
  (p) => [p[6], p[7], p[8], p[9], p[10], p[11]] = [0.1, 0.1, -0.08, 0.1, -0.1, -0.08], // prettier-ignore
  // Straight out in front, or over the head if that is where the ground is coming from.
  (p, _, onFace) => {
    const up = onFace ? -2.9 : -1.45;
    [p[6], p[7], p[8], p[9], p[10], p[11]] = [up, 0.08, -0.08, up, -0.08, -0.08];
  },
  // One clenched, one flung out.
  (p) => [p[6], p[7], p[8]] = [-0.4, 1.5, -0.1], // prettier-ignore
  // Whatever they were doing with them.
  (p, from) => {
    for (let i = 6; i < 12; i++) p[i] = from[i] ?? p[i]!;
  },
];

/** Shuffled the same way on every machine: each deck deals every fall once, and never the last one twice running. */
export function dealFall(seed: number, n: number): TaseFall {
  const deck = (d: number): TaseFall[] => {
    const rng = createRng((seed ^ Math.imul(d + 1, 0x9e3779b1)) >>> 0);
    const out = DECK.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const d = Math.floor(n / DECK.length);
  const now = deck(d);
  const before = d > 0 ? deck(d - 1) : [];
  if (now[0] === before.at(-1)) [now[0], now[1]] = [now[1]!, now[0]!];
  return now[n % DECK.length]!;
}

/** Whoever it is, as they were when the probes landed. */
export type Shocked = {
  id: string;
  yaw: number;
  pose: readonly number[];
  vx: number;
  vz: number;
  /** On the ground already: they lock as they lie. */
  lying: boolean;
};

/** The probes land. The body is one already, standing as they stood. */
export function shock(w: World, rd: Ragdoll, who: Shocked): void {
  rd.limp.fill(0);
  rd.sleeping = false;
  // Wires in them while they are still on their feet from the last cycle: it goes on where it was.
  if (rd.tased && !rd.tased.over) {
    rd.tased.zap = w.t;
    return;
  }
  const n = w.tases ?? 0;
  const rng = createRng((w.seed ^ Math.imul(n + 1, 0x85ebca6b) ^ seedOf(who.id)) >>> 0);
  if (!who.lying) w.tases = n + 1;
  const fall = dealFall(w.seed, n);
  const f: { way: number; via?: 'knees' | 'seat'; spin?: number } = TASE_FALLS[fall];
  const side = rng.next() < 0.5 ? -1 : 1;
  const pose = lockedPose(who.pose);
  // One who was kneeling or crouching goes over as he is.
  const low = f.via && (who.pose[0] ?? 1) > 0.8 && !who.lying ? f.via : undefined;
  rng.pick(ARMS)(pose, who.pose, f.way === 0);
  let lowPose: number[] | undefined;
  if (low) {
    lowPose = pose.slice();
    if (low === 'knees') [lowPose[0], lowPose[13], lowPose[15]] = [POSES.kneel[0]!, 1.57, 1.57];
    else {
      // Leaning back already.
      [lowPose[0], lowPose[1]] = [0.16, -0.3];
      [lowPose[12], lowPose[13], lowPose[14], lowPose[15]] = [-1.5, 0, -1.5, 0];
    }
  }
  const go = Math.hypot(who.vx, who.vz);
  const k = Math.min(1, CARRY / Math.max(CARRY, go));
  // Now and then somebody stands there a good while longer, thinking about it.
  const frozen = rng.next() < 0.25 ? rng.range(0.35, 0.6) : 0;
  rd.tased = {
    fall,
    at: w.t,
    zap: w.t,
    lock: who.lying ? 0 : rng.range(0.35, 0.65) + (low ? 0 : frozen),
    low: low ? DROP_S + rng.range(0.15, 0.45) : 0,
    yaw: who.yaw,
    way: who.yaw + f.way + (f.spin ? rng.range(0, 2 * Math.PI) : rng.range(-0.3, 0.3)),
    speed: who.lying ? 0 : rng.range(1.3, 2.1) * (low === 'seat' ? 1.8 : 1),
    spin: (f.spin ?? rng.range(0, 0.8)) * side,
    pose,
    ...(lowPose ? { lowPose } : {}),
    vx: who.vx * k,
    vz: who.vz * k,
    over: false,
    turn: [0, 0, 0, 1],
  };
}

/** The shape a body has now: where each of its stiff parts is, from their middle. */
function shapeOf(rd: Ragdoll): number[] {
  const at = RIGID.map((i) => [0, 1, 2].map((x) => rd.pos[i * 3 + x]!));
  const mid = [0, 1, 2].map((x) => at.reduce((sum, p) => sum + p[x]!, 0) / at.length);
  return at.flatMap((p) => p.map((v, x) => v - mid[x]!));
}

/** Whether it has them on the ground by now: a stiff body lying down needs less work to stay stiff. */
export const landed = (z: TaseRun, t: number): boolean => t > z.at + z.lock + z.low + GOING_OVER;

/** The current stops: they go slack. */
export function release(rd: Ragdoll, t: number): void {
  delete rd.tased;
  rd.drive = null;
  rd.stiffUntil = Math.min(rd.stiffUntil, t);
}

/** Down and shaking, they stay where they fell: a stiff body would shiver itself across the road. */
function stayPut(rd: Ragdoll): void {
  const n = rd.pos.length / 3;
  for (const x of [0, 2]) {
    let drift = 0;
    for (let o = x; o < rd.pos.length; o += 3) drift += (rd.pos[o]! - rd.prev[o]!) / n;
    for (let o = x; o < rd.pos.length; o += 3) rd.prev[o]! += drift;
  }
}

/** One tick of the current: held up by their own locked muscles, then over they go, then shaking on the ground. */
export function shockStep(w: World, rd: Ragdoll): void {
  const z = rd.tased!;
  const s = w.t - z.at;
  const run = w.t - z.zap;
  if (run >= TASED.cycle) return release(rd, w.t);
  const [headX, headZ] = [rd.pos[P.head * 3]!, rd.pos[P.head * 3 + 2]!];
  const held = s < z.lock + z.low;
  if (held) {
    // A runner's last steps carry them a little before they lock.
    const go = 0.18 * Math.exp(-s * 7);
    const x = rd.pos[P.pelvis * 3]! + z.vx * go;
    const zz = rd.pos[P.pelvis * 3 + 2]! + z.vz * go;
    // The ones who spin start turning before they tip.
    const turn = Math.abs(z.spin) > 1 ? Math.max(0, s - z.lock + 0.35) : 0;
    const yaw = z.yaw + z.spin * turn * 0.7;
    const pose = z.lowPose && s >= z.lock ? z.lowPose : z.pose;
    rd.drive = {
      target: particlesFromSkeleton(forwardKinematics(pose, { x, y: heightAt(w.level, x, zz), z: zz }, yaw)),
      strength: 1,
    };
  } else {
    rd.drive = null;
    if (!z.over) {
      z.over = true;
      lockShape(rd);
      z.shape = shapeOf(rd);
      if (z.speed) {
        const on = z.fall === 'knees' && z.lowPose ? KNEES : z.lowPose ? SEAT : FEET;
        topple(rd, Math.sin(z.way), Math.cos(z.way), z.speed, z.vx * 0.25, z.vz * 0.25, on);
        twirl(rd, z.spin);
      }
    }
    // Propped up against a car or a wall: the knees give, and they slide down it, still shaking.
    if (landed(z, w.t) && rd.pos[P.head * 3 + 1]! - heightAt(w.level, headX, headZ) > PROPPED) z.slid = true;
    rd.stiffUntil = z.slid ? w.t : z.zap + TASED.cycle;
  }
  if (landed(z, w.t)) stayPut(rd);
  // Tipping off the knees or the seat, the other end of a stiff body has to come up.
  const rises = !!z.lowPose && z.over && !landed(z, w.t);
  convulse(rd, run, tasedPower(run) * rd.style.twitch, held, rises ? 3 : undefined);
}
const FEET = [P.footL, P.footR] as const;
const KNEES = [P.kneeL, P.kneeR] as const;
const SEAT = [P.pelvis] as const;
