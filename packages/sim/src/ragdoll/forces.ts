import type { Vec3 } from '@ci/shared';
import type { Rng } from '../rng';
import { NEIGHBOURS, P, SUBSTEPS, TICK, type Ragdoll } from './body';

const H = TICK / SUBSTEPS;

function kick(rd: Ragdoll, i: number, d: Vec3, speed: number): void {
  rd.prev[i * 3]! -= d.x * speed * H;
  rd.prev[i * 3 + 1]! -= d.y * speed * H;
  rd.prev[i * 3 + 2]! -= d.z * speed * H;
}

/** Adds `speed` m/s along `dir` at one particle and half of it to its bone neighbours. Wakes the body. */
export function applyImpulse(rd: Ragdoll, particle: number, dir: Vec3, speed: number): void {
  const l = Math.hypot(dir.x, dir.y, dir.z);
  if (!(l > 1e-9) || !Number.isFinite(speed)) return;
  const d = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
  rd.sleeping = false;
  rd.calmTime = 0;
  kick(rd, particle, d, speed);
  for (const n of NEIGHBOURS[particle] ?? []) kick(rd, n, d, speed / 2);
}

/** Pushes every particle by `speed` along `dir` (whole-body share of a hit). */
export function pushBody(rd: Ragdoll, dir: Vec3, speed: number): void {
  const l = Math.hypot(dir.x, dir.y, dir.z);
  if (!(l > 1e-9) || !Number.isFinite(speed)) return;
  rd.sleeping = false;
  rd.calmTime = 0;
  for (let i = 0; i < rd.pos.length / 3; i++)
    kick(rd, i, { x: dir.x / l, y: dir.y / l, z: dir.z / l }, speed);
}

const LIMBS = [P.head, P.elbowL, P.handL, P.elbowR, P.handR, P.kneeL, P.footL, P.kneeR, P.footR];

/** Small random jolts on the head and limbs (taser spasms). */
export function twitch(rd: Ragdoll, rng: Rng, strength: number): void {
  rd.sleeping = false;
  rd.calmTime = 0;
  for (const i of LIMBS) {
    const d = { x: rng.range(-1, 1), y: rng.range(-0.3, 1), z: rng.range(-1, 1) };
    const l = Math.hypot(d.x, d.y, d.z) || 1;
    kick(rd, i, { x: d.x / l, y: d.y / l, z: d.z / l }, strength * rng.range(0.3, 1));
  }
}

/** How far each part shakes (m) when the current runs through it. The trunk only buzzes. */
const SHAKES: readonly (readonly [number, number])[] = [
  [P.handL, 0.022],
  [P.handR, 0.022],
  [P.elbowL, 0.014],
  [P.elbowR, 0.014],
  [P.footL, 0.016],
  [P.footR, 0.016],
  [P.kneeL, 0.01],
  [P.kneeR, 0.01],
  [P.head, 0.01],
  [P.shoulderL, 0.007],
  [P.shoulderR, 0.007],
];
/** Nothing on a tased body moves up faster than this (m/s): he shakes on the ground, he doesn't leave it. */
const MAX_UP = 0.45;

/**
 * A taser cycle running through the body: every muscle locked and shaking ten to thirteen times a second.
 * Each part swings to and fro about where it is (this tick's swing takes last tick's back out), and the
 * swings add up to nothing, so it can't throw him anywhere. It used to kick him upwards thirty times a
 * second, and he jumped a metre in the air (Eric, Dec 23). `t` is seconds into the cycle, `held` while
 * his muscles still keep him on his feet (they stop each swing by themselves), `up` the fastest any part
 * may rise.
 */
export function convulse(rd: Ragdoll, t: number, power: number, held: boolean, up = MAX_UP): void {
  rd.sleeping = false;
  rd.calmTime = 0;
  const swing = (k: number, a: number, axis: number, at: number) => {
    const w = 2 * Math.PI * (10 + ((k * 3 + axis) % 5) * 0.7);
    return at < 0 ? 0 : a * w * Math.cos(w * at + k * 2.4 + axis * 1.7);
  };
  const add = SHAKES.map(([, a], k) =>
    [0, 1, 2].map((x) => {
      const size = a * power * (x === 1 ? 0.3 : 1);
      return swing(k, size, x, t) - (held ? 0 : swing(k, size, x, t - TICK));
    }),
  );
  const mean = [0, 1, 2].map((x) => add.reduce((n, v) => n + v[x]!, 0) / add.length);
  SHAKES.forEach(([i], k) => {
    for (let x = 0; x < 3; x++) rd.prev[i * 3 + x]! -= (add[k]![x]! - mean[x]!) * H;
  });
  for (let o = 1; o < rd.pos.length; o += 3) rd.prev[o] = Math.max(rd.prev[o]!, rd.pos[o]! - up * H);
}

