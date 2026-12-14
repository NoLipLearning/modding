import { describe, expect, test } from 'vitest';
import { surfaceAt } from '@ci/shared';
import {
  OFFER_FOR,
  carPoint,
  createShift,
  emptyInput,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
} from '../src/index';
import { CATALOG } from '../test/content';

/** Patrol: calls only start when answered, and ambient traffic drives on the right. */
const hood = CATALOG.levels.neighborhood!;

const patrol = (seed: number): Shift =>
  createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
const idle = (s: Shift, extra: Partial<PlayerInput> = {}): PlayerInput[] =>
  shiftWorld(s).officers.map((_o, i) => ({ ...emptyInput(shiftWorld(s), i), ...extra }));
const runFor = (s: Shift, seconds: number, extra: Partial<PlayerInput> = {}) => {
  for (let i = 0; i < Math.round(seconds * 30); i++) stepShift(s, idle(s, extra));
};

describe('patrol', () => {
  test('an unanswered call is handed off, and nothing else pulls you into a call', () => {
    for (const seed of [1, 2, 3]) {
      const s = patrol(seed);
      s.nextCallAt = 5;
      let offered = false;
      for (let i = 0; i < 30 * (5 + OFFER_FOR + 10); i++) {
        stepShift(s, idle(s));
        // However it got there, nobody ever answered: no call may be running.
        expect(s.call, `seed ${seed} at ${s.t.toFixed(1)} s`).toBeNull();
        offered ||= s.calls.some((c) => c.state === 'offered');
      }
      expect(offered).toBe(true);
      expect(s.calls[0]!.state).toBe('handedOff');
      expect(s.calls.some((c) => c.kind === 'Traffic stop' && c.place === 'on view')).toBe(false);
    }
  });

  test('an answered call goes en route, and arriving starts it', () => {
    const s = patrol(4);
    s.nextCallAt = 1;
    runFor(s, 3);
    expect(s.calls.at(-1)!.state).toBe('offered');
    runFor(s, 0.2, { answer: true });
    const c = s.calls.at(-1)!;
    expect(c.state).toBe('enRoute');
    // Drive there in one jump.
    const w = shiftWorld(s);
    for (const o of w.officers) o.pos = { x: c.at.x, y: 0, z: c.at.z };
    runFor(s, 1);
    expect(s.call).not.toBeNull();
    expect(c.state).toBe('onScene');
  });

  test('traffic keeps to the right-hand side of the road', () => {
    const s = patrol(5);
    s.nextCallAt = 1e9;
    s.nextOnViewAt = 1e9;
    const roads = (hood.surfaces ?? []).filter((x) => x.kind === 'road');
    let samples = 0;
    let wrong = 0;
    for (let sec = 0; sec < 60; sec++) {
      runFor(s, 1);
      for (const car of s.patrol.cars) {
        if (!car.ai || Math.abs(car.speed) < 3) continue;
        for (const r of roads) {
          const { minX, maxX, minZ, maxZ } = r.area;
          const { x, z } = car.pos;
          if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
          const alongX = maxX - minX > maxZ - minZ;
          const f = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
          // Only cars driving along the road, not turning across it.
          if (Math.abs(alongX ? f.x : f.z) < 0.9) continue;
          const off = alongX ? z - (minZ + maxZ) / 2 : x - (minX + maxX) / 2;
          if (Math.abs(off) < 0.8) continue;
          samples++;
          // Right of the car is (-cos yaw, sin yaw): the centre line must be on its left.
          const right = { x: -f.z, z: f.x };
          const side = alongX ? { x: 0, z: off } : { x: off, z: 0 };
          if (side.x * right.x + side.z * right.z <= 0) wrong++;
        }
      }
    }
    expect(samples).toBeGreaterThan(50);
    expect(wrong / samples).toBeLessThan(0.05);
    // And they stay on tarmac.
    for (const car of s.patrol.cars)
      if (car.ai) expect(['road', 'concrete']).toContain(surfaceAt(hood, car.pos.x, car.pos.z));
  });

  test('no ambient car sits wedged for a minute and a half', () => {
    // (Playtest Dec 13 found the Mill Ln corner jamming for good: a parked car sat in the lane.)
    for (const seed of [1, 2, 4]) {
      const s = patrol(seed);
      s.nextCallAt = 1e9;
      s.nextOnViewAt = 1e9;
      const still = new Map<string, number>();
      let worst = 0;
      for (let i = 0; i < 30 * 150; i++) {
        stepShift(s, idle(s));
        for (const c of s.patrol.cars) {
          if (!c.ai || c.ai.mode !== 'drive') continue;
          const t = Math.abs(c.speed) < 0.3 ? (still.get(c.id) ?? 0) + 1 / 30 : 0;
          still.set(c.id, t);
          worst = Math.max(worst, t);
        }
      }
      expect(worst, `seed ${seed}`).toBeLessThan(90);
    }
  });

  test('lights behind a car while a call rings do not start a traffic stop', () => {
    const s = patrol(7);
    s.nextOnViewAt = 1e9;
    s.nextCallAt = 0;
    runFor(s, 0.2);
    const w = s.patrol;
    const target = w.cars.find((c) => c.ai)!;
    w.cars = w.cars.filter((c) => !c.ai || c === target);
    const unit = w.cars.find((c) => !c.ai)!;
    unit.lights = true;
    target.speed = 0;
    for (let i = 0; i < 30 * 15; i++) {
      unit.pos = carPoint(target, { x: 0, z: -10 });
      unit.yaw = target.yaw;
      stepShift(s, idle(s));
    }
    expect(s.call).toBeNull();
  });
});
