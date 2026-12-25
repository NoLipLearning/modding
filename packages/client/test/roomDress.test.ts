import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loadLevel } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import aptJson from '../../../content/levels/apartment.json';
import routeJson from '../../../content/levels/route9.json';
import { dressRooms } from '../src/render/roomDress';

const dressed = (json: unknown) => {
  const root = new THREE.Group();
  dressRooms(loadLevel(json), root);
  return root;
};
const box = (root: THREE.Object3D) => new THREE.Box3().setFromObject(root);

describe('room dressing', () => {
  it('fills the town buildings and the apartment, merged into a few meshes', () => {
    for (const json of [hoodJson, aptJson]) {
      const root = dressed(json);
      expect(root.children.length).toBeGreaterThan(0);
      expect(root.children.length).toBeLessThan(60);
      let tris = 0;
      for (const m of root.children as THREE.Mesh[])
        tris += (m.geometry.getIndex() ?? m.geometry.getAttribute('position')).count / 3;
      expect(tris).toBeGreaterThan(500);
      expect(tris).toBeLessThan(60_000);
    }
  });

  it('stays inside the rooms it dresses, between floor and ceiling', () => {
    const level = loadLevel(hoodJson);
    const b = box(dressed(hoodJson));
    const areas = level.interior!.rooms.flatMap((r) => r.areas);
    expect(b.min.y).toBeGreaterThan(-0.001);
    expect(b.max.y).toBeLessThanOrEqual(level.interior!.height + 0.01);
    expect(b.min.x).toBeGreaterThan(Math.min(...areas.map((a) => a.minX)) - 0.01);
    expect(b.max.x).toBeLessThan(Math.max(...areas.map((a) => a.maxX)) + 0.01);
  });

  it('a level with no insides gets nothing', () => {
    expect(dressed(routeJson).children.length).toBe(0);
  });
});
