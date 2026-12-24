import * as THREE from 'three';
import { RIG } from '@ci/sim';
import { strap, type BodyFit } from './bodyFit';
import type { SetParams, SetView } from './setKit';
import { paint, PartKit, shine } from './partKit';

/**
 * The wedding at The Anchor: a coat rack he has already married to somebody, two coasters and a basket
 * of wings, the wall of regulars, and the game nobody will let the patron watch. Pieces stand at the
 * origin facing +z; the ones for a table or a wall are lifted with `off.y`.
 */
const H = Math.PI / 2;
const WOOD = 0x3a2418;
const NAPKIN = 0xf4f0e6;

export const ANCHOR_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** A coat stand in a brown coat, with a bar napkin for a veil. */
  coatRack: () => {
    const k = new PartKit()
      .tube(WOOD, [0.035, 0.045, 1.72], [0, 0.88, 0])
      .tube(WOOD, [0.05, 0.05, 0.05], [0, 1.76, 0]);
    for (let i = 0; i < 4; i++) {
      const a = i * H + 0.4;
      k.box(WOOD, [0.05, 0.05, 0.34], [Math.sin(a) * 0.15, 0.05, Math.cos(a) * 0.15], [0.12, a, 0]);
      k.box(WOOD, [0.03, 0.03, 0.2], [Math.sin(a) * 0.1, 1.6, Math.cos(a) * 0.1], [-0.6, a, 0]);
    }
    const COAT = 0x8a6238;
    k.tube(COAT, [0.13, 0.25, 0.86], [0, 1.1, 0.02], [0, 0, 0], 12)
      .tube(COAT, [0.05, 0.13, 0.1], [0, 1.56, 0.02], [0, 0, 0], 12)
      .tube(COAT, [0.065, 0.055, 0.62], [0.25, 1.18, 0.02], [0, 0, 0.16])
      .tube(COAT, [0.065, 0.055, 0.62], [-0.25, 1.18, 0.02], [0, 0, -0.16])
      .box(0x5e4022, [0.02, 0.84, 0.02], [0, 1.1, 0.24], [-0.14, 0, 0]);
    // The veil: one napkin over the knob, hanging down at the sides and back.
    k.box(NAPKIN, [0.24, 0.012, 0.24], [0, 1.795, 0], [0, 0.3, 0]);
    for (let i = 0; i < 3; i++) {
      const a = 0.3 + (i + 1) * H;
      k.box(NAPKIN, [0.24, 0.16, 0.012], [Math.sin(a) * 0.135, 1.72, Math.cos(a) * 0.135], [-0.18, a, 0]);
    }
    return k.build('set:coatRack');
  },
  /** For a table top: a coaster in front of each of them, and half a basket of wings. */
  weddingTable: () => {
    const k = new PartKit();
    for (const s of [-1, 1]) {
      k.tube(0xe8dcc0, [0.055, 0.055, 0.008], [s * 0.34, 0.004, 0.1], [0, 0, 0], 14);
      k.tube(0x9a2c28, [0.032, 0.032, 0.01], [s * 0.34, 0.005, 0.1], [0, 0, 0], 12);
    }
    k.tube(0xb8342a, [0.13, 0.1, 0.05], [-0.1, 0.025, -0.06], [0, 0, 0], 14);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      k.tube(
        0xc06a22,
        [0.018, 0.028, 0.085],
        [-0.1 + Math.cos(a) * 0.055, 0.06, -0.06 + Math.sin(a) * 0.055],
        [1.2, a, 0],
        8,
      );
    }
    for (let i = 0; i < 3; i++)
      k.tube(NAPKIN, [0.008, 0.011, 0.07], [0.1 + i * 0.05, 0.01, -0.08 + i * 0.03], [H, i * 1.3, 0], 6);
    return k.build('set:weddingTable');
  },
  /** Twenty years of regulars, for a wall: a dozen small frames hung by someone in a hurry. */
  regularsWall: () => {
    const k = new PartKit();
    const skins = [0xd9a07a, 0x9a6a48];
    for (let i = 0; i < 12; i++) {
      const x = -0.78 + (i % 4) * 0.52;
      const y = 0.17 + Math.floor(i / 4) * 0.36;
      const tilt = Math.sin(i * 4.7) * 0.07;
      k.box(0x20140d, [0.4, 0.3, 0.02], [x, y, 0.01], [0, 0, tilt]);
      k.box(0xd8ceb4, [0.34, 0.24, 0.022], [x, y, 0.012], [0, 0, tilt]);
      // Two or three heads in each, never quite in the middle.
      for (let j = 0; j < 2 + (i % 2); j++) {
        const hx = x - 0.09 + j * 0.085 + 0.02 * Math.sin(i * 3 + j);
        const hy = y + 0.015 + 0.02 * Math.sin(i + j * 2);
        k.box(0x3a4a66, [0.07, 0.08, 0.006], [hx, hy - 0.07, 0.025]);
        k.tube(skins[(i + j) % 2]!, [0.029, 0.029, 0.008], [hx, hy, 0.026], [H, 0, 0], 10);
      }
    }
    return k.build('set:regularsWall');
  },
  /** The game, on a bracket: hang it with its bottom at `off.y`. */
  barTv: () => {
    const group = new PartKit()
      .box(0x14161a, [1.24, 0.74, 0.07], [0, 0.37, 0.12])
      .box(0x2a2d33, [0.2, 0.2, 0.09], [0, 0.4, 0.045])
      .add(shine(0x2f8a45, 0.9), new THREE.BoxGeometry(1.16, 0.66, 0.01), [0, 0.37, 0.156])
      .add(shine(0xf0f4ff, 0.9), new THREE.BoxGeometry(0.012, 0.52, 0.004), [-0.1, 0.34, 0.163])
      .add(shine(0xf0f4ff, 0.9), new THREE.BoxGeometry(0.34, 0.07, 0.004), [-0.36, 0.63, 0.163])
      .build('set:barTv', false);
    const players = new PartKit();
    for (let i = 0; i < 10; i++)
      players.add(shine(i % 2 ? 0xe8e8f0 : 0xd84a3a, 1), new THREE.BoxGeometry(0.028, 0.045, 0.004), [
        -0.4 + ((i * 0.37) % 0.8),
        0.14 + ((i * 0.23) % 0.42),
        0.164,
      ]);
    const team = players.build('set:barTv:team', false);
    group.add(team);
    return {
      group,
      update: (_set, _since, t) => {
        team.position.x = 0.1 * Math.sin(t * 0.7);
        team.position.y = 0.03 * Math.sin(t * 1.9);
      },
    };
  },
};

/** A bar napkin tucked into his collar, front and centre, so it reads as a minister's. In the chest's space. */
export const napkinCollar = (fit: BodyFit): THREE.Group => {
  const at = [0.01, RIG.neckY - 0.12, 0.19] as const;
  return new PartKit()
    .add(paint(NAPKIN), strap(fit, [0.17, 0.2, 0.014], at, [-0.1, 0, 0.07]), [0, 0, 0])
    .add(paint(0xd8d2c2), strap(fit, [0.02, 0.2, 0.018], at, [-0.1, 0, 0.07]), [0, 0, 0])
    .build('wear:napkinCollar');
};
