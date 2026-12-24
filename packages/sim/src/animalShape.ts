import type { AnimalPart, Vec3 } from '@ci/shared';
import { normalize } from '@ci/shared';

/**
 * Where an animal can be hit: a capsule for its head, its body, its tail and each leg, in the pose it is
 * in. The raccoons (`critters.ts`) and the K9 (`k9Hurt.ts`) share it. Sizes were measured off the bodies
 * the client draws, and `packages/client/test/animalShape.test.ts` keeps them on top of each other.
 */
/** On all fours; upright on its behind; the dog's sit; flat on the ground. */
export type Stance = 'stand' | 'up' | 'sit' | 'down';
type P = readonly [number, number, number];
type Shape = readonly (readonly [AnimalPart, P, P, number])[];

/** Both legs of a pair: 0 and 1 in front, 2 and 3 behind, the odd one on +x. */
const pair = (
  n: 0 | 2,
  x: number,
  top: readonly [number, number],
  foot: readonly [number, number],
  r: number,
) =>
  ([-1, 1] as const).map(
    (d, i) => [`leg${n + i}` as AnimalPart, [d * x, ...top], [d * x, ...foot], r] as const,
  );

export const RACCOON: Record<Exclude<Stance, 'sit'>, Shape> = {
  stand: [
    ['head', [0, 0.33, 0.2], [0, 0.32, 0.29], 0.1],
    ['body', [0, 0.22, -0.13], [0, 0.225, 0.1], 0.12],
    ...pair(0, 0.072, [0.17, 0.09], [0.04, 0.1], 0.038),
    ...pair(2, 0.085, [0.17, -0.14], [0.04, -0.16], 0.04),
    ['tail', [0, 0.23, -0.28], [0, 0.14, -0.56], 0.055],
  ],
  up: [
    ['head', [0, 0.46, 0.06], [0, 0.45, 0.13], 0.1],
    ['body', [0, 0.13, -0.08], [0, 0.32, 0.03], 0.12],
    ...pair(0, 0.05, [0.33, 0.06], [0.33, 0.13], 0.038),
    ...pair(2, 0.095, [0.09, 0], [0.04, -0.05], 0.04),
    ['tail', [0, 0.1, -0.22], [0, 0.06, -0.5], 0.055],
  ],
  // Which way it came to rest is the picture's business: this covers it either way up.
  down: [
    ['head', [0, 0.1, 0.17], [0, 0.1, 0.26], 0.1],
    ['body', [0, 0.11, -0.13], [0, 0.11, 0.1], 0.15],
    ['tail', [0, 0.06, -0.28], [0, 0.05, -0.55], 0.055],
  ],
};

export const DOG: Record<Exclude<Stance, 'up'>, Shape> = {
  stand: [
    ['head', [0, 0.62, 0.34], [0, 0.57, 0.52], 0.12],
    ['body', [0, 0.46, 0.18], [0, 0.52, 0.27], 0.09],
    ['body', [0, 0.37, -0.22], [0, 0.37, 0.12], 0.135],
    ...pair(0, 0.09, [0.33, 0.18], [0.05, 0.17], 0.05),
    ...pair(2, 0.095, [0.3, -0.2], [0.05, -0.26], 0.055),
    ['tail', [0, 0.37, -0.31], [0, 0.15, -0.44], 0.06],
  ],
  sit: [
    ['head', [0, 0.72, 0.14], [0, 0.69, 0.32], 0.12],
    ['body', [0, 0.17, -0.14], [0, 0.46, 0.04], 0.135],
    ...pair(0, 0.09, [0.4, 0.09], [0.05, 0.15], 0.05),
    ...pair(2, 0.12, [0.14, 0], [0.05, 0.02], 0.055),
    ['tail', [0, 0.1, -0.26], [0, 0.07, -0.5], 0.055],
  ],
  down: [
    ['head', [0, 0.13, 0.32], [0, 0.12, 0.5], 0.12],
    ['body', [0, 0.14, -0.22], [0, 0.14, 0.14], 0.17],
    ['tail', [0, 0.06, -0.33], [0, 0.05, -0.55], 0.055],
  ],
};

export type AnimalHit = { t: number; part: AnimalPart; n: Vec3 };
/** `ray` is the capsule test of `raycast.ts`: how far along the shot, or below zero. */
type RayTest = (ro: Vec3, rd: Vec3, a: Vec3, b: Vec3, r: number) => number;

/** The first part of one animal a shot reaches, or null. */
export function hitAnimal(
  ray: RayTest,
  ro: Vec3,
  rd: Vec3,
  shape: Shape,
  at: { x: number; y: number; z: number; yaw: number; size: number },
): AnimalHit | null {
  // Most are nowhere near the shot: one ball round the whole of it first.
  const mid = { x: at.x - ro.x, y: at.y + 0.3 * at.size - ro.y, z: at.z - ro.z };
  const along = mid.x * rd.x + mid.y * rd.y + mid.z * rd.z;
  const reach = 0.85 * at.size;
  if (along < -reach || mid.x ** 2 + mid.y ** 2 + mid.z ** 2 - along ** 2 > reach ** 2) return null;
  const s = Math.sin(at.yaw) * at.size;
  const c = Math.cos(at.yaw) * at.size;
  const put = (p: P): Vec3 => ({
    x: at.x + p[0] * c + p[2] * s,
    y: at.y + p[1] * at.size,
    z: at.z - p[0] * s + p[2] * c,
  });
  let best: AnimalHit | null = null;
  for (const [part, p, q, r] of shape) {
    const a = put(p);
    const b = put(q);
    const t = ray(ro, rd, a, b, r * at.size);
    if (t < 0 || (best && t >= best.t)) continue;
    const h = { x: ro.x + rd.x * t, y: ro.y + rd.y * t, z: ro.z + rd.z * t };
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const k = Math.max(
      0,
      Math.min(
        1,
        ((h.x - a.x) * ab.x + (h.y - a.y) * ab.y + (h.z - a.z) * ab.z) / (ab.x ** 2 + ab.y ** 2 + ab.z ** 2),
      ),
    );
    const n = normalize({ x: h.x - a.x - ab.x * k, y: h.y - a.y - ab.y * k, z: h.z - a.z - ab.z * k });
    best = { t, part, n };
  }
  return best;
}

/** The three ways a hit counts, for the animals: what kills, what cripples, what only stings. */
export const partKind = (p: AnimalPart): 'head' | 'body' | 'tail' | 'leg' =>
  p.startsWith('leg') ? 'leg' : (p as 'head' | 'body' | 'tail');
