import * as THREE from 'three';
import { buildAmbulance, buildGurney } from './ambulance';
import { bodyLit } from './bodyLight';
import { createHumanView, type HumanColors } from './humanView';
import { oxygenMask } from './medicKit';
import { paint } from './partKit';
import { toon } from './style';
import { hanging } from './sculpt/fabric';

/**
 * One out-of-sight sample of everything that turns up in the middle of a call: small holes in an arm and in a
 * leg, a wound in the chest, the backup officer, the ambulance and what its crew brings. It is there so that
 * their shader programs are built with the rest while the screen changes over. Building one at the moment of the
 * first shot froze the picture (Eric's report 509, "lag spikes when shooting").
 */
export function createWarmKit(look: HumanColors, extra: readonly THREE.Object3D[] = []): THREE.Group {
  const kit = new THREE.Group();
  kit.name = 'warmKit';
  kit.visible = false;
  const h = createHumanView(look, kit);
  h.carve('spine', { x: 0, y: 0.15, z: 0.1 }, 0.03, 1);
  h.carve('neck', { x: 0, y: 0.15, z: 0.1 }, 0.02, 1);
  for (const limb of ['elbowL', 'kneeL'] as const) h.carve(limb, { x: 0, y: -0.1, z: 0.04 }, 0.008, 1);
  // Hats, masks and the like bend with the head: once dressed, they wear that kind of paint.
  h.pivots.neck!.add(oxygenMask());
  h.rig?.dress();
  h.carry.wear(['emsBack']);
  buildAmbulance(kit);
  buildGurney(kit);
  const sample = (mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.004, 4, 6), mat);
    m.castShadow = m.receiveShadow = true;
    kit.add(m);
  };
  sample(toon(0x2d394e)); // plain paint: a radio, a phone, whatever is held
  const coat = toon(0xffffff).clone();
  coat.vertexColors = true;
  sample(hanging(bodyLit(coat), 'twill')); // sleeves and coats
  const sheet = paint(0x5f7f9f);
  sheet.side = THREE.DoubleSide;
  sample(sheet); // cloth seen from both sides: a blanket
  kit.add(...extra);
  return kit;
}
