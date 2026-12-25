import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createSprayMist, MIST_LIFE } from '../src/render/sprayMist';
import { DEFAULT_EQUIPMENT } from '@ci/sim';
import { createSprayRig, GAUGE_PIPS } from '../src/render/sprayModel';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const RANGE = 3.4;
const CONE = 0.32;
const far = v(50, 50, 50);

describe('pepper spray mist', () => {
  test('the cloud reaches exactly as far and as wide as the cone it was given, and no further', () => {
    for (const dir of [v(0, 0, -1), v(1, 0.3, 0.2), v(0, 1, 0)]) {
      const mist = createSprayMist(new THREE.Scene());
      mist.fired(v(0.2, 1.1, -0.3), v(0, 1.38, 0), dir, RANGE, CONE);
      const c = mist.look()[0]!;
      expect(c.reach).toBeLessThanOrEqual(RANGE);
      expect(c.reach).toBeGreaterThan(RANGE * 0.99);
      expect(c.width).toBeLessThanOrEqual(CONE);
      expect(c.width).toBeGreaterThan(CONE * 0.99);
    }
  });

  test('every drop starts at the nozzle and ends inside the cone', () => {
    const scene = new THREE.Scene();
    const mist = createSprayMist(scene);
    const nozzle = v(0.2, 1.1, -0.3);
    const eye = v(0, 1.38, 0);
    mist.fired(nozzle, eye, v(0, 0, -1), RANGE, CONE);
    const pos = (scene.children.at(-1) as THREE.Points).geometry.attributes.position!;
    for (let i = 0; i < pos.count; i++)
      expect(v(pos.getX(i), pos.getY(i), pos.getZ(i)).distanceTo(nozzle)).toBeLessThan(1e-6);
    // Spread out, before the wind has moved it.
    mist.update(0.32, far);
    for (let i = 0; i < pos.count; i++) {
      const p = v(pos.getX(i), pos.getY(i), pos.getZ(i)).sub(eye);
      expect(p.length()).toBeLessThanOrEqual(RANGE + 1e-6);
      expect(Math.acos(-p.z / p.length())).toBeLessThanOrEqual(CONE + 1e-6);
    }
  });

  test('it stings only while the camera is inside a cloud', () => {
    const mist = createSprayMist(new THREE.Scene());
    const eye = v(0, 1.38, 0);
    mist.fired(v(0.2, 1.1, -0.3), eye, v(0, 0, -1), RANGE, CONE);
    // Standing where you sprayed from: nothing.
    for (let i = 0; i < 20; i++) mist.update(1 / 60, eye);
    expect(mist.sting()).toBe(0);
    // Beside the cone, and past the end of it: nothing.
    mist.update(1 / 60, v(2.5, 1.38, -2));
    mist.update(1 / 60, v(0, 1.38, -4.5));
    expect(mist.sting()).toBe(0);
    // Walk forward into it.
    mist.update(1 / 60, v(0, 1.38, -1.8));
    expect(mist.sting()).toBeGreaterThan(0.8);
    // Step back out: it eases off within a second.
    for (let i = 0; i < 40; i++) mist.update(1 / 60, far);
    expect(mist.sting()).toBe(0);
  });

  test('the cloud hangs for about a second, slides with the wind, then is gone', () => {
    const scene = new THREE.Scene();
    const mist = createSprayMist(scene);
    mist.fired(v(0, 1.2, 0), v(0, 1.38, 0), v(0, 0, -1), RANGE, CONE);
    const pos = (scene.children.at(-1) as THREE.Points).geometry.attributes.position!;
    mist.update(0.32, far);
    const x0 = pos.getX(0);
    mist.update(1, far);
    expect(mist.look()).toHaveLength(1);
    expect(pos.getX(0) - x0).toBeGreaterThan(0.1);
    expect(pos.getX(0) - x0).toBeLessThan(0.4);
    // A cloud you walk into late stings less than a fresh one.
    mist.update(0.3, v(0.25, 1.4, -1.8));
    expect(mist.sting()).toBeGreaterThan(0);
    expect(mist.sting()).toBeLessThan(0.5);
    mist.update(MIST_LIFE, far);
    expect(mist.look()).toHaveLength(0);
    expect(scene.children).toHaveLength(1);
  });
});

describe('the spray can', () => {
  test('the gauge shows the bursts left', () => {
    // A full can lights the whole gauge, and the first burst already puts one out.
    expect(GAUGE_PIPS).toBe(DEFAULT_EQUIPMENT.pepper.charges);
    const rig = createSprayRig();
    for (const [charges, lit] of [
      [3, 3],
      [1, 1],
      [0, 0],
      [9, GAUGE_PIPS],
    ] as const) {
      rig.update(charges, 0, 1 / 60);
      expect(rig.look().lit).toBe(lit);
    }
  });

  test('the guard is down at rest, flips up to aim, and stays up a moment after a burst', () => {
    const rig = createSprayRig();
    const run = (aim: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) rig.update(3, aim, 1 / 60);
    };
    run(0, 0.5);
    expect(rig.look().guard).toBe(0);
    run(1, 0.3);
    expect(rig.look().guard).toBe(1);
    run(0, 0.3);
    expect(rig.look().guard).toBe(0);
    // A burst from the hip: up for the press, then back down.
    rig.pressed();
    run(0, 0.3);
    expect(rig.look().guard).toBe(1);
    expect(rig.look().press).toBe(0);
    run(0, 1);
    expect(rig.look().guard).toBe(0);
  });
});
