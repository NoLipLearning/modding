import {
  createShift,
  emptyInput,
  shiftHash,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
} from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Co-op determinism check (plan 16, rule 8), shared by every step: build two identical patrol
 * shifts, give both the same inputs, and make sure `shiftHash` matches every 30 ticks (one second).
 * Throws on the first drift, saying when. Returns the two shifts so a test can look further (for
 * example at the brains, which the hash does not cover yet because nothing reads them).
 */
export type TwinInputs = (shift: Shift, tick: number) => PlayerInput[];

const idle: TwinInputs = (s) => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));

export function twinRun(
  seed: number,
  seconds: number,
  inputsFn: TwinInputs = idle,
  levelId = 'neighborhood',
): { a: Shift; b: Shift; hashes: string[] } {
  const level = CATALOG.levels[levelId]!;
  const make = (): Shift =>
    createShift(level, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
  const a = make();
  const b = make();
  const hashes: string[] = [];
  const ticks = Math.round(seconds * 30);
  for (let i = 1; i <= ticks; i++) {
    // Inputs are made from the first shift and handed to both as separate copies.
    const inputs = inputsFn(a, i);
    stepShift(a, inputs);
    stepShift(
      b,
      inputs.map((x) => ({ ...x })),
    );
    if (i % 30 === 0) {
      const ha = shiftHash(a);
      const hb = shiftHash(b);
      hashes.push(ha);
      if (ha !== hb)
        throw new Error(`seed ${seed}: shifts drifted at ${(i / 30).toFixed(0)} s (${ha} vs ${hb})`);
    }
  }
  return { a, b, hashes };
}
