import { describe, expect, test } from 'vitest';
import { damageDriver } from '../src/combat';
import { P } from '../src/ragdoll/body';
import type { World } from '../src/index';
import { driverReady, run } from './helpers';

const LEG = 7;
const shoot = (legShots: boolean, dir = { x: 0, y: 0, z: 1 }): World => {
  const w = driverReady('fight', 'armed');
  w.officer.hp = 10_000;
  if (legShots) w.opts.legShots = true;
  damageDriver(w, 'leg', { part: LEG, dir });
  return w;
};

describe('a round in the leg', () => {
  test("today's calls: an armed suspect flinches and stays in the fight", () => {
    const w = shoot(false);
    expect(w.driver.state).toBe('armed');
    expect(w.driver.gunOut).toBe(true);
  });

  test('asked for: he goes down, the gun is out of his hand, and he crawls off alive', () => {
    const w = shoot(true);
    expect(w.driver.state).toBe('prone');
    expect(w.groundGun.visible).toBe(true);
    run(w, 1.7);
    const from = { ...w.driver.pos };
    run(w, 5.5);
    const gone = Math.hypot(w.driver.pos.x - from.x, w.driver.pos.z - from.z);
    expect(gone).toBeGreaterThan(0.8);
    expect(gone).toBeLessThan(4);
    // He crawls: he does not get up on his knees, and he comes to rest afterwards.
    expect(w.driver.ragdoll!.pos[P.pelvis * 3 + 1]).toBeLessThan(0.35);
    run(w, 4);
    expect(w.driver.ragdoll!.sleeping).toBe(true);
    expect(w.driver.state).toBe('prone');
  });

  test('an order stops him', () => {
    const w = shoot(true);
    run(w, 2.5);
    run(w, 0.1, { command: 'ground' });
    const from = { ...w.driver.pos };
    run(w, 3);
    expect(w.driver.legDrop?.over).toBe(true);
    expect(Math.hypot(w.driver.pos.x - from.x, w.driver.pos.z - from.z)).toBeLessThan(0.3);
  });
});
