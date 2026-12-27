import * as THREE from 'three';
import { expect, test } from 'vitest';
import { levelById } from '../src/content';
import { createSpareLamps, lampsNeeded } from '../src/render/spareLamps';

/**
 * Showing up to a call must not change how many lamps there are: every shader is built for a fixed number, and
 * a new one meant building all of them again, a three second freeze (Eric's reports 588 and 589).
 */
const count = (root: THREE.Object3D) => {
  const n = { point: 0, spot: 0, pointShadow: 0, spotShadow: 0 };
  root.traverseVisible((o) => {
    if (o instanceof THREE.PointLight) n[o.castShadow ? 'pointShadow' : 'point']++;
    if (o instanceof THREE.SpotLight) n[o.castShadow ? 'spotShadow' : 'spot']++;
  });
  return n;
};

test('every place in town is lit from the lamps that already hang there', () => {
  const town = levelById('neighborhood');
  expect([...lampsNeeded(town).values()].reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  const root = new THREE.Group();
  const lamps = createSpareLamps(town, root);
  const before = count(root);
  for (const site of town.sites ?? []) {
    const lit = (site.adds?.lights ?? []).map((l) => {
      const lamp = lamps.take(l);
      expect(lamp, `${site.id}: no spare ${l.kind} for ${l.id}`).not.toBeNull();
      expect(lamp!.intensity).toBe(l.intensity);
      return lamp!;
    });
    expect(count(root), site.id).toEqual(before);
    for (const l of lit) lamps.giveBack(l);
    expect(lit.every((l) => l.intensity === 0)).toBe(true);
  }
});
