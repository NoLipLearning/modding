import type { Frame } from '@ci/sim';

/**
 * Watching while out (plan O4): once your officer is out for the call, the bodycam switches to a
 * partner's, and a click moves on to the next one. Pure helpers; `play.ts` owns the camera.
 */

/** Officer `i`'s frame (the host is `f.officer`, the rest are `f.others` in order). */
export function frameOf(f: Frame, i: number): Frame['officer'] | undefined {
  return i === 0 ? f.officer : f.others?.[i - 1];
}

/** You are out (not just down, waiting for a revive): the call goes on without you. */
export const isOut = (own: Frame['officer']): boolean => !own.alive && !own.lying;

/**
 * The partner to watch: `current` while they are still up, else the next one up after it, going
 * round (`step` 1 moves on by one). -1 when nobody else is up.
 */
export function watchTarget(f: Frame, me: number, current: number, step = 0): number {
  const n = 1 + (f.others?.length ?? 0);
  const up = (i: number) => i !== me && !!frameOf(f, i)?.alive;
  if (step === 0 && current >= 0 && up(current)) return current;
  const from = current >= 0 ? current : me;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (up(i)) return i;
  }
  return -1;
}

/** Where a partner's bodycam sits: chest height on them, facing where they face. */
export function partnerEye(o: Frame['officer']): { x: number; y: number; z: number } {
  return { x: o.pos.x, y: o.pos.y + (o.seated ? 1.12 : o.crouch ? 0.92 : 1.35), z: o.pos.z };
}
