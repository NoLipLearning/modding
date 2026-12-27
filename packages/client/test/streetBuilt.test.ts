import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILT } from '../src/render/streetBuilt';

/** The room the town leaves for each, long, high and wide: the size of the model file it replaced. */
const ROOM: Record<string, [number, number, number]> = {
  bathtub: [1.6, 0.68, 0.78],
  food_truck: [5.3, 2.9, 3.02],
  garbage_truck: [6.55, 3.2, 2.39],
  golf_cart: [2.2, 2.03, 1.25],
  ice_cream_truck: [5.1, 3.45, 2.2],
  motorbike: [2.12, 1.13, 0.7],
  propane_cage: [1.2, 1.4, 0.7],
  school_bus: [10.2, 3.1, 2.44],
  slide: [2.55, 1.55, 0.6],
  stop_sign: [0.75, 2.7, 0.33],
  tow_truck: [5, 2.54, 1.99],
};

describe('street things built in code', () => {
  it('are the ones the town leaves room for', () => {
    expect(Object.keys(BUILT).sort()).toEqual(Object.keys(ROOM).sort());
  });

  it.each(Object.keys(ROOM))('%s stands on the ground and fits its room', (name) => {
    const g = BUILT[name]!();
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    const [long, , wide] = ROOM[name]!;
    expect(Math.abs(box.min.y)).toBeLessThan(0.03);
    expect(Math.abs(size.x - long)).toBeLessThan(0.2);
    // Mirrors and a serving hatch may stick out, up where people walk under or past them.
    expect(size.z - wide).toBeLessThan(0.7);
    expect(Math.abs((box.min.x + box.max.x) / 2)).toBeLessThan(0.55);
  });
});
