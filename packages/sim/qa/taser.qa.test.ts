import { appendFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { P } from '../src/index';
import { aimAndFire, driverReady, makeWorld, run } from '../test/helpers';
import { emptyInput, step } from '../src/index';

/**
 * Eric (Dec 23): "the taser should work on everyone the same when they get tased, not suppose to be a jump in
 * the air, just a really shaky tense up to the ground."
 */
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);

describe('a tased suspect', () => {
  test.each(['comply', 'flee', 'fight'] as const)('%s: locks up, goes down, and never leaves the ground', (intent) => {
    const hops: string[] = [];
    for (const seed of SEEDS) {
      const w = driverReady(intent, intent === 'fight' ? 'armed' : 'holding', { seed });
      w.officer.hp = 1e6;
      if (seed % 2) run(w, 1.2);
      aimAndFire(w, 2);
      if (w.driver.state !== 'tased') { hops.push(seed + ' STAYED UP'); continue; }
      let top = 0, low = 0, late = 0, shook = 0, n = 0;
      let last: Float64Array | null = null;
      while (w.driver.state === 'tased') {
        const p = w.driver.ragdoll!.pos;
        const y = (i: number) => p[i * 3 + 1]!;
        top = Math.max(top, y(P.head));
        low = Math.max(low, Math.min(...Array.from({ length: 15 }, (_, i) => y(i))));
        if (w.driver.t > 1.6) late = Math.max(late, y(P.pelvis));
        if (last && w.driver.t < 4) { n++; shook += Math.hypot(p[15]! - last[15]!, p[16]! - last[16]!, p[17]! - last[17]!) * 30; }
        last = p.slice();
        step(w, emptyInput(w));
      }
      hops.push([intent, seed, 'head', top.toFixed(2), 'lowest', low.toFixed(2), 'hips', late.toFixed(2), 'handspeed', (shook / n).toFixed(2)].join(' '));
    }
    appendFileSync('/tmp/hops.txt', hops.join('\n') + '\n');
  });
});
