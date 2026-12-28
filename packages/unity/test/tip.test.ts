import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createMateTools } from '../../client/src/render/worldTools';

// The flame of a suspect's pistol hung in the air below his hands (Dec 28): the spot was one number for all, older than the way the gun is held.
describe('where a shot leaves the gun in somebody else’s hand', () => {
  const hand = new THREE.Group();
  hand.position.set(3, 1, -2);
  hand.rotation.set(0.4, 1.1, -0.3);
  hand.scale.setScalar(1.5);
  const tools = createMateTools(hand);
  for (const [name, weapon, long] of [
    ['pistol', 1],
    ['taser', 2],
    ['spray', 3],
    ['shotgun', 4, 'shotgun'],
    ['beanbag gun', 4, 'beanbag'],
    ['rifle', 4, 'rifle'],
    ['machine gun', 4, 'lmg'],
  ] as const)
    it(`is the front end of the ${name}`, () => {
      for (const kick of [0, 1]) {
        tools.set(weapon, kick, 100, true, long);
        hand.updateMatrixWorld(true);
        const swing = hand.children[0]!;
        const at = swing.worldToLocal(tools.tip());
        const box = new THREE.Box3();
        swing.children
          .find((m) => m.visible)!
          .traverseVisible((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.geometry.computeBoundingBox();
            const to = new THREE.Matrix4().copy(swing.matrixWorld).invert().multiply(mesh.matrixWorld);
            box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(to));
          });
        // The barrel points along -z.
        expect(Math.abs(at.z - box.min.z)).toBeLessThan(0.02);
        expect(at.x).toBeGreaterThan(box.min.x);
        expect(at.x).toBeLessThan(box.max.x);
        expect(at.y).toBeGreaterThan(box.max.y - 0.12);
        expect(at.y).toBeLessThan(box.max.y);
      }
    });
});
