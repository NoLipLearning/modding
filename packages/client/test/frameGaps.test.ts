import { createWorld, emptyInput, step, type Frame } from '@ci/sim';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { frameAt } from '../src/video/frames';

/** What the motion watchdog (tools/motion) found between two recorded frames: one wrong picture each. */
const frame = (): Frame => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels['neighborhood']!, inc, { seed: 2, driverMode: 'comply' });
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  return structuredClone(w.frames.at(-1)!);
};

describe('between two recorded frames', () => {
  it('nobody spins round on the picture where they go limp', () => {
    const a = frame();
    const b = structuredClone(a);
    b.t = a.t + 1 / 30;
    b.driver.yaw = a.driver.yaw + Math.PI;
    b.driver.ragdoll = Array.from({ length: 45 }, () => 0);
    expect(frameAt([a, b], a.t + 1 / 60)!.driver.yaw).toBeCloseTo(a.driver.yaw, 6);
    b.driver.ragdoll = null;
    expect(frameAt([a, b], a.t + 1 / 60)!.driver.yaw).not.toBeCloseTo(a.driver.yaw, 6);
  });
  it('a car keeps its own place when the one ahead of it in the list is gone', () => {
    const a = frame();
    const car = (x: number, more = {}) => ({
      pos: { x, y: 0, z: 0 },
      yaw: 0,
      lights: false,
      siren: false,
      speed: 9,
      police: false,
      ...more,
    });
    a.cars = [car(0, { ambulance: true }), car(50), car(90)];
    const b = { ...a, t: a.t + 1 / 30, cars: [car(50.3), car(90.3)] };
    const mid = frameAt([a, b], a.t + 1 / 60)!.cars!.map((c) => c.pos.x);
    expect(mid).toEqual([0, 50.15, 90.15].map((x) => expect.closeTo(x, 6)));
  });
});
