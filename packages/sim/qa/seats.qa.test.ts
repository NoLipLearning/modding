import { describe, expect, it } from 'vitest';
import { levelGeometry } from '@ci/shared';
import { offStreet, shiftWorld } from '../src/index';
import { lifePose, placesOf } from '../src/brain/life';
import { forwardKinematics, POSES } from '../src/skeleton';
import { hood, roam, step } from './roam';

/**
 * Eric, Dec 26: free roam won't look good until people don't clip and touch the world properly. On a bench people
 * held a steering wheel that wasn't there, and at the picnic table they sat in the middle of the table top.
 */
describe('people sit on seats', () => {
  const seats = placesOf(hood).all.filter((p) => p.acts.includes('sit'));

  it('knows a bench, a picnic table and the bus stop', () => {
    expect(new Set(seats.map((p) => p.kind))).toEqual(new Set(['bench', 'table', 'bus']));
  });

  it('hands rest on the knees, not on a wheel', () => {
    const k = forwardKinematics(POSES.seated, { x: 0, y: 0, z: 0 }, 0);
    for (const [hand, knee] of [
      [k.handL, k.kneeL],
      [k.handR, k.kneeR],
    ] as const)
      expect(hand.p.y - knee.p.y).toBeLessThan(0.25);
  });

  it('nobody sits in the middle of a table', () => {
    for (const p of seats.filter((q) => q.kind === 'table')) {
      const table = hood.props.find(
        (q) => q.params?.model === 'picnic_table' && Math.hypot(q.pos.x - p.spot.x, q.pos.z - p.spot.z) < 2,
      )!;
      // The top is 36 cm to each side of the middle.
      expect(Math.hypot(table.pos.x - p.spot.x, table.pos.z - p.spot.z)).toBeGreaterThan(0.6);
    }
  });

  it.each([1, 2])('on the street nobody stands inside a bench or a table (shift %i)', (seed) => {
    const s = roam(seed);
    const props = levelGeometry(shiftWorld(s).level).colliders.filter(
      (c) => c.tag === 'streetprop' && c.half.y < 0.6,
    );
    const standing: string[] = [];
    for (let i = 0; i < 30 * 100; i++) {
      step(s);
      if (i % 15) continue;
      for (const w of shiftWorld(s).walkers) {
        if (offStreet(w) || w.post || w.down) continue;
        if (lifePose(w) === 'seated') continue;
        // On the way to a seat, or getting up from one.
        if (w.life?.phase === 'spur' || w.life?.phase === 'back') continue;
        for (const c of props)
          if (Math.abs(w.pos.x - c.center.x) < c.half.x && Math.abs(w.pos.z - c.center.z) < c.half.z)
            standing.push(`${w.life?.phase} ${w.pos.x.toFixed(1)}, ${w.pos.z.toFixed(1)}`);
      }
    }
    expect(standing).toEqual([]);
  });
});
