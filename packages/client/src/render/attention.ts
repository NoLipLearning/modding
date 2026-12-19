import { wrapAngle } from '@ci/shared';

// Seconds between blinks, duration of a glance away, nod amplitude (radians).
const habits: Record<string, readonly [number, number, number]> = {
  nervous: [2.85, 0.64, 0.12],
  chief: [4.6, 0.17, 0.065],
  traveler: [4.25, 0.2, 0.047],
  stoner: [4.8, 0.52, 0.085],
  streamer: [3.8, 0.52, 0.1],
  hurry: [3.15, 0.72, 0.08],
  over: [3.35, 0.18, 0.135],
  bored: [5.2, 0.85, 0.035],
  theater: [3.9, 0.32, 0.15],
};
const normal = [4.1, 0.28, 0.085] as const;
const manner = (personality?: string) =>
  personality && Object.hasOwn(habits, personality) ? habits[personality]! : normal;
export type Eyes = 0 | 1 | -1 | 2 | 3;
type Point = { x: number; z: number };
/** Clock based, so seeking to the same instant restores the same expression. */
export function eyeState(
  t: number,
  seed: number,
  at: Point,
  yaw: number,
  target: Point,
  personality?: string,
): Eyes {
  const [period, glance] = manner(personality);
  const offset = (Math.imul(seed, 0x9e3779b1) >>> 0) / 4294967296;
  const phase = t + offset * period;
  const p = phase % period;
  if (p < 0.16) return p < 0.045 || p > 0.112 ? 2 : 3;
  const dx = target.x - at.x,
    dz = target.z - at.z;
  if (dx * dx + dz * dz > 100) return 0;
  if (p > 1.1 && p < 1.1 + glance) return Math.floor(phase / period) % 2 ? -1 : 1;
  const angle = wrapAngle(Math.atan2(dx, dz) - yaw);
  return Math.abs(angle) < 0.21 || Math.abs(angle) > 1.9 ? 0 : angle > 0 ? 1 : -1;
}
export function listenNod(elapsed: number, personality?: string) {
  const p = (elapsed - 0.18) / (personality === 'bored' ? 0.72 : 0.46);
  return p <= 0 || p >= 1 ? 0 : manner(personality)[2] * Math.sin(Math.PI * p) ** 2;
}
