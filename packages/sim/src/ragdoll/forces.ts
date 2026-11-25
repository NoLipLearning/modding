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
