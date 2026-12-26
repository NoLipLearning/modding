import { afterEach, describe, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { carSounds, tyresSlide } from '../src/audio/carAudio';
import { sfx } from '../src/audio/sfx';
import { createTyreSmoke } from '../src/render/tyreSmoke';

const car = (over = {}) => ({ pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 15, siren: false, ...over });
const here = { officer: { pos: { x: 0, z: 0 } } };

describe('sliding tyres (the handbrake)', () => {
  afterEach(() => vi.restoreAllMocks());

  test('scream while they slide, in the game and in a replay, and stop when it stops', () => {
    expect(tyresSlide(car())).toBe(false);
    expect(tyresSlide(car({ input: { handbrake: true } }))).toBe(true);
    expect(tyresSlide(car({ hand: true }))).toBe(true);
    expect(tyresSlide(car({ drift: -0.8 }))).toBe(true);
    expect(tyresSlide(car({ drift: -0.8, hand: true, speed: 0.5 }))).toBe(false);
  });

  test('are fainter from far off, never louder than the crash, and silent when paused', () => {
    const set = vi.spyOn(sfx, 'setSqueal');
    const hear = (c: object, held = false) => {
      carSounds({ ...here, cars: [c] } as never, held);
      return set.mock.lastCall![0];
    };
    const near = hear(car({ drift: 1 }));
    expect(near).toBeGreaterThan(0.03);
    expect(near).toBeLessThan(0.2);
    expect(hear(car({ drift: 1, pos: { x: 60, y: 0, z: 0 } }))).toBeLessThan(near * 0.2);
    expect(hear(car())).toBe(0);
    expect(hear(car({ drift: 1 }), true)).toBe(0);
  });

  test('smoke comes off them and clears again, however many slides', () => {
    const scene = new THREE.Scene();
    const smoke = createTyreSmoke(scene);
    const mesh = scene.getObjectByName('tyreSmoke') as THREE.InstancedMesh;
    let t = 1;
    for (let n = 0; n < 30; n++) {
      for (let i = 0; i < 30; i++) {
        t += 1 / 30;
        smoke.from(car(), t);
        smoke.apply(t);
      }
      expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.count).toBeLessThanOrEqual(44);
    }
    for (let i = 0; i < 60; i++) smoke.apply((t += 1 / 30));
    expect(mesh.count).toBe(0);
  });
});
