import * as THREE from 'three';
import { buildHold } from './carryKit';
import type { DogView } from './dogView';
import { dropModel } from './partKit';

/** The thing the K9 is carrying (the sim's `dog.item`), held crosswise in his teeth. */
export function createDogCarry(scene: THREE.Object3D): {
  show(item: string | undefined, dog: DogView): void;
} {
  let shown: string | undefined;
  let held: THREE.Group | null = null;
  return {
    show(item, dog) {
      if (item !== shown) {
        if (held) dropModel(held);
        held = null;
        shown = item;
        const model = item ? buildHold(item) : null;
        if (model) {
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          model.position.sub(box.getCenter(new THREE.Vector3()));
          const turned = new THREE.Group().add(model);
          if (size.z > size.x) turned.rotation.y = Math.PI / 2;
          held = new THREE.Group().add(turned);
          scene.add(held);
        }
      }
      if (!held) return;
      held.visible = dog.root.visible && !!dog.mouth(held.position);
      held.rotation.y = dog.root.rotation.y;
    },
  };
}
