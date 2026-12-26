import { expect, test } from 'vitest';
import { dentAt } from '../src/carDents';
import { ENGINE_HALF } from '../src/fireCrew';
import { AMBULANCE_HALF } from '../src/vehicle';
import type { Vehicle } from '../src/types';

/** On the log's list of known problems (Dec 26): the ambulance and the fire engine shrugged off every crash. */
const of = (p: Partial<Vehicle>) => ({ pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, ...p }) as Vehicle;

test('the ambulance and the fire engine dent out at their own sides and ends, less deep than a car', () => {
  const car = of({});
  dentAt(car, { x: 0.1, y: 0, z: 3 }, 14);
  for (const [half, kind] of [
    [AMBULANCE_HALF, { ambulance: true }],
    [ENGINE_HALF, { ambulance: true, engine: true }],
  ] as const) {
    const big = of({ ...kind, half: { ...half } } as Partial<Vehicle>);
    dentAt(big, { x: 0.1, y: 0, z: 9 }, 14);
    dentAt(big, { x: -3, y: 0, z: -1 }, 14);
    expect(big.dents?.map((d) => [d.x, d.z])).toEqual([
      [0.1, half.z],
      [-half.x, -1],
    ]);
    expect(big.dents![0]!.deep).toBeLessThan(car.dents![0]!.deep);
    expect(big.dents![0]!.deep).toBeGreaterThan(0.2);
  }
});
