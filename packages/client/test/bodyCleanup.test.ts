import * as THREE from 'three';
import { expect, test } from 'vitest';
import { createHumanView } from '../src/render/humanView';
import { dropBody } from '../src/views';

test('retiring 30 changed bodies releases both hidden and visible geometry', () => {
  const scene = new THREE.Scene();
  let original = 0;
  let changed = 0;
  for (let i = 0; i < 30; i++) {
    const h = createHumanView({ skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 }, scene);
    const before = h.head.geometry;
    before.addEventListener('dispose', () => original++);
    h.carve('neck', new THREE.Vector3(0.07, 0.2, 0.13), 0.05, i);
    expect(h.head.geometry).not.toBe(before);
    h.head.geometry.addEventListener('dispose', () => changed++);
    dropBody(h);
  }
  expect(changed).toBe(30);
  expect(original).toBe(30);
  expect(scene.children).toHaveLength(0);
});

test('rebuilding a changed character releases both old geometries', () => {
  const scene = new THREE.Scene();
  const look = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
  const h = createHumanView(look, scene);
  const original = h.head.geometry;
  h.carve('neck', new THREE.Vector3(0.07, 0.2, 0.13), 0.05, 3);
  const changed = h.head.geometry;
  expect(changed).not.toBe(original);
  const released: THREE.BufferGeometry[] = [];
  for (const geo of [original, changed]) geo.addEventListener('dispose', () => released.push(geo));
  h.setLook({ ...look, build: 'stocky' });
  expect(released).toHaveLength(2);
  expect(released).toContain(original);
  expect(released).toContain(changed);
  dropBody(h);
});
