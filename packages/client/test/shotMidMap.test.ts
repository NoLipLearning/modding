import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { probe } from '../src/render/impacts';
import { buildSky } from '../src/render/sky';

/**
 * Found on noise-complaint, seed 61. The sky is a ball of one metre in the middle of every map, drawn as if it were far
 * away. A shot into a wall that stands there found the ball. It has no plain colour, so the picture stopped with an
 * error, and so did every picture after it: a frozen game.
 */
describe('a shot into something in the middle of the map', () => {
  it('does not find the sky there', () => {
    const root = new THREE.Group();
    const colors = { zenith: 0, horizon: 0, glow: 0, ridge: 0, moon: 0, stars: 0, moonGain: 0 };
    const { mesh } = buildSky(colors, { x: 0, y: 30, z: 0 });
    root.add(mesh);
    root.updateMatrixWorld(true);
    const eye = new THREE.Vector3(0.3, 1.5, 6);
    const dir = new THREE.Vector3(0, 0.4, 0).sub(eye).normalize();
    const there = new THREE.Raycaster(eye, dir).intersectObject(mesh)[0]!.point;
    expect(probe(root, there, dir)).toBeNull();
  });
});
