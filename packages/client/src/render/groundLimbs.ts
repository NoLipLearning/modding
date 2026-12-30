import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import * as THREE from 'three';
import { groundY, layOnHill } from './terrain';
import { BODY_SCALE, RIG } from '@ci/sim';
import type { HumanColors } from './humanView';
import { createSculptBody } from './sculpt/body';
import { stumpMesh } from './stump';

/**
 * Limbs lying on the ground (plan 08, step L8). The rules say which limb came off and where it
 * landed (`Driver.lost`, carried in every frame), so both co-op players, a late joiner and the
 * incident video all show the same forearm in the same gutter. It is the very same limb: the same
 * shoe, sleeve and skin, sculpted like the one they had.
 */

type Lying = { limb: string; at: { x: number; z: number }; ry: number; look: HumanColors };
/** How wide the torn end is, and how far the pool spreads. */
const TORN: Record<string, { wide: number; pool: number }> = {
  hand: { wide: 0.12, pool: 0.19 },
  arm: { wide: 0.18, pool: 0.27 },
  leg: { wide: 0.235, pool: 0.31 },
};

export function createGroundLimbs(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  let key = '';
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x4a0606,
    roughness: 0.25,
    transparent: true,
    opacity: 0.85,
  });
  let own: THREE.BufferGeometry[] = [];
  const clear = () => {
    group.clear();
    for (const g of own) g.dispose();
    own = [];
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
        const side = l.limb.endsWith('L') ? 'L' : 'R';
        const kind = l.limb.slice(0, -1);
        const torn = TORN[kind] ?? TORN.arm!;
        const limb = new THREE.Group();
        const joint = new THREE.Group();
        limb.add(joint);
        const hand = new THREE.Group();
        if (kind === 'arm') hand.position.y = -RIG.foreArm;
        const body = createSculptBody(
          l.look,
          kind === 'leg'
            ? { [`knee${side}`]: joint }
            : kind === 'hand'
              ? { [`hand${side}`]: joint }
              : { [`elbow${side}`]: joint, [`hand${side}`]: hand },
        );
        if (kind === 'arm') joint.add(hand);
        for (const m of body.meshes) own.push(m.geometry);
        const end = stumpMesh(torn.wide);
        end.rotation.x = Math.PI; // the torn end points away from the limb
        joint.add(end);
        limb.scale.setScalar(BODY_SCALE);
        // On its side, the toe of the shoe along the ground.
        limb.rotation.set(0, l.ry, Math.PI / 2, 'YXZ');
        limb.updateMatrixWorld(true);
        const box = new THREE.Box3();
        for (const m of body.meshes) box.expandByObject(m, true);
        const mid = box.getCenter(new THREE.Vector3());
        if (ground) {
          ground.data.set([l.at.x, groundY(l.at.x, l.at.z), l.at.z, mid.x, box.min.y, mid.z]);
          limb.position.fromArray(ground.run(5, 6, 3));
        } else limb.position.set(l.at.x - mid.x, groundY(l.at.x, l.at.z) + 0.006 - box.min.y, l.at.z - mid.z);
        const disc = new THREE.CircleGeometry(torn.pool, 20);
        own.push(disc);
        const pool = new THREE.Mesh(disc, poolMat);
        pool.rotation.x = -Math.PI / 2;
        const { x: px, z: pz } = limb.position;
        layOnHill(pool.quaternion, px, pz);
        pool.position.set(px, groundY(px, pz) + 0.012, pz);
        group.add(limb, pool);
      }
    },
  };
}
