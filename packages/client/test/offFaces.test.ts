import { describe, expect, test } from 'vitest';
import type { World } from '@ci/sim';
import { createWorld } from '@ci/sim';
import { incidentById, levelById } from '../src/content';
import { drawQuick, type Quick } from '../src/hud/quick';
import { clearSpot } from '../src/hud/offFaces';
import type { Box } from '../src/hud/outline';

/** The panel the talk list is drawn on, for a face at a place on the screen. */
function panel(w: World, faces: Box[], leftTaken = false, spot = 0) {
  const plates: Box[] = [];
  const own: Record<string, unknown> = {
    measureText: (t: string) => ({ width: t.length * 9 }),
    roundRect: (x: number, y: number, wd: number, h: number) =>
      plates.push({ x0: x, y0: y, x1: x + wd, y1: y + h }),
  };
  const ctx = new Proxy(own, {
    get: (t, k) => (k in t ? t[k as string] : () => {}),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  const q = { lines: ['calm', 'explain', 'hands', 'ground'], sel: 0, spot } as unknown as Quick;
  drawQuick(ctx, w, q, 480, 'T', false, faces, leftTaken);
  return { box: plates[0]!, spot: q.spot };
}
const over = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('the talk list stays off faces', () => {
  const inc = incidentById('hedge-feud');
  const w = createWorld(levelById(inc.level), inc, { seed: 1, twists: 'none', driverMode: 'comply' });

  test('wherever somebody in front of you has their face', () => {
    let near = 0;
    for (let x = 200; x <= 1080; x += 40)
      for (let y = 200; y <= 460; y += 40) {
        const face = { x0: x - 110, x1: x + 110, y0: y - 130, y1: y + 130 };
        const { box } = panel(w, [face]);
        if (over(panel(w, []).box, face)) near++;
        expect(over(box, face), `face at ${x},${y}`).toBe(false);
        expect(box.x0).toBeGreaterThanOrEqual(0);
        expect(box.x1).toBeLessThanOrEqual(1280);
      }
    expect(near).toBeGreaterThan(20); // the old place was over the face this often
  });

  test('not on the controls list, and it does not hop about while a head nods', () => {
    const face = { x0: 640, x1: 860, y0: 250, y1: 500 };
    expect(panel(w, [face], true).box.x0).toBeGreaterThan(640);
    const { spot } = panel(w, [face]);
    const nod = { ...face, y0: face.y0 - 6, y1: face.y1 - 6 };
    expect(panel(w, [nod], false, spot).spot).toBe(spot);
  });

  test('no free place: the one that covers least', () => {
    const spots = [
      { x: 0, y: 0 },
      { x: 90, y: 0 },
    ];
    expect(clearSpot(spots, 100, 100, [{ x0: 0, y0: 0, x1: 110, y1: 100 }])).toBe(1);
  });
});
