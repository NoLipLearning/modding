import { describe, expect, test } from 'vitest';
import { step, emptyInput, type World } from '../src/index';
import { JUMP } from '../src/jump';
import { makeWorld } from './helpers';

/** Plan 13 step 4: hop, climb low things, never over a real wall. */

/** A world with a block of height `h` just in front of the officer, who faces it. */
function withBlock(h: number): World {
  const w = makeWorld({ seed: 4 });
  const o = w.officer;
  o.yaw = 0; // facing -z
  const z0 = o.pos.z - 0.9;
  const box = { minX: o.pos.x - 1, maxX: o.pos.x + 1, minZ: z0 - 3, maxZ: z0 };
  w.level = {
    ...w.level,
    solids: [...w.level.solids, box],
    colliders: [
      ...w.level.colliders,
      { center: { x: o.pos.x, y: h / 2, z: z0 - 1.5 }, half: { x: 1, y: h / 2, z: 1.5 }, tag: 'test' },
    ],
  };
  return w;
}

const fwd = (w: World, jump = false) => ({ ...emptyInput(w), yaw: 0, pitch: 0, move: { x: 0, z: 1 }, jump });

describe('jump (plan 13)', () => {
  test('a hop rises about 0.36 m and lands again', () => {
    const w = makeWorld({ seed: 4 });
    let top = 0;
    step(w, { ...emptyInput(w), jump: true });
    for (let i = 0; i < 40; i++) {
      step(w, { ...emptyInput(w), jump: true });
      top = Math.max(top, w.officer.pos.y);
    }
    expect(top).toBeGreaterThan(0.28);
    expect(top).toBeLessThan(0.42);
    expect(w.officer.pos.y).toBe(0);
    // Holding the key does not bunny-hop.
    expect(w.events.filter((e) => e.type === 'jump').length).toBe(1);
  });

  test('climbs a 1 m wall but never a 1.5 m one', () => {
    const low = withBlock(1);
    for (let i = 0; i < 10; i++) step(low, fwd(low));
    step(low, fwd(low, true));
    expect(low.events.some((e) => e.type === 'mantle')).toBe(true);
    for (let i = 0; i < 20; i++) step(low, fwd(low));
    expect(low.officer.pos.y).toBeCloseTo(1, 1);

    const high = withBlock(1.5);
    const z = high.officer.pos.z;
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 8; i++) step(high, fwd(high));
      step(high, fwd(high, true));
      for (let i = 0; i < 15; i++) step(high, fwd(high));
    }
    expect(high.officer.pos.y).toBe(0);
    expect(high.officer.pos.z).toBeGreaterThan(z - 0.9);
  });

  test('a press just before landing still jumps (forgiveness)', () => {
    const w = makeWorld({ seed: 4 });
    step(w, { ...emptyInput(w), jump: true });
    // Wait until about to land, press, and it hops again on touchdown.
    while (w.officer.pos.y > 0.05 || (w.officer.jump?.vy ?? 0) > 0) step(w, emptyInput(w));
    step(w, { ...emptyInput(w), jump: true });
    for (let i = 0; i < 6; i++) step(w, emptyInput(w));
    expect(w.events.filter((e) => e.type === 'jump').length).toBe(2);
    expect(JUMP.buffer).toBeGreaterThan(0);
  });
});
