import type { Vec3 } from '@ci/shared';

/**
 * Thrown water, in numbers both the rules and the picture use: a jet is where it leaves the nozzle and
 * how fast, and it falls the way anything thrown falls. Pure sums, no state, so every co-op player gets
 * the same water. Nothing here knows about fires or hoses: a burst pipe, a hydrant or a waterfall can
 * use it as it is. How water looks and runs over the ground is the client's (`client/src/render/water`).
 */
export const GRAVITY = 9.8;

/** Water leaving a nozzle: where, and its speed each way (m, m/s). */
export type Jet = { x: number; y: number; z: number; vx: number; vy: number; vz: number };

/** Where the water that left the nozzle `t` seconds ago is now. */
export const jetAt = (j: Jet, t: number): Vec3 => ({
  x: j.x + j.vx * t,
  y: j.y + j.vy * t - (GRAVITY / 2) * t * t,
  z: j.z + j.vz * t,
});

/** How long the water is in the air before it comes down to `floor`. */
export function jetTime(j: Jet, floor = 0): number {
  const up = j.y - floor;
  return (j.vy + Math.sqrt(Math.max(0, j.vy * j.vy + 2 * GRAVITY * up))) / GRAVITY;
}

/** Points a nozzle straight along `yaw`, tipped up by `pitch`. */
export const jetFrom = (p: Vec3, yaw: number, pitch: number, speed: number): Jet => ({
  x: p.x,
  y: p.y,
  z: p.z,
  vx: Math.sin(yaw) * Math.cos(pitch) * speed,
  vy: Math.sin(pitch) * speed,
  vz: Math.cos(yaw) * Math.cos(pitch) * speed,
});

/**
 * The way to hold a nozzle so the water comes down on `to`: the flat way, or `lob` for the high one.
 * Out of reach, it is held at the angle that throws furthest.
 */
export function aimJet(from: Vec3, to: Vec3, speed: number, lob = false): Jet {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.max(0.01, Math.hypot(dx, dz));
  const h = to.y - from.y;
  const v2 = speed * speed;
  const root = v2 * v2 - GRAVITY * (GRAVITY * d * d + 2 * h * v2);
  const pitch = root < 0 ? Math.PI / 4 : Math.atan2(v2 + (lob ? 1 : -1) * Math.sqrt(root), GRAVITY * d);
  return jetFrom(from, Math.atan2(dx, dz), pitch, speed);
}

/** How near the water comes to someone standing at `p` (`tall` high) before `until` seconds: metres off its line, and when. */
export function jetNear(
  j: Jet,
  p: { x: number; z: number },
  tall: number,
  until: number,
): { d: number; t: number } {
  // Level ground speed never changes, so the nearest moment is where the line on the ground passes them.
  const v2 = j.vx * j.vx + j.vz * j.vz;
  const t = v2 < 1e-6 ? 0 : Math.max(0, Math.min(until, ((p.x - j.x) * j.vx + (p.z - j.z) * j.vz) / v2));
  const at = jetAt(j, t);
  const over = Math.max(0, at.y - tall);
  return { d: Math.hypot(at.x - p.x, at.z - p.z, over), t };
}
