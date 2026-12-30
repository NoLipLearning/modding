import * as THREE from 'three';
import { afterAll, expect, test, vi } from 'vitest';
import { dentCar } from '../../client/src/render/dents';
import { elsewhere } from '../../client/src/render/elsewhere';
import { crumpled, crumples } from '../bridge/crumple';

afterAll(() => {
  vi.unstubAllGlobals();
  elsewhere.dent = undefined;
});

/** (Whether the C# bends as dents.ts does is for tools/unity/cars/bend.mjs, which has a .NET. Here it always gives up.) */
test('a crumpled ambulance shows four pictures after the hit, in order, and also when the C# fails', () => {
  const crash = () => ({ Add() {}, Has() {}, Go() {}, Wait: () => false, Corners: () => 0, Take() {} });
  vi.stubGlobal('hosts', { crumple: { Crash: crash } });
  const make = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 6)));
  const shape = (g: THREE.Object3D) => (g.children[0] as THREE.Mesh).geometry;
  const places = (g: THREE.Object3D) => [...shape(g).getAttribute('position').array];
  const big = { x: 1, z: 3 };
  const [first, second] = [[{ x: 0, z: 3, deep: 0.6 }], [{ x: 0.3, z: -3, deep: 0.8 }]];

  const wanted = make();
  dentCar(wanted, first, big);
  const once = places(wanted);
  dentCar(wanted, second, big);

  crumples();
  crumpled(true);
  const car = make();
  const clean = shape(car);
  dentCar(car, first, big);
  for (let i = 0; i < 3; i++) crumpled();
  expect(shape(car)).toBe(clean);
  crumpled();
  expect(places(car)).toEqual(once);

  // Two hits at once: neither is lost.
  const other = make();
  dentCar(other, first, big);
  dentCar(other, second, big);
  expect(places(other)).toEqual(once);
  for (let i = 0; i < 4; i++) crumpled();
  expect(places(other)).toEqual(places(wanted));
});
