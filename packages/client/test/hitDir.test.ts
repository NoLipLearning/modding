import { describe, expect, test } from 'vitest';
import { hitAngle } from '../src/hud/hitDir';

describe('which side a hit came from (W13)', () => {
  const o = { pos: { x: 0, z: 0 }, yaw: 0 };
  test('yaw 0 looks down -z: ahead is 0, right is +90 degrees, behind is 180', () => {
    expect(hitAngle(o, { x: 0, z: -5 })).toBeCloseTo(0);
    expect(hitAngle(o, { x: 5, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(hitAngle(o, { x: -5, z: 0 })).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(hitAngle(o, { x: 0, z: 5 }))).toBeCloseTo(Math.PI);
  });
  test('it turns with the officer', () => {
    // Turned a quarter turn to the left (yaw +90 degrees looks down -x): what was ahead is now to the right.
    expect(hitAngle({ ...o, yaw: Math.PI / 2 }, { x: 0, z: -5 })).toBeCloseTo(Math.PI / 2);
    expect(hitAngle({ ...o, yaw: Math.PI / 2 }, { x: -5, z: 0 })).toBeCloseTo(0);
  });
});
