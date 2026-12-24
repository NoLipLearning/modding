import { POSES } from '@ci/sim';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createWorldViews, type WorldViews } from '../src/views';

/** Medics looked back over their own spine at somebody behind them (found by tools/motion). */
let views: WorldViews;
beforeAll(() => {
  const ctx = new Proxy(
    {},
    { get: () => () => ({ addColorStop() {}, data: [], width: 1 }), set: () => true },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no models here')));
  views = createWorldViews(CATALOG.levels['neighborhood']!, 1);
});
afterAll(() => vi.unstubAllGlobals());

describe('a neck', () => {
  it.each([-1, 1])('stops where a neck stops, whatever the pose and the eyes ask for (side %i)', (side) => {
    const h = views.bodyHit({ kind: 'driver', id: 'driver' } as never)!;
    const pose = POSES.idle.slice();
    pose[5] = 1.1 * side;
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const lookAt = { x: 3 * side, y: 1.5, z: -2 };
      h.applyLivePose(pose, { t: i / 30, x: 0, z: 0, yaw: 0, lookAt });
      most = Math.max(most, Math.abs(h.pivots.neck!.rotation.y));
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(1.3);
  });
});
