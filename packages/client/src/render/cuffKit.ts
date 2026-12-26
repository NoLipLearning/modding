import * as THREE from 'three';
import { toon } from './style';

/**
 * Handcuffs on somebody's own wrists: a bracelet round each and the chain between them. (Their hands only went
 * behind their back before, with nothing on them.) The bracelets ride on the forearms and the chain is laid
 * between them every frame, so they fit any pose.
 */
export type WornCuffs = { set(on: boolean): void; update(): void };

const STEEL = 0x8d95a3;
let ring: THREE.BufferGeometry | null = null;
let link: THREE.BufferGeometry | null = null;
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** `wrists`: the joints the forearms hang from, and how far down each the wrist is (rig units). */
export function wornCuffs(root: THREE.Object3D, elbows: readonly THREE.Object3D[], down: number): WornCuffs {
  let rings: THREE.Mesh[] = [];
  let chain: THREE.Mesh | null = null;
  let on = false;
  const make = () => {
    ring ??= new THREE.TorusGeometry(0.1, 0.019, 6, 14).rotateX(Math.PI / 2);
    link ??= new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
    const steel = toon(STEEL);
    rings = elbows.map((e) => {
      const m = new THREE.Mesh(ring!, steel);
      m.position.y = -down;
      e.add(m);
      return m;
    });
    root.add((chain = new THREE.Mesh(link, steel)));
  };
  return {
    set(want) {
      if (want === on) return;
      on = want;
      if (on && !chain) make();
      for (const m of rings) m.visible = on;
      if (chain) chain.visible = on;
    },
    update() {
      if (!on || !chain) return;
      root.updateWorldMatrix(true, true);
      root.worldToLocal(rings[0]!.getWorldPosition(a));
      root.worldToLocal(rings[1]!.getWorldPosition(b));
      const far = a.distanceTo(b);
      // Wrists far apart (thrown about by a car): the chain has snapped.
      chain.visible = far > 0.02 && far < 0.5;
      chain.position.copy(a).add(b).multiplyScalar(0.5);
      chain.scale.set(1, far, 1);
      chain.quaternion.setFromUnitVectors(UP, b.sub(a).normalize());
    },
  };
}