/**
 * Sets a rigid body going over about the parts it stands on (`on`): `w` radians a second toward (dx, dz),
 * carried along by (vx, vz).
 */
export function topple(
  rd: Ragdoll,
  dx: number,
  dz: number,
  w: number,
  vx: number,
  vz: number,
  on: readonly number[],
): void {
  const mid = (x: number) => on.reduce((sum, i) => sum + rd.pos[i * 3 + x]!, 0) / on.length;
  const [fx, fy, fz] = [mid(0), mid(1), mid(2)];
  for (let o = 0; o < rd.pos.length; o += 3) {
    const y = rd.pos[o + 1]! - fy;
    const along = (rd.pos[o]! - fx) * dx + (rd.pos[o + 2]! - fz) * dz;
    rd.prev[o] = rd.pos[o]! - (dx * w * y + vx) * H;
    rd.prev[o + 1] = rd.pos[o + 1]! + w * along * H;
    rd.prev[o + 2] = rd.pos[o + 2]! - (dz * w * y + vz) * H;
  }
}

/** Sets the whole body turning on the spot, `w` radians a second. */
export function twirl(rd: Ragdoll, w: number): void {
  const [px, pz] = [rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!];
  for (let o = 0; o < rd.pos.length; o += 3) {
    rd.prev[o]! -= (rd.pos[o + 2]! - pz) * w * H;
    rd.prev[o + 2]! += (rd.pos[o]! - px) * w * H;
  }
}

/**
 * Turns the whole body over in the air, about its own middle: `w` radians a second, head first toward (dx, dz),
 * and `twist` radians a second about the upright.
 */
export function cartwheel(rd: Ragdoll, dx: number, dz: number, w: number, twist = 0): void {
  const n = rd.pos.length / 3;
  const mid = [0, 1, 2].map((x) => rd.pos.reduce((sum, v, o) => (o % 3 === x ? sum + v : sum), 0) / n);
  rd.sleeping = false;
  rd.calmTime = 0;
  for (let o = 0; o < rd.pos.length; o += 3) {
    const y = rd.pos[o + 1]! - mid[1]!;
    const along = (rd.pos[o]! - mid[0]!) * dx + (rd.pos[o + 2]! - mid[2]!) * dz;
    rd.prev[o]! -= (dx * w * y + twist * (rd.pos[o + 2]! - mid[2]!)) * H;
    rd.prev[o + 1]! += w * along * H;
    rd.prev[o + 2]! -= (dz * w * y - twist * (rd.pos[o]! - mid[0]!)) * H;
  }
}

/** Draws the motion of some parts (all of them: null) toward a wanted speed (m/s), `k` of the way each tick. */
export function steer(
  rd: Ragdoll,
  parts: readonly number[] | null,
  k: number,
  want: (i: number) => { x: number | undefined; y: number | undefined; z: number | undefined } | null,
): void {
  if (k <= 0) return;
  rd.sleeping = false;
  rd.calmTime = 0;
  for (const i of parts ?? Array.from({ length: rd.pos.length / 3 }, (_, n) => n)) {
    const v = want(i);
    if (!v) continue;
    [v.x, v.y, v.z].forEach((to, x) => {
      const o = i * 3 + x;
      if (to !== undefined) rd.prev[o]! -= (to * H - (rd.pos[o]! - rd.prev[o]!)) * k;
    });
  }
}

/** Rolls a lying body over the ground about its own length, `w` radians a second. */
export function logRoll(rd: Ragdoll, w: number, k: number): void {
  const at = (i: number, x: number) => rd.pos[i * 3 + x]!;
  const a = [0, 1, 2].map((x) => at(P.neck, x) - (at(P.kneeL, x) + at(P.kneeR, x)) / 2);
  const l = Math.hypot(a[0]!, a[2]!);
  if (l < 0.2) return;
  const [ax, az] = [a[0]! / l, a[2]! / l];
  const [cx, cy, cz] = [0, 1, 2].map((x) => at(P.pelvis, x)) as [number, number, number];
  // Sideways, off the axis, and the whole of it moves along as it turns.
  steer(rd, null, k, (i) => {
    const side = (at(i, 0) - cx) * az - (at(i, 2) - cz) * ax;
    const up = at(i, 1) - cy;
    const v = w * (up + 0.17);
    return { x: az * v, y: -w * side, z: -ax * v };
  });
}
