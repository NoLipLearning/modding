import { POSES } from './skeleton';
import type { World } from './types';

/**
 * Getting up off the ground, for everyone who isn't a suspect or a firefighter (they have their own way up):
 * hands and knees, one foot planted, a push off the knee, and only then on with whatever they were about to do.
 * They used to be on their feet, hands in the air and facing the other way, within half a second.
 */
export const RISING = {
  /** Seconds from hands and knees to standing. */
  secs: 1.35,
  /** Shares of that: they stay down on all fours, and by when they are up on one knee. */
  crawl: 0.18,
  knee: 0.55,
} as const;
export type Rising = { at: number; x: number; z: number; yaw: number };
/** Lower than this (hips) is not standing: from all fours straight to it, no need for the knee. */
const LOW = 0.75;

type Somebody = { pos: { x: number; z: number }; yaw: number };

export function startRising(world: World, id: string, who: Somebody): void {
  (world.rising ??= {})[id] = { at: world.t, x: who.pos.x, z: who.pos.z, yaw: who.yaw };
}

const ease = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};
const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + ((b[i] ?? 0) - v) * k);

/** How far up they are `u` (0 to 1) of the way through, when they are on their way to `want`. */
export function risingPose(want: readonly number[], u: number): number[] {
  const { crawl, knee } = RISING;
  if ((want[0] ?? 1) < LOW) return mix(POSES.crawl, want, ease((u - crawl) / (1 - crawl)));
  return u < knee
    ? mix(POSES.crawl, POSES.getUp, ease((u - crawl) / (knee - crawl)))
    : mix(POSES.getUp, want, ease((u - knee) / (1 - knee)));
}

/** How far through getting up somebody is, 0 to 1, if they are. */
export function risingNow(world: World, id: string): number | undefined {
  const r = world.rising?.[id];
  return r && (world.t - r.at) / RISING.secs;
}

/** For those whose poses go by name: which one it is now. */
export function risingName(world: World, id: string): 'crawl' | 'getUp' | undefined {
  const u = risingNow(world, id);
  return u === undefined ? undefined : u < 0.3 ? 'crawl' : u < 0.7 ? 'getUp' : undefined;
}

/** One tick, after everybody has moved: whoever is getting up stays on that spot until they are. */
export function stepRising(
  world: World,
  find: (id: string) => { who: Somebody & { pose?: number[] | string }; down: boolean } | undefined,
): void {
  if (!world.rising) return;
  for (const [id, r] of Object.entries(world.rising)) {
    const p = find(id);
    const u = (world.t - r.at) / RISING.secs;
    if (!p || p.down || u >= 1) {
      delete world.rising[id];
      continue;
    }
    // Put somewhere else altogether (the stretcher, a new call): not theirs to undo.
    if (Math.hypot(p.who.pos.x - r.x, p.who.pos.z - r.z) > 1) {
      delete world.rising[id];
      continue;
    }
    p.who.pos.x = r.x;
    p.who.pos.z = r.z;
    if (u < RISING.knee) p.who.yaw = r.yaw;
    if (Array.isArray(p.who.pose)) p.who.pose = risingPose(p.who.pose, u);
  }
  if (!Object.keys(world.rising).length) delete world.rising;
}
