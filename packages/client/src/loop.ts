import { DT } from '@ci/sim';

/** Fixed-step accumulator: runs whole sim ticks for elapsed real time, returns the blend factor. */
export function createFixedLoop(tick: () => void, maxSteps = 5) {
  let acc = 0;
  return {
    /** `held`: paused. Nothing moves, not even the blend between two ticks. */
    advance(dt: number, held = false): number {
      if (held) return acc / DT;
      acc = Math.min(acc + dt, DT * maxSteps);
      while (acc >= DT) {
        tick();
        acc -= DT;
      }
      return acc / DT;
    },
    reset() {
      acc = 0;
    },
  };
}
