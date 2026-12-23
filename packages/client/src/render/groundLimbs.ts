import * as THREE from 'three';
import { groundY, layOnHill } from './terrain';

/**
 * Limbs lying on the ground (plan 08, step L8). The rules say which limb came off and where it
 * landed (`Driver.lost`, carried in every frame), so both co-op players, a late joiner and the
 * incident video all show the same forearm in the same gutter.
 */

type Lying = {
  limb: string;
  at: { x: number; z: number };
  ry: number;
  look: { skin: number; top: number; bottom: number };
};
/** Radius and length of each piece, and whether it wears a sleeve (`top`), a trouser leg or skin. */
const SHAPE: Record<string, { r: number; len: number; wear: 'skin' | 'top' | 'bottom' }> = {
  hand: { r: 0.042, len: 0.07, wear: 'skin' },
  arm: { r: 0.045, len: 0.3, wear: 'skin' },
  leg: { r: 0.065, len: 0.42, wear: 'bottom' },
};

export function createGroundLimbs(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  let key = '';
  const clear = () => {
    for (const o of [...group.children]) {
      group.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }
  };
  return {
    group,
    /** Shows exactly these limbs (rebuilt only when the list changes). */
    apply(list: readonly Lying[]): void {
      const k = list.map((l) => `${l.limb}@${l.at.x},${l.at.z}`).join('|');
      if (k === key) return;
      key = k;
      clear();
      for (const l of list) {
        const s = SHAPE[l.limb.slice(0, -1)] ?? SHAPE.arm!;
        const limb = new THREE.Mesh(
          new THREE.CapsuleGeometry(s.r, s.len, 4, 10),
          new THREE.MeshStandardMaterial({ color: l.look[s.wear], roughness: 0.8 }),
        );
        limb.rotation.set(0, l.ry, Math.PI / 2, 'YXZ');
        limb.position.set(l.at.x, groundY(l.at.x, l.at.z) + s.r + 0.01, l.at.z);
        limb.castShadow = true;
        // The torn end, and what ran out of it.
        const end = new THREE.Mesh(
          new THREE.SphereGeometry(s.r * 1.02, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x6a0d0d, roughness: 0.35 }),
        );
        end.position.y = s.len / 2;
        end.scale.y = 0.5;
        limb.add(end);
        const pool = new THREE.Mesh(
          new THREE.CircleGeometry(0.16 + s.len * 0.35, 20),
          new THREE.MeshStandardMaterial({
            color: 0x4a0606,
            roughness: 0.25,
            transparent: true,
            opacity: 0.85,
          }),
        );
        pool.rotation.x = -Math.PI / 2;
        const px = l.at.x - Math.cos(l.ry) * s.len * 0.5;
        const pz = l.at.z + Math.sin(l.ry) * s.len * 0.5;
        layOnHill(pool.quaternion, px, pz);
        pool.position.set(px, groundY(px, pz) + 0.012, pz);
        group.add(limb, pool);
      }
    },
  };
}
