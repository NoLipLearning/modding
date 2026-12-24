import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { aimJet, jetTime, type Frame } from '@ci/sim';
import { flames } from '../src/render/flames';
import { createPuffs } from '../src/render/smokePuffs';
import { cutsOf, MAX_CUTS, wetAt } from '../src/render/waterCuts';

/** A hose onto a fire at 0,0 from six metres off. */
const jet = aimJet({ x: 0, y: 1, z: 6 }, { x: 0, y: 0, z: 0 }, 12);
const frame = {
  fireCrew: { crew: 12, men: [], jets: [{ ...jet, man: 1, t: jetTime(jet), hit: true }] },
} as unknown as Frame;

/** How much of an instanced mesh there is. */
const bulk = (m: THREE.InstancedMesh) => {
  const at = new THREE.Matrix4();
  let sum = 0;
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, at);
    sum += Math.cbrt(Math.abs(at.determinant()));
  }
  return sum;
};

describe('water goes through things', () => {
  it('follows the stream, and nowhere else', () => {
    const cuts = cutsOf(frame);
    expect(cuts.length).toBeGreaterThan(0);
    expect(cuts.length).toBeLessThanOrEqual(MAX_CUTS);
    expect(wetAt(cuts, 0, 0.4, 0).k).toBeGreaterThan(0.6);
    expect(wetAt(cuts, 4, 0.4, 0).k).toBe(0);
    expect(cutsOf(null)).toEqual([]);
  });

  it('cuts a hole in the flames', () => {
    const f = flames(
      'x',
      Array.from({ length: 20 }, (_, i) => ({ x: Math.cos(i) * 0.5, y: 0, z: Math.sin(i) * 0.5, h: 0.8 })),
    );
    const body = f.group.children.find(
      (c) => (c as THREE.InstancedMesh).instanceColor,
    ) as THREE.InstancedMesh;
    f.draw(2, 1);
    const dry = bulk(body);
    f.draw(2, 1, cutsOf(frame));
    expect(bulk(body)).toBeLessThan(dry * 0.75);
  });

  it('blows the smoke out of its way', () => {
    const run = (cuts: ReturnType<typeof cutsOf>) => {
      const p = createPuffs(10);
      p.add(0.2, 0.6, 0.3, { up: 0, life: 6 });
      for (let i = 0; i < 20; i++) p.update(1 / 30, undefined, cuts);
      const m = new THREE.Matrix4();
      p.mesh.getMatrixAt(0, m);
      return Math.hypot(m.elements[12]!, m.elements[14]!);
    };
    expect(run(cutsOf(frame))).toBeGreaterThan(run([]) + 0.3);
  });
});
