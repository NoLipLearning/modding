import { buildCatalog } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src';
import { carSolid } from '../src/ragdoll/carSolid';
import { contentFolder } from '../test/content';

/** Eric, Dec 24: nothing passes through anything. The raccoons go round cars and people's legs. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));

/** How far a spot is inside a parked car (m), or 0. */
const inCar = (w: World, p: { x: number; z: number }): number =>
  Math.max(
    0,
    ...w.cars
      .filter((c) => Math.abs(c.speed) < 0.5)
      .map((c) => {
        const { low, long } = carSolid(c);
        const [dx, dz] = [p.x - c.pos.x, p.z - c.pos.z];
        const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
        return Math.min(low - Math.abs(dx * k - dz * s), long - Math.abs(dx * s + dz * k));
      }),
  );

describe('the raccoons keep out of cars and people', () => {
  // Before: 91 cm inside the car, 21 cm from the middle of the officer, 2.2 pairs in each other at any time.
  test('raccoons run round the parked police car, round the officer and round each other', () => {
    const call = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
    const w = createWorld(REAL.levels[call.level]!, call, { seed: 3, driverMode: 'asHappened' });
    let [car, legs, pairs, looks] = [0, 9, 0, 0];
    for (let i = 0; i < 45 * 30; i++) {
      if (i === 40) w.mission.flags.push('flood');
      w.officer.hp = 100;
      step(w, emptyInput(w));
      if (i % 5) continue;
      looks++;
      const up = w.critters!.list.filter((c) => !['dead', 'leap', 'down'].includes(c.st));
      for (const c of up) {
        const nose = { x: c.x + Math.sin(c.yaw) * 0.3 * c.size, z: c.z + Math.cos(c.yaw) * 0.3 * c.size };
        car = Math.max(car, inCar(w, c), inCar(w, nose));
        // One that has just come down is let off its leap.
        if (w.t - c.at > 0.1) legs = Math.min(legs, Math.hypot(c.x - w.officer.pos.x, c.z - w.officer.pos.z));
      }
      for (const [n, a] of up.entries())
        for (const b of up.slice(n + 1))
          if (0.24 * (a.size + b.size) - Math.hypot(a.x - b.x, a.z - b.z) > 0.15) pairs++;
    }
    const got = `car ${car.toFixed(2)} legs ${legs.toFixed(2)} pairs ${(pairs / looks).toFixed(2)}`;
    expect(car, got).toBeLessThan(0.08);
    expect(legs, got).toBeGreaterThan(0.3);
    expect(pairs / looks, got).toBeLessThan(0.6);
  });
});
