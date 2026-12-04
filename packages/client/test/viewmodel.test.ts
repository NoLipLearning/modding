import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createChestRig } from '../src/render/viewmodel';

const DT = 1 / 60;

function rig(fov = 75) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 100);
  camera.position.set(3, 1.38, -2);
  camera.rotation.set(0.1, 0.7, 0);
  scene.add(camera);
  const chest = createChestRig(camera);
  /** Runs `seconds` of frames holding the pistol. */
  const run = (seconds: number, aim: number, recoil = 0, reload = 0) => {
    for (let t = 0; t < seconds; t += DT) chest.set(1, aim, recoil, 0, 0, false, reload, DT);
  };
  return { scene, chest, run };
}

describe('the pistol in the hand', () => {
  test('aimed, the front sight is on the crosshair and the rear sight sits just under it', () => {
    for (const fov of [60, 75, 90]) {
      const { chest, run } = rig(fov);
      run(1, 1);
      const s = chest.sights(720);
      expect(Math.hypot(s.front.x, s.front.y)).toBeLessThan(0.5);
      expect(Math.abs(s.rear.x)).toBeLessThan(0.5);
      expect(s.rear.y).toBeGreaterThan(1);
      expect(s.rear.y).toBeLessThan(14);
    }
  });

  test('not aimed, the pistol is low and to the right, out of the middle of the view', () => {
    const { chest, run } = rig();
    run(1, 0);
    const s = chest.sights(720);
    expect(s.front.x).toBeGreaterThan(80);
    expect(s.front.y).toBeGreaterThan(80);
  });

  test('the slide is fully back on the frame of a shot, throws one case, and runs forward again', () => {
    const { chest, run, scene } = rig();
    run(1, 1);
    expect(chest.pistolLook()).toEqual({ slide: 0, casings: 0, landed: 0 });
    chest.shot(0);
    chest.set(1, 1, 1, 0, 0, false, 0, DT);
    expect(chest.pistolLook()).toEqual({ slide: 1, casings: 1, landed: 0 });
    // The case is in the scene itself, not stuck to the camera.
    expect(scene.children.some((c) => (c as THREE.Mesh).isMesh)).toBe(true);
    run(0.4, 1);
    expect(chest.pistolLook().slide).toBe(0);
    // It lands, and is cleared away after a few seconds.
    run(5, 1);
    expect(chest.pistolLook().casings).toBe(0);
  });

  test('an empty pistol keeps its slide locked back until late in the reload', () => {
    const { chest, run } = rig();
    run(1, 1);
    chest.pistolState(true);
    chest.shot(0);
    run(0.6, 1);
    expect(chest.pistolLook().slide).toBeCloseTo(0.9, 5);
    for (const [progress, back] of [
      [0.2, true],
      [0.5, true],
      [0.8, true],
      [0.9, false],
    ] as const) {
      run(0.3, 0, 0, progress);
      expect(chest.pistolLook().slide > 0.5, `reload at ${progress}`).toBe(back);
    }
    chest.pistolState(false);
    run(0.3, 0);
    expect(chest.pistolLook().slide).toBe(0);
  });

  test('a reload that starts with rounds left never locks the slide', () => {
    const { chest, run } = rig();
    run(1, 0);
    for (const progress of [0.1, 0.4, 0.7, 0.95]) {
      run(0.1, 0, 0, progress);
      expect(chest.pistolLook().slide).toBe(0);
    }
  });

  test('many shots never leave more than a handful of cases about', () => {
    const { chest } = rig();
    for (let i = 0; i < 40; i++) {
      chest.shot(0);
      chest.set(1, 1, 1, 0, 0, false, 0, DT);
    }
    expect(chest.pistolLook().casings).toBeLessThanOrEqual(8);
  });
});
