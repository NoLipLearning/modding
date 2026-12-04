import * as THREE from 'three';
import type { LongGunId } from '@ci/sim';
import { Bag, mats } from './weaponModels';

/**
 * Placeholder chest-cam long guns (L2): a simple faceted shotgun, beanbag gun and rifle, held by the
 * same right-hand grip as the pistol so the hands line up. The barrel points down -z, the stock runs
 * back toward the shoulder. Real models and firing come with L3 to L5; this only shows what is carried.
 */
export type LongGunParts = {
  group: THREE.Group;
  muzzle: THREE.Vector3;
  look(id: LongGunId | undefined): void;
};

export function buildLongGuns(): LongGunParts {
  const M = mats();
  const group = new THREE.Group();
  const models = new Map<LongGunId, THREE.Group>();
  const make = (furniture: THREE.Material, barrel: number, mag: boolean): THREE.Group => {
    const g = new THREE.Group();
    const b = new Bag();
    // Receiver just above the grip, barrel forward, stock back, pistol grip under the hand.
    b.box(0.045, 0.06, 0.2, M.black, 0, 0.0, -0.02);
    b.box(0.022, 0.022, barrel, M.dark, 0, 0.012, -0.12 - barrel / 2, 0, 0, 0, 0.006);
    b.box(0.05, 0.045, 0.22, furniture, 0, -0.03, -0.2);
    b.box(0.04, 0.07, 0.26, furniture, 0, -0.02, 0.2, 0.12);
    b.box(0.032, 0.085, 0.04, furniture, 0, -0.06, 0.05, -0.25);
    if (mag) b.box(0.03, 0.1, 0.05, M.black, 0, -0.07, -0.05, 0.15);
    b.build(g);
    group.add(g);
    return g;
  };
  models.set('beanbag', make(M.orange, 0.42, false));
  models.set('shotgun', make(M.black, 0.42, false));
  models.set('rifle', make(M.frame, 0.36, true));
  const muzzle = new THREE.Vector3(0, 0.012, -0.6);
  const look = (id: LongGunId | undefined) => {
    for (const [k, g] of models) g.visible = k === (id ?? 'shotgun');
  };
  look(undefined);
  return { group, muzzle, look };
}
