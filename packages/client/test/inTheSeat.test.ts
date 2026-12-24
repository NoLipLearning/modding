import { wrapAngle, type SimEvent } from '@ci/shared';
import { createWorld, emptyInput, POSES, seatHeading, step, type Frame, type World } from '@ci/sim';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { Vector3 } from 'three';
import { createWorldViews, type WorldViews } from '../src/views';

/** Drivers in their seats: what the motion watchdog (tools/motion) found. */
const TOWN = CATALOG.levels['neighborhood']!;
const world = (id: string): World =>
  createWorld(
    TOWN,
    CATALOG.incidents.find((i) => i.id === id)!,
    { seed: 2, driverMode: 'comply' },
  );
const run = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
  return w.frames.at(-1)!;
};

let views: WorldViews;
beforeAll(() => {
  const ctx = new Proxy(
    {},
    { get: () => () => ({ addColorStop() {}, data: [], width: 1 }), set: () => true },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no models here')));
  views = createWorldViews(TOWN, 1);
});
afterAll(() => vi.unstubAllGlobals());

const HIT = (id: string) =>
  ({ kind: 'driver', id }) as unknown as NonNullable<Extract<SimEvent, { type: 'shot' }>['hit']>;
const drawn = (f: Frame) => {
  views.applyFrame(f);
  const h = views.bodyHit(HIT('driver'))!;
  h.root.updateMatrixWorld(true);
  return { body: h.root.rotation.y, neck: h.pivots.neck!.rotation.y, h };
};

describe('sitting in a car', () => {
  it('faces the way the car points, on every street', () => {
    const w = world('stuck-at-crossing');
    const f = run(w, 1);
    // The car stands across the map at the crossing, not up and down it.
    expect(seatHeading(w, w.driver)).toBeCloseTo(-Math.PI / 2, 3);
    expect(Math.abs(wrapAngle(drawn(f).body + Math.PI / 2))).toBeLessThan(0.3);
  });
  it('never turns the head past what a neck can do', () => {
    const f = structuredClone(run(world('traffic-stop'), 1));
    for (const yaw of [-2, -1, 1, 2])
      for (let i = 0; i < 30; i++) {
        const g = { ...f, t: f.t + i / 30, driver: { ...f.driver, yaw } };
        expect(Math.abs(drawn(g).neck)).toBeLessThan(1.35);
      }
  });
  it('keeps both hands down on the wheel, not up in the face', () => {
    // Dec 24: the car they sit in counted as a wall, and it pushed their arms up over the eyes.
    const f = structuredClone(run(world('traffic-stop'), 1));
    const { h } = drawn({ ...f, driver: { ...f.driver, pose: [...POSES.sit] } });
    const y = (k: 'neck' | 'handL' | 'handR') => h.pivots[k]!.getWorldPosition(new Vector3()).y;
    for (const k of ['handL', 'handR'] as const) {
      expect(y(k), k).toBeLessThan(y('neck'));
      expect(y(k), k).toBeGreaterThan(y('neck') - 0.2);
    }
  });
  it('comes round smoothly while the legs unfold, getting out', () => {
    const f = structuredClone(run(world('traffic-stop'), 1));
    let was = NaN;
    for (let i = 0; i <= 60; i++) {
      const k = i / 60;
      const pose = POSES.sit.map((v, j) => v + (POSES.idle[j]! - v) * k);
      const { body } = drawn({ ...f, t: f.t + i / 60, driver: { ...f.driver, pose, yaw: 0.7, seatYaw: 0 } });
      if (i) expect(Math.abs(body - was)).toBeLessThan(0.1);
      was = body;
    }
    expect(was).toBeCloseTo(0.7, 2);
  });
});
