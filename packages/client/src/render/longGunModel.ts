import * as THREE from 'three';
import type { LongGunId } from '@ci/sim';
import { toon } from './style';
import { GRIP } from './weaponModels';
import { buildWorldLongGun } from './worldLongGuns';

/**
 * The long guns in the officer's own hands: the same ones everybody else carries (worldLongGuns.ts), moved so
 * that their grip is where the pistol's is, and lit a little from inside like the other tools in view. Until
 * Dec 24 this was a plain black block. The left hand goes under the front (`FORE_END`, handGrips.ts).
 */
export type LongGunParts = {
  group: THREE.Group;
  muzzle: THREE.Vector3;
  look(id: LongGunId | undefined): void;
};

/** Lit from inside, light wood comes out as orange as the beanbag gun, and the two must never be mixed up. */
const DARKER: Record<number, number> = { 0x9a5a2c: 0x4e2f1a };
/** From the grip of the guns in other people's hands (worldLongGuns.ts) to the one in his. */
const SHIFT = [0, GRIP.y + 0.1, GRIP.z - 0.03] as const;
/** The middle of what the left hand holds, the pump or the rifle's fore-end, and how thick it is. */
export const FORE_END = { at: [0, SHIFT[1] - 0.042, SHIFT[2] - 0.27] as const, r: 0.033 };

export function buildLongGuns(): LongGunParts {
  const group = new THREE.Group();
  group.position.set(...SHIFT);
  const models = new Map<LongGunId, THREE.Group>();
  for (const id of ['beanbag', 'shotgun', 'rifle'] as const) {
    const g = buildWorldLongGun(id);
    g.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
      if (!m.isMesh) return;
      const was = m.material.color.getHex();
      const hex = DARKER[was] ?? was;
      m.material = toon(hex, { raw: true, emissive: hex, emissiveIntensity: 0.32 });
      m.frustumCulled = false;
    });
    models.set(id, g);
    group.add(g);
  }
  const muzzle = new THREE.Vector3(0, -0.01, -0.52);
  const look = (id: LongGunId | undefined) => {
    for (const [k, g] of models) g.visible = k === (id ?? 'shotgun');
  };
  look(undefined);
  return { group, muzzle, look };
}
