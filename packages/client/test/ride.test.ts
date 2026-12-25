import { describe, expect, test } from 'vitest';
import type { Frame } from '@ci/sim';
import { createCameraRig } from '../src/camera/rig';
import { MAX_SWAY, MAX_TIP, RIDE_FOV, rideOf } from '../src/camera/ride';
import { DASH_END, looseThings, stepLoose } from '../src/render/dashStuff';

const seated = (yaw = Math.PI): Frame['officer'] => ({
  pos: { x: 0, y: 0, z: 0 },
  vel: { x: 0, y: 0, z: 0 },
  yaw,
  pitch: 0,
  crouch: false,
  weapon: 0,
  aimBlend: 0,
  recoil: 0,
  fl: false,
  alive: true,
  hp: 100,
  lean: 0,
  seated: true,
});

/** Two seconds of driving at `speed`, turning `turn` rad/s toward the car's left. */
function drive(speed: number, turn = 0, comfort = 1) {
  const rig = createCameraRig();
  rig.reset(seated());
  const outs = [];
  for (let i = 0; i < 120; i++) {
    const yaw = (turn * i) / 60;
    outs.push(rig.update(seated(yaw + Math.PI), 1 / 60, comfort, { speed, yaw }));
  }
  return outs;
}
const last = <T>(a: T[]) => a[a.length - 1]!;

describe('a fast car feels fast (Eric, Dec 25)', () => {
  test('the view widens with speed, by the comfort setting, and never past its limit', () => {
    expect(last(drive(0)).fovKick).toBe(0);
    expect(last(drive(5)).fovKick).toBe(0);
    expect(last(drive(14)).fovKick).toBeGreaterThan(3);
    expect(last(drive(24)).fovKick).toBeGreaterThan(9);
    expect(last(drive(24)).fovKick).toBeLessThanOrEqual(RIDE_FOV);
    expect(last(drive(24, 0, 0)).fovKick).toBe(0);
  });

  test('a corner tips the head out of it and slides the body, both ways alike; parked and straight do not', () => {
    const left = last(drive(16, 0.8));
    const right = last(drive(16, -0.8));
    expect(left.roll).toBeLessThan(-0.03);
    expect(right.roll).toBeGreaterThan(0.03);
    expect(Math.abs(left.roll)).toBeLessThanOrEqual(MAX_TIP + 0.01);
    expect(Math.abs(last(drive(16)).roll)).toBeLessThan(0.002);
    expect(Math.abs(last(drive(16, 0.8, 0)).roll)).toBeLessThan(0.002);
  });

  test('the road shake is small, and gone at a standstill', () => {
    const swing = (speed: number) => {
      const y = drive(speed)
        .slice(60)
        .map((o) => o.pos.y);
      return Math.max(...y) - Math.min(...y);
    };
    expect(swing(24)).toBeGreaterThan(swing(0) * 1.5);
    expect(swing(24)).toBeLessThan(0.025);
  });

  test('a crash does not throw the camera about: it has its own shove', () => {
    const rig = createCameraRig();
    rig.reset(seated());
    let out = rig.update(seated(), 1 / 60, 1, { speed: 24, yaw: 0 });
    for (const speed of [24, -3, 0, 0]) out = rig.update(seated(), 1 / 60, 1, { speed, yaw: 0 });
    expect(Math.hypot(out.pos.x, out.pos.z)).toBeLessThan(0.18 + MAX_SWAY + 0.05);
  });

  test('it is the car they sit in, and nobody on foot is in one', () => {
    const cars = [
      { pos: { x: 9, y: 0, z: 0 }, yaw: 0, speed: 20 },
      { pos: { x: 0.4, y: 0, z: 0.1 }, yaw: 1, speed: 7 },
    ] as unknown as Frame['cars'];
    expect(rideOf({ cars }, seated())?.speed).toBe(7);
    const { seated: _, ...onFoot } = seated();
    expect(rideOf({ cars }, onFoot)).toBeUndefined();
  });
});

describe('loose things on the dashboard', () => {
  test('they stay put in gentle driving, slide out of a hard corner, and come to rest', () => {
    const calm = looseThings();
    for (let i = 0; i < 120; i++) stepLoose(calm, 2, 1 / 60);
    expect(calm.map((o) => o.x)).toEqual(looseThings().map((o) => o.x));
    const hard = looseThings();
    for (let i = 0; i < 60; i++) stepLoose(hard, 12, 1 / 60);
    hard.forEach((o, i) => expect(o.x).toBeLessThan(looseThings()[i]!.x - 0.05));
    for (let i = 0; i < 180; i++) stepLoose(hard, 0, 1 / 60);
    for (const o of hard) expect(o.v).toBe(0);
  });

  test('ten minutes of wild driving and crashes: on the dash, in order, never inside each other', () => {
    const things = looseThings();
    for (let i = 0; i < 36_000; i++) {
      stepLoose(things, 16 * Math.sin(i / 47) + 8 * Math.sin(i / 11), 1 / 60, i % 500 === 0 ? 3 : 0);
      things.forEach((o, k) => {
        expect(Math.abs(o.x) + o.r).toBeLessThanOrEqual(DASH_END + 1e-6);
        expect(o.y).toBeLessThan(0.15);
        const next = things[k + 1];
        if (next) expect(next.x - o.x).toBeGreaterThan((o.r + next.r) * 0.8);
      });
    }
  });
});
