import { describe, expect, test } from 'vitest';
import { makeWorld, run, level } from './helpers';

function distToAabb(x: number, z: number, b: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  const nx = Math.max(b.minX, Math.min(b.maxX, x));
  const nz = Math.max(b.minZ, Math.min(b.maxZ, z));
  return Math.hypot(x - nx, z - nz);
}

describe('officer movement', () => {
  test('walking forward for 2 s covers about 5 m', () => {
    const w = makeWorld();
    const z0 = w.officer.pos.z;
    run(w, 2, { move: { x: 0, z: 1 }, yaw: Math.PI });
    expect(w.officer.pos.z - z0).toBeGreaterThan(4.4);
    expect(w.officer.pos.z - z0).toBeLessThan(5.6);
  });

  test('walking into the sedan never ends up inside it', () => {
    const w = makeWorld();
    w.officer.pos = { x: -2.5, y: 0, z: 7 };
    const sedanSolid = level.solids.find((s) => s.minX < -4.6 && s.maxX > -4.6 && s.minZ < 7 && s.maxZ > 7)!;
    for (let i = 0; i < 90; i++) {
      run(w, 1 / 30, { move: { x: 1, z: 0 }, yaw: Math.PI });
      expect(distToAabb(w.officer.pos.x, w.officer.pos.z, sedanSolid)).toBeGreaterThanOrEqual(0.35 - 1e-6);
    }
  });

  test('sprint applies only when moving forward and not aiming', () => {
    const fwd = makeWorld();
    const z0 = fwd.officer.pos.z;
    run(fwd, 2, { move: { x: 0, z: 1 }, yaw: Math.PI, sprint: true });
    expect(fwd.officer.pos.z - z0).toBeGreaterThan(9);

    const aiming = makeWorld();
    run(aiming, 2, { move: { x: 0, z: 1 }, yaw: Math.PI, sprint: true, aim: true });
    expect(aiming.officer.pos.z - z0).toBeLessThan(4);

    const back = makeWorld();
    run(back, 2, { move: { x: 0, z: -1 }, yaw: Math.PI, sprint: true });
    expect(z0 - back.officer.pos.z).toBeLessThan(5.6);
  });
});
