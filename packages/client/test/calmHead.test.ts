import { describe, expect, it } from 'vitest';
import { createActor, type Input } from '../src/render/faceActing';

/** The times the head turns back the other way by more than `by` radians. */
function turns(at: number[], by: number): number[] {
  const out: number[] = [];
  let far = at[0]!;
  let way = 0;
  at.forEach((v, i) => {
    if (way && (v - far) * way > 0) far = v;
    else if (Math.abs(v - far) > by) {
      if (way) out.push(i / 60);
      way = Math.sign(v - far);
      far = v;
    }
  });
  return out;
}

// Reported Dec 23: a man waiting for his ticket rocked his head from side to side, once a second.
describe('somebody who is calm and has nothing to say', () => {
  it('keeps the head still: no rocking from side to side, whoever they are', () => {
    const worst = { n: 0, seed: 0, how: '' };
    for (let seed = 1; seed <= 16; seed++) {
      const a = createActor(seed);
      const input: Input = { mood: 'calm' };
      const yaw: number[] = [];
      const roll: number[] = [];
      for (let i = 0; i < 60 * 30; i++) {
        const o = a.update(1 / 60, input);
        yaw.push(o.yaw);
        roll.push(o.roll);
      }
      for (const [how, v] of [
        ['yaw', yaw],
        ['roll', roll],
      ] as const) {
        const at = turns(v.slice(60), 0.04);
        // The most back-and-forths in any five seconds.
        const n = Math.max(0, ...at.map((t) => at.filter((u) => u >= t && u < t + 5).length));
        if (n > worst.n) Object.assign(worst, { n, seed, how });
      }
    }
    expect(worst.n, `seed ${worst.seed}, ${worst.how}`).toBeLessThanOrEqual(2);
  });
});
