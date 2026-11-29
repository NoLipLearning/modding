import { expect, test } from 'vitest';
import { createLife } from '../src/render/life';

/** Drives one body from a raised-arm pose to a lowered one, stepping `dt` seconds per frame. */
function swing(dt: number): number {
  const life = createLife(1);
  const up = Array.from({ length: 20 }, () => 0);
  const down = up.map((_, i) => (i >= 6 && i <= 11 ? -1.5 : 0));
  const f = (t: number) => ({ t, x: 0, z: 0, yaw: 0, lookAt: null });
  life.apply(up, f(0));
  let worst = 0;
  for (let t = dt; t < 3; t += dt) {
    const out = life.apply(down, f(t));
    for (let i = 6; i <= 11; i++) worst = Math.max(worst, Math.abs(out[i]!));
  }
  return worst;
}

test('arms ease to a new pose without overshooting, even when a frame covers a lot of time', () => {
  // 60 fps live play, the replay at 4x, and a slow frame at 4x.
  for (const dt of [1 / 60, 4 / 60, 0.25]) expect(swing(dt)).toBeLessThanOrEqual(1.5 + 0.06);
});
