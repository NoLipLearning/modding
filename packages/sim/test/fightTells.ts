import { expect, test } from 'vitest';
import { chaosBot, createWorld, isFinished, step } from '../src/index';
import { TELL_S } from '../src/combat';
import { CATALOG } from './content';

/** Fighting feel (W13), every call: one file for each seed, so they run side by side. */
export function fightTells(seed: number): void {
  test('across every call, an armed suspect shows it for at least 0.6 s before the first shot or swing', () => {
    let seen = 0;
    for (const inc of CATALOG.incidents) {
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed,
        driverMode: 'fight',
        twists: 'random',
      });
      const bot = chaosBot(seed);
      for (let i = 0; i < 60 * 30 && !isFinished(w); i++) step(w, bot(w, 0));
      const first = new Map<number, { tell?: number; act?: number }>();
      for (const e of w.events) {
        const r = first.get(e.si ?? 0) ?? {};
        if ((e.type === 'reach' || e.type === 'reveal') && r.tell === undefined) r.tell = e.t;
        if (((e.type === 'shot' && e.by === 'driver') || e.type === 'stab') && r.act === undefined)
          r.act = e.t;
        first.set(e.si ?? 0, r);
      }
      for (const [si, r] of first) {
        if (r.act === undefined) continue;
        seen++;
        const gap = r.tell === undefined ? -1 : r.act - r.tell;
        expect({ call: inc.id, seed, si, ok: gap >= TELL_S - 1e-6 }).toEqual({
          call: inc.id,
          seed,
          si,
          ok: true,
        });
      }
    }
    // Somebody shoots with every seed, so no file passes by seeing nothing.
    expect(seen).toBeGreaterThan(0);
  }, 300_000);
}
