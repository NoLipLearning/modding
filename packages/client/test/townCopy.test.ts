import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { expect, test } from 'vitest';
import { siteExtrasOf, siteLevel } from '@ci/shared';
import { CATALOG } from '../src/content';
import { plainBox, plainCopy } from '../src/render/batch';
import { rb } from '../src/render/weaponModels';

const same = (a: THREE.BufferGeometry, b: THREE.BufferGeometry) => {
  for (const name of ['position', 'normal', 'uv'])
    expect(a.getAttribute(name).array, name).toEqual(b.getAttribute(name).array);
};

test('the quick boxes are the very same shapes three.js makes', () => {
  for (const [w, h, d] of [
    [1, 1, 1],
    [0.3, 2.05, 0.05],
    [7.7, 0.013, 123.4],
  ] as const)
    same(plainBox(w, h, d), new THREE.BoxGeometry(w, h, d).toNonIndexed());
  same(rb(0.3, 0.2, 0.1, 0.02), new RoundedBoxGeometry(0.3, 0.2, 0.1, 1, 0.02));
  same(plainCopy(new THREE.SphereGeometry(1, 8, 6)), new THREE.SphereGeometry(1, 8, 6).toNonIndexed());
});

test('copying a rounded box does not build a new one first', () => {
  expect(rb(0.31, 0.2, 0.1).constructor).toBe(THREE.BufferGeometry);
  expect(rb(0.31, 0.2, 0.1).clone().userData.rounded).toBe(true);
});

test('no call in town needs the town built again', () => {
  const town = CATALOG.levels['neighborhood']!;
  const patrol = siteLevel(town, null);
  for (const site of town.sites ?? [])
    expect(siteExtrasOf(siteLevel(town, site))?.base, site.id).toBe(patrol);
});
