import * as THREE from 'three';
import { PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';

/** What the getaway driver left behind at the Quik Fuel. Pieces stand on their base at the origin and face +z. */
export const ROBBERY_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** The big one's phone, face up and lit, full of messages from one person. */
  rayPhone: () => {
    const k = new PartKit().box(0x16181c, [0.1, 0.014, 0.2], [0, 0.007, 0]);
    k.add(shine(0xe9eef2, 0.9), new THREE.BoxGeometry(0.088, 0.004, 0.18), [0, 0.0145, 0]);
    for (let i = 0; i < 5; i++)
      k.add(shine(0x4fae5a, 1), new THREE.BoxGeometry(0.05 + (i % 3) * 0.008, 0.003, 0.02), [
        -0.012 + (i % 3) * 0.004,
        0.0175,
        -0.066 + i * 0.032,
      ]);
    return k.build('set:rayPhone');
  },
  /** A large blue slush in a clear cup, with a red straw and the receipt tucked under it. */
  blueSlush: () =>
    new PartKit()
      .box(0xf4f1e8, [0.09, 0.003, 0.2], [0.09, 0.002, 0.07], [0, 0.5, 0])
      .tube(0x2f86d8, [0.075, 0.055, 0.2], [0, 0.103, 0], [0, 0, 0], 14)
      .tube(0x8cc4f0, [0.05, 0.078, 0.05], [0, 0.227, 0], [0, 0, 0], 14)
      .tube(0xf4f1e8, [0.08, 0.08, 0.012], [0, 0.206, 0], [0, 0, 0], 14)
      .tube(0xd8343a, [0.008, 0.008, 0.2], [0.02, 0.31, 0], [0, 0, -0.16], 6)
      .build('set:blueSlush'),
};
