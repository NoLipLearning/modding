import type { Quality } from './quality';

const LADDER: readonly Quality[] = ['low', 'medium', 'high'];

/** Target frame time (ms): 60 fps. */
export const FRAME_BUDGET_MS = 1000 / 60;

/** One frame longer than this (ms), and not the next one too, is a stall. */
const STALL_MS = 80;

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
 * after any change so one hitch can't make it flip back and forth. A preset that turned out too heavy is
 * not tried again for a minute, then two, then four: every change stalls the picture for a moment, and
 * a machine between two presets went up and down all evening (Eric's report 589).
 */
export function createPerfGovernor(start: Quality, budgetMs = FRAME_BUDGET_MS): PerfGovernor {
  let q = start;
  let avg = budgetMs;
  let over = 0;
  let under = 0;
  let cooldown = 0;
  let stalled = false;
  /** Seconds played, and for each preset that was too heavy: until when it is left alone, and for how long. */
  let t = 0;
  const heavy = new Map<Quality, { until: number; wait: number }>();
  return {
    frame(ms) {
      const dt = Math.min(ms, 250) / 1000; // a tab switch isn't a slow frame
      t += dt;
      // A stall (a door opening on a new place) says nothing about how heavy the picture is.
      const alone = ms > STALL_MS && !stalled;
      stalled = ms > STALL_MS;
      if (alone) return null;
      avg += (Math.min(ms, 250) - avg) * 0.05;
      cooldown = Math.max(0, cooldown - dt);
      over = avg > budgetMs * 1.15 ? over + dt : 0;
      under = avg < budgetMs * 0.6 ? under + dt : 0;
      if (cooldown > 0) return null;
      const i = LADDER.indexOf(q);
      let next: Quality | null = null;
      const up = LADDER[i + 1];
      if (over >= 2 && i > 0) {
        next = LADDER[i - 1]!;
        const wait = Math.min(960, (heavy.get(q)?.wait ?? 30) * 2);
        heavy.set(q, { until: t + wait, wait });
      } else if (under >= 8 && up && t >= (heavy.get(up)?.until ?? 0)) next = up;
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
      // The ladder stops at High; Ultra is a fixed choice only.
      q = nq === 'ultra' ? 'high' : nq;
      avg = budgetMs;
      over = under = cooldown = 0;
      heavy.clear();
    },
  };
}

/** Renderer names that mean no real GPU: Auto starts these on Low. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render|softpipe/i;

/**
 * Auto's first guess, from how long one drawn frame took (ms of CPU + GPU work, not the vsync
 * interval, which hides a fast GPU) with the Medium preset on, and the GPU's name when known.
 */
export function presetFromProbe(workMs: number, gpuName = ''): Quality {
  if (SOFTWARE.test(gpuName)) return 'low';
  if (workMs < 5) return 'high';
  if (workMs < 14) return 'medium';
  return 'low';
}

/** Collects frame work times (ms); after `warmup` + `frames` it answers once with their median. */
export function createProbe(frames = 45, warmup = 15) {
  const t: number[] = [];
  let n = 0;
  let done = false;
  return {
    get done() {
      return done;
    },
    feed(ms: number): number | null {
      if (done) return null;
      if (n++ < warmup) return null;
      // A tab switch or a stall is not the GPU's speed: skip the outliers' worst.
      t.push(Math.min(ms, 250));
      if (t.length < frames) return null;
      done = true;
      const sorted = [...t].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)]!;
    },
  };
}
