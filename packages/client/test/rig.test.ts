import { describe, expect, test } from 'vitest';
import type { Frame } from '@ci/sim';
import { createCameraRig } from '../src/camera/rig';

const officer = (yaw: number, x = 0): Frame['officer'] => ({
  pos: { x, y: 0, z: 0 },
  vel: { x: 0, y: 0, z: 0 },
  yaw,
  pitch: 0,
  crouch: false,
  weapon: 1,
  aimBlend: 0,
  recoil: 0,
  fl: true,
  alive: true,
  hp: 100,
  lean: 0,
});

describe('camera rig', () => {
  test('the chest camera lags a turn but catches up within half a second', () => {
    const rig = createCameraRig();
    rig.reset(officer(0));
    let out = rig.update(officer(Math.PI / 2), 1 / 60);
    expect(out.yaw).toBeLessThan(Math.PI / 2 - 0.05);
    expect(out.angVel).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) out = rig.update(officer(Math.PI / 2), 1 / 60);
    expect(Math.abs(out.yaw - Math.PI / 2)).toBeLessThan(0.01);
  });

  test('walking bobs the camera; standing still does not', () => {
    const still = createCameraRig();
    still.reset(officer(0));
    let s = still.update(officer(0), 1 / 60);
    for (let i = 0; i < 60; i++) s = still.update(officer(0), 1 / 60);
    expect(Math.abs(s.bobY)).toBeLessThan(0.002);

    const walk = createCameraRig();
    walk.reset(officer(0));
    let maxBob = 0;
    for (let i = 1; i <= 60; i++)
      maxBob = Math.max(
        maxBob,
        Math.abs(walk.update({ ...officer(0, (i * 2.5) / 60), vel: { x: 2.5, y: 0, z: 0 } }, 1 / 60).bobY),
      );
    expect(maxBob).toBeGreaterThan(0.01);
  });

  test('a dead officer drops toward the ground and rolls', () => {
    const rig = createCameraRig();
    rig.reset(officer(0));
    const dead = { ...officer(0), alive: false };
    let out = rig.update(dead, 1 / 60);
    for (let i = 0; i < 180; i++) out = rig.update(dead, 1 / 60);
    expect(out.pos.y).toBeLessThan(0.4);
  });
});

describe('rig review fixes', () => {
  const walking = (z: number): Frame['officer'] => ({
    ...officer(0),
    pos: { x: 0, y: 0, z },
    vel: { x: 0, y: 0, z: 2.5 },
  });

  test('30 Hz sim frames rendered at 60 Hz never jolt the camera height', () => {
    const rig = createCameraRig();
    rig.reset(walking(0));
    let prevY = rig.update(walking(0), 1 / 60).pos.y;
    for (let i = 1; i <= 120; i++) {
      const frameZ = Math.floor(i / 2) * (2.5 / 30); // a new sim frame only every second render
      const y = rig.update(walking(frameZ), 1 / 60).pos.y;
      expect(Math.abs(y - prevY)).toBeLessThan(0.01);
      prevY = y;
    }
  });

  test('a zero-time update (video render) keeps the walking bob instead of flattening it', () => {
    const rig = createCameraRig();
    rig.reset(walking(0));
    for (let i = 1; i <= 20; i++) rig.update(walking((i * 2.5) / 60), 1 / 60);
    const live = rig.update(walking((21 * 2.5) / 60), 1 / 60);
    const still = rig.update(walking((21 * 2.5) / 60), 0);
    expect(Math.abs(still.bobY - live.bobY)).toBeLessThan(1e-9);
  });

  test('sprinting widens the view a few degrees; walking and the comfort setting at 0 do not', () => {
    const run = (speed: number, comfort = 1) => {
      const rig = createCameraRig();
      rig.reset(officer(0));
      const o = { ...officer(0), vel: { x: 0, y: 0, z: -speed } };
      let out = rig.update(o, 1 / 60, comfort);
      for (let i = 0; i < 90; i++) out = rig.update(o, 1 / 60, comfort);
      return out.fovKick;
    };
    expect(run(5.7)).toBeGreaterThan(3);
    expect(run(5.7)).toBeLessThanOrEqual(5);
    expect(run(2.5)).toBe(0);
    expect(run(5.7, 0)).toBe(0);
  });

  test('a hard stop tips the camera down a touch, then it settles level', () => {
    const rig = createCameraRig();
    rig.reset({ ...officer(0), vel: { x: 0, y: 0, z: -5.7 } });
    const moving = { ...officer(0), vel: { x: 0, y: 0, z: -5.7 } };
    for (let i = 0; i < 30; i++) rig.update(moving, 1 / 60);
    let low = 0;
    let out = rig.update(moving, 1 / 60);
    for (let i = 0; i < 12; i++) {
      const v = 5.7 * Math.exp(-14 * ((i + 1) / 60));
      out = rig.update({ ...officer(0), vel: { x: 0, y: 0, z: -v } }, 1 / 60);
      low = Math.min(low, out.pitch);
    }
    expect(low).toBeLessThan(-0.01);
    expect(low).toBeGreaterThan(-0.06);
    for (let i = 0; i < 90; i++) out = rig.update(officer(0), 1 / 60);
    expect(Math.abs(out.pitch)).toBeLessThan(0.002);
  });
});
