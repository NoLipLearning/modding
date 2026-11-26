import type { Quality } from './quality';

const LADDER: readonly Quality[] = ['low', 'medium', 'high'];

/** Target frame time (ms): 60 fps. */
export const FRAME_BUDGET_MS = 1000 / 60;

export type PerfGovernor = {
  /** Feed one frame's time (ms). Returns a new preset when it should change, else null. */
  frame(ms: number): Quality | null;
  readonly avgMs: number;
  readonly quality: Quality;
  reset(q: Quality): void;
};

/**
 * Keeps the frame time inside the budget by moving between presets ("Auto" graphics).
 * Steps down after 2 s over budget, steps up after 8 s comfortably under it, and waits 4 s
 * after any change so one hitch can't make it flip back and forth.
 */
export function createPerfGovernor(start: Quality, budgetMs = FRAME_BUDGET_MS): PerfGovernor {
  let q = start;
  let avg = budgetMs;
  let over = 0;
  let under = 0;
  let cooldown = 0;
  return {
    frame(ms) {
      const dt = Math.min(ms, 250) / 1000; // a tab switch isn't a slow frame
      avg += (Math.min(ms, 250) - avg) * 0.05;
      cooldown = Math.max(0, cooldown - dt);
      over = avg > budgetMs * 1.15 ? over + dt : 0;
      under = avg < budgetMs * 0.6 ? under + dt : 0;
      if (cooldown > 0) return null;
      const i = LADDER.indexOf(q);
      let next: Quality | null = null;
      if (over >= 2 && i > 0) next = LADDER[i - 1]!;
      else if (under >= 8 && i < LADDER.length - 1) next = LADDER[i + 1]!;
      if (!next) return null;
      q = next;
      over = under = 0;
      cooldown = 4;
      return q;
    },
    get avgMs() {
      return avg;
    },
    get quality() {
      return q;
    },
    reset(nq) {
      q = nq;
      avg = budgetMs;
      over = under = cooldown = 0;
    },
  };
}
