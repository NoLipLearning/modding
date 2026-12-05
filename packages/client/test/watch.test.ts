import { describe, expect, test } from 'vitest';
import type { Frame } from '@ci/sim';
import { isOut, partnerEye, watchTarget } from '../src/watch';

const off = (alive: boolean, lying = false) =>
  ({ alive, lying, pos: { x: 1, y: 0, z: 2 }, crouch: false }) as unknown as Frame['officer'];
const frame = (...up: boolean[]) =>
  ({ officer: off(up[0]!), others: up.slice(1).map((a) => off(a)) }) as unknown as Frame;

describe('watching while out (plan O4)', () => {
  test('out means not alive and not lying there waiting for a revive', () => {
    expect(isOut(off(false))).toBe(true);
    expect(isOut(off(false, true))).toBe(false);
    expect(isOut(off(true))).toBe(false);
  });

  test('watches the first partner up, keeps them, and a click moves round the others', () => {
    const f = frame(false, true, false, true);
    expect(watchTarget(f, 0, -1)).toBe(1);
    expect(watchTarget(f, 0, 1)).toBe(1);
    expect(watchTarget(f, 0, 1, 1)).toBe(3);
    expect(watchTarget(f, 0, 3, 1)).toBe(1);
  });

  test('moves on when the one you watch goes down, and gives up when nobody is up', () => {
    expect(watchTarget(frame(false, false, true), 0, 1)).toBe(2);
    expect(watchTarget(frame(false, false), 0, 1)).toBe(-1);
    expect(watchTarget(frame(true, false), 1, -1)).toBe(0);
  });

  test('the camera sits at chest height on the partner', () => {
    expect(partnerEye(off(true))).toEqual({ x: 1, y: 1.35, z: 2 });
  });
});
