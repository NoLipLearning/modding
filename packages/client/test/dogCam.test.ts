import type { Frame } from '@ci/sim';
import { describe, expect, test } from 'vitest';
import { dogShot } from '../src/video/dogCam';

type Dog = { x: number; z: number; yaw: number; mode?: string };
/** A record thinned out to `fps` frames a second, with the dog where `at` says. */
const film = (at: (t: number) => Dog, fps = 10, seconds = 8): Frame[] =>
  Array.from({ length: seconds * fps + 1 }, (_, i) => {
    const { x, z, yaw, mode = 'walk' } = at(i / fps);
    return { t: i / fps, k9: { dog: { pos: { x, y: 0, z }, yaw, mode } } };
  }) as unknown as Frame[];
const SPRINT = 6.6;
/** Stands facing back, is sent at 2 s (turning on the spot in one frame), runs, takes a right angle at 4 s, stops at 6 s. */
const chase = (t: number): Dog => {
  if (t < 2) return { x: 0, z: 0, yaw: Math.PI };
  if (t < 4) return { x: 0, z: (t - 2) * SPRINT, yaw: 0 };
  const x = (Math.min(t, 6) - 4) * SPRINT;
  return { x, z: 2 * SPRINT, yaw: Math.PI / 2, ...(t >= 6 ? { mode: 'tug' } : {}) };
};

describe("the K9's chest camera", () => {
  test.each([10, 30])('runs smoothly through frames kept %i times a second', (fps) => {
    const frames = film(chase, fps);
    const dt = 1 / 60;
    let was = dogShot(frames, 0.5)!;
    let [vx, vz, vyaw] = [0, 0, 0];
    for (let t = 0.5 + dt; t < 7.5; t += dt) {
      const s = dogShot(frames, t)!;
      const v = [(s.x - was.x) / dt, (s.z - was.z) / dt, (s.yaw - was.yaw) / dt] as const;
      expect(Math.hypot(v[0], v[1]), `speed at ${t}`).toBeLessThan(SPRINT + 2.5);
      expect(Math.abs(v[2]), `turn at ${t}`).toBeLessThan(8);
      // No kick from one picture to the next.
      expect(Math.hypot(v[0] - vx, v[1] - vz), `jerk at ${t}`).toBeLessThan(1.5);
      expect(Math.abs(v[2] - vyaw), `twist at ${t}`).toBeLessThan(1);
      expect(Math.abs(s.pitch - was.pitch)).toBeLessThan(0.03);
      expect(Math.abs(s.roll - was.roll)).toBeLessThan(0.03);
      expect(s.y).toBeGreaterThan(0.35);
      expect(s.y).toBeLessThan(0.55);
      [vx, vz, vyaw] = v;
      was = s;
    }
  });

  test('sits just ahead of him, looks where he runs, and bobs only when he moves', () => {
    const frames = film(chase);
    const s = dogShot(frames, 3)!;
    expect(s.z - SPRINT).toBeGreaterThan(0.2);
    expect(s.z - SPRINT).toBeLessThan(0.4);
    // A camera looks along (-sin yaw, -cos yaw): down the road, +z.
    expect(-Math.cos(s.yaw)).toBeGreaterThan(0.99);
    expect(dogShot(frames, 1)!.y).toBeCloseTo(0.45);
    const ys = Array.from({ length: 30 }, (_, i) => dogShot(frames, 2.8 + i / 40)!.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.05);
  });

  test('looks up at whoever pets him, never spins the long way round, and is null without a dog', () => {
    const petted = film(() => ({ x: 0, z: 0, yaw: 0, mode: 'pet' }));
    expect(dogShot(petted, 4)!.pitch).toBeGreaterThan(0.35);
    // Across the point where an angle wraps from +180 to -180 degrees.
    const wrap = film((t) => ({ x: 0, z: 0, yaw: t < 4 ? 3.1 : -3.1 }));
    const yaws = Array.from({ length: 60 }, (_, i) => dogShot(wrap, 3 + i / 30)!.yaw);
    expect(Math.max(...yaws) - Math.min(...yaws)).toBeLessThan(0.1);
    expect(dogShot([{ t: 0 }, { t: 1 }] as unknown as Frame[], 0.5)).toBeNull();
    expect(dogShot([], 0)).toBeNull();
  });
});
