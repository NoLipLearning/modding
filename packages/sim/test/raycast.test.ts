import { describe, expect, test } from 'vitest';
import type { Level } from '@ci/shared';
import { POSES, createWorld, forwardKinematics, raycast } from '../src/index';
import { incident, level } from './helpers';

function bareWorld(colliders: Level['colliders'] = []) {
  const w = createWorld({ ...level, colliders }, incident, { seed: 1, driverMode: 'comply' });
  w.driver.pos = { x: 0, y: 0, z: 0 };
  w.driver.yaw = 0;
  w.driver.pose = POSES.idle.slice();
  return w;
}
const fwd = { x: 0, y: 0, z: 1 };

describe('skeleton', () => {
  test('idle hands hang near hip height', () => {
    const s = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0);
    expect(s.handR.p.y).toBeGreaterThan(0.45);
    expect(s.handR.p.y).toBeLessThan(0.75);
  });

  test('hands-up pose raises hands above the head line', () => {
    const s = forwardKinematics(POSES.handsUp, { x: 0, y: 0, z: 0 }, 0);
    // Short arms on a big head: up means level with the face, well above the shoulders.
    expect(s.handL.p.y).toBeGreaterThan(1.05);
    expect(s.handR.p.y).toBeGreaterThan(1.05);
  });

  test('root yaw rotates the body: facing +x puts the right hand on +z side', () => {
    const s = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, Math.PI / 2);
    expect(s.handR.p.z).toBeGreaterThan(0.15);
  });
});

describe('raycast', () => {
  test('a ray at head height hits the head', () => {
    const hit = raycast(bareWorld(), { x: 0, y: 1.3, z: -5 }, fwd, 50);
    expect(hit?.kind).toBe('driver');
    expect(hit && hit.kind === 'driver' && hit.zone).toBe('head');
  });

  test('a ray at chest height hits the torso', () => {
    const hit = raycast(bareWorld(), { x: 0, y: 0.82, z: -5 }, fwd, 50);
    expect(hit && hit.kind === 'driver' && hit.zone).toBe('torso');
  });

  test('the same head-height ray misses a prone driver', () => {
    const w = bareWorld();
    w.driver.pose = POSES.prone.slice();
    const hit = raycast(w, { x: 0, y: 1.3, z: -5 }, fwd, 50);
    expect(hit?.kind).not.toBe('driver');
  });

  test('a box between the shooter and the driver blocks the shot', () => {
    const w = bareWorld([{ center: { x: 0, y: 1, z: -2 }, half: { x: 1, y: 1, z: 0.2 }, tag: 'car' }]);
    const hit = raycast(w, { x: 0, y: 0.82, z: -5 }, fwd, 50);
    expect(hit?.kind).toBe('world');
    expect(hit?.dist).toBeCloseTo(2.8, 3);
  });

  test('a downward ray hits the ground with an upward normal', () => {
    const hit = raycast(bareWorld(), { x: 5, y: 1, z: 5 }, { x: 0, y: -1, z: 0 }, 50);
    expect(hit?.kind).toBe('world');
    expect(hit?.n.y).toBeCloseTo(1, 5);
  });

  test('driver hit local point maps back to the world point through the part joint', () => {
    const w = bareWorld();
    const hit = raycast(w, { x: 0, y: 0.82, z: -5 }, fwd, 50);
    if (!hit || hit.kind !== 'driver') throw new Error('expected driver hit');
    expect(Math.abs(hit.local.z)).toBeLessThan(0.3);
    expect(Math.abs(hit.local.y)).toBeLessThan(0.7);
  });
});
