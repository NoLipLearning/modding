import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { heightAt, SEA, type Level } from '@ci/shared';
import { expect, it, vi } from 'vitest';
import { buildEdges } from '../src/render/edgeKit';
import { dryGround } from '../src/render/terrain';
import { buildWorldDetail } from '../src/render/worldDetail';

/**
 * People and wheels stand on the boardwalk and the pier, not sunk in them (Eric, Dec 24: "you always end up
 * clipping it into something else"): the planks were drawn 14 cm over the ground. And the sea lies below them.
 */
const level = JSON.parse(
  readFileSync(new URL('../../../content/levels/neighborhood.json', import.meta.url), 'utf8'),
) as Level;
const plank = level.edges!.filter((e) => e.kind === 'pier' || e.kind === 'boardwalk').map((e) => e.area!);

// (A stand-in for the canvas the signs are painted on.)
const g: object = new Proxy(() => {}, {
  get: (_, k) => (k === 'then' ? undefined : () => g),
  set: () => true,
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
const root = new THREE.Group();
buildEdges(level, root);
root.updateMatrixWorld(true);
/** The highest thing drawn at a point under knee height. */
function top(x: number, z: number): number {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 0.45, z), new THREE.Vector3(0, -1, 0), 0, 3);
  return (
    ray
      .intersectObject(root, true)
      .find((h) => h.face!.normal.clone().transformDirection(h.object.matrixWorld).y > 0.5)?.point.y ?? -9
  );
}

it('the planks are where feet are', () => {
  for (const a of plank)
    for (let k = 1; k < 20; k++) {
      const x = a.minX + ((a.maxX - a.minX) * k) / 20;
      const z = (a.minZ + a.maxZ) / 2 + 0.3;
      expect(Math.abs(top(x, z) - heightAt(level, x, z)), `at ${x},${z}`).toBeLessThan(0.04);
    }
});

it('the sea is well below the planks, with no ground over it', () => {
  expect(SEA).toBeLessThan(-0.8);
  expect(top(110, 30)).toBeCloseTo(SEA, 1);
  expect(heightAt(level, 110, 30)).toBe(SEA);
  const lot = new THREE.Mesh(dryGround(level, 400, 1), new THREE.MeshBasicMaterial());
  const at = (x: number, z: number) => {
    const b = level.bounds;
    const from = new THREE.Vector3(x - (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2 - z, 1);
    return new THREE.Raycaster(from, new THREE.Vector3(0, 0, -1)).intersectObject(lot).length;
  };
  expect(at(110, 30)).toBe(0);
  expect(at(60, 30)).toBeGreaterThan(0);
});

it('house porches, steps and kerbs are where feet are too', () => {
  const houses = level.props.filter((p) => p.kind === 'house');
  const town = new THREE.Group();
  buildWorldDetail(level, town, 1);
  town.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const high = (x: number, z: number) => {
    ray.set(new THREE.Vector3(x, 0.45, z), new THREE.Vector3(0, -1, 0));
    ray.far = 0.45;
    return ray.intersectObject(town, true).find((h) => (h.object as THREE.Mesh).isMesh)?.point.y ?? 0;
  };
  expect(houses.length).toBeGreaterThan(5);
  for (const h of houses) {
    const w = (h.params as { w: number }).w / 2;
    const [c, s] = [Math.cos(h.rotY ?? 0), Math.sin(h.rotY ?? 0)];
    // Out of the front door, which is at z = -1 in the house's own space.
    for (const out of [0.3, 0.7, 1.05, 1.45, 2.2]) {
      const [x, z] = [h.pos.x + (w + out) * c - s, h.pos.z - (w + out) * s - c];
      expect(high(x, z), `${out} m out of the door at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.06);
    }
  }
});
