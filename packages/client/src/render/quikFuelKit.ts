import { patch, shove, type BodyFit } from './bodyFit';
import * as THREE from 'three';
import { PartKit } from './partKit';
import type { SetParams, SetView } from './setKit';

/**
 * The man at the Quik Fuel counter: a five and a pack of gum he is still trying to pay for, the grip
 * sticking out of his waistband, and the pistol once it is on the counter next to the gum.
 */
const BILL = 0x8fb087;
const GUN = 0x23252a;

/** A black pistol lying on its side: slide along +x, grip toward +z. */
const lying = (): PartKit =>
  new PartKit()
    .box(GUN, [0.2, 0.034, 0.038], [0, 0.017, -0.03])
    .box(0x3a3d44, [0.15, 0.03, 0.022], [-0.02, 0.016, -0.003])
    .box(0x17181b, [0.052, 0.034, 0.125], [-0.062, 0.017, 0.055], [0, -0.16, 0])
    .box(0x3a3d44, [0.05, 0.012, 0.03], [0.012, 0.016, 0.018]);

export const QUIK_FUEL_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  gumAndFive: () =>
    new PartKit()
      .box(BILL, [0.156, 0.005, 0.067], [-0.07, 0.004, 0.01], [0, 0.22, 0])
      .box(0x55754e, [0.045, 0.006, 0.04], [-0.07, 0.0045, 0.01], [0, 0.22, 0])
      .box(0xe9f0e2, [0.02, 0.0065, 0.02], [-0.13, 0.0045, 0.03], [0, 0.22, 0])
      .box(0x2f8fd0, [0.085, 0.018, 0.045], [0.08, 0.009, -0.01], [0, -0.3, 0])
      .box(0xf4f6f8, [0.05, 0.019, 0.02], [0.08, 0.0095, -0.01], [0, -0.3, 0])
      .build('set:gumAndFive'),
  counterPistol: () => lying().build('set:counterPistol'),
};

/** Held out by the grip, between a thumb and a finger. */
export const pinchedPistol = (): THREE.Group => lying().build('hold:pinchedPistol');

/** The grip and the back of the slide, over the belt on the right of the belly. */
export const waistGrip = (fit: BodyFit): THREE.Group => {
  const z = 0.2 + shove(fit, patch(-0.1, 0.17, 0.2, 0.05, 0.16), [0, 0, 1], 0.02);
  return new PartKit()
    .box(GUN, [0.055, 0.15, 0.05], [-0.1, 0.2, z], [-0.1, 0, 0.35])
    .box(0x3a3d44, [0.057, 0.1, 0.03], [-0.102, 0.205, z + 0.015], [-0.1, 0, 0.35])
    .box(GUN, [0.06, 0.06, 0.05], [-0.06, 0.11, z], [-0.1, 0, 0.35])
    .build('wear:waistGrip');
};
