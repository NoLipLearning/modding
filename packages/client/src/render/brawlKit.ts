import * as THREE from 'three';
import { BAND_MID, EDGE_DROP, EDGE_Y, EDGE_Z } from './sculpt/hatLine';
import { HAT } from './outfitKit';
import { paint, PartKit } from './partKit';

/**
 * What a bar fight is fought with (sim `driver/pile.ts`): the trophy fish off the wall, a folding chair, a traffic
 * cone; the hats that end up on the wrong heads; and the shoe somebody loses. Held things stand on the end they
 * are held by.
 */
const ball = (r: number, sx: number, sy: number, sz: number) =>
  new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz);
const H = Math.PI / 2;

export const BRAWL_HOLDS: Record<string, () => THREE.Group> = {
  bigFish() {
    const k = new PartKit()
      .add(paint(0x6f93a6, 0.35), ball(0.1, 0.55, 2.5, 1), [0, 0.34, 0])
      .add(paint(0xe8e4d4, 0.35), ball(0.09, 0.56, 2.35, 0.9), [0, 0.345, 0.026])
      // Tail, back fin, belly fin.
      .add(paint(0x4b6d80), new THREE.ConeGeometry(0.085, 0.13, 4).scale(0.2, 1, 1), [0, 0.045, 0])
      .add(
        paint(0x4b6d80),
        new THREE.ConeGeometry(0.06, 0.13, 4).scale(0.2, 1, 1),
        [0, 0.36, -0.115],
        [-0.7, 0, 0],
      )
      .add(
        paint(0x4b6d80),
        new THREE.ConeGeometry(0.04, 0.08, 4).scale(0.2, 1, 1),
        [0, 0.27, 0.105],
        [2.4, 0, 0],
      )
      .add(paint(0xb0665c), new THREE.TorusGeometry(0.02, 0.008, 6, 12), [0, 0.588, 0.008], [H, 0, 0]);
    for (const x of [-1, 1])
      k.add(paint(0xffffff, 0.3), ball(0.021, 1, 1, 1), [x * 0.043, 0.5, 0]).add(
        paint(0x111111, 0.4),
        ball(0.012, 1, 1, 1),
        [x * 0.058, 0.505, 0.004],
      );
    return k.build('hold:bigFish');
  },
  foldingChair() {
    const k = new PartKit();
    for (const x of [-0.17, 0.17])
      for (const z of [0, 0.045]) k.tube(0x9aa3ad, [0.013, 0.013, 0.78], [x, 0.38, z], [0, 0, 0], 8);
    return k
      .box(0xb5452f, [0.35, 0.3, 0.028], [0, 0.4, 0.03])
      .box(0xb5452f, [0.35, 0.17, 0.028], [0, 0.68, 0])
      .tube(0x9aa3ad, [0.016, 0.016, 0.36], [0, 0.03, 0.02], [0, 0, H], 8)
      .build('hold:foldingChair');
  },
  /** By the tip, the foot of it swung at people. */
  trafficCone: () =>
    new PartKit()
      .tube(0xf0641e, [0.13, 0.026, 0.5], [0, 0.25, 0], [0, 0, 0], 18)
      .tube(0xf4f2ea, [0.112, 0.09, 0.1], [0, 0.36, 0], [0, 0, 0], 18)
      .box(0xd8541a, [0.3, 0.035, 0.3], [0, 0.51, 0])
      .build('hold:trafficCone'),
  /** Only ever lying on the floor. */
  lostShoe: () =>
    new PartKit()
      .box(0xf0eee6, [0.085, 0.022, 0.22], [0, 0.011, 0])
      .add(paint(0x26262a), ball(0.05, 0.82, 0.8, 1.15), [0, 0.03, 0.055])
      .tube(0x26262a, [0.036, 0.042, 0.07], [0, 0.055, -0.055], [0, 0, 0], 12)
      .tube(0x0c0c0e, [0.029, 0.029, 0.004], [0, 0.0905, -0.055], [0, 0, 0], 12)
      .box(0xf4f2ea, [0.05, 0.006, 0.05], [0, 0.071, 0.02], [0.5, 0, 0])
      .build('hold:lostShoe'),
};

/** Tipped like every other hat, and the height its edge sits at. */
const TIP = -Math.atan(EDGE_DROP);
const EDGE = EDGE_Y + BAND_MID - EDGE_DROP * EDGE_Z;
const dome = () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, H);
const on = (geo: THREE.BufferGeometry, h: number, room = 0.008) => geo.scale(HAT.w + room, h, HAT.d + room);

export const BRAWL_WEARS: Record<string, { on: 'head'; make: () => THREE.Group }> = {
  /** Fishing hat: a soft brim that hangs, and a lure in the band. */
  'hat:bucket': {
    on: 'head',
    make: () =>
      new PartKit()
        .add(paint(0x8a8a5a), on(dome(), 0.125), [0, EDGE, HAT.z], [TIP, 0, 0])
        .add(
          paint(0x7a7a4c),
          on(new THREE.CylinderGeometry(1.0, 1.42, 1, 24, 1, true), 0.05),
          [0, EDGE - 0.018, HAT.z],
          [TIP, 0, 0],
        )
        .add(
          paint(0x5a5a36),
          on(new THREE.CylinderGeometry(1, 1.02, 1, 24, 1, true), 0.024, 0.012),
          [0, EDGE + 0.016, HAT.z],
          [TIP, 0, 0],
        )
        .add(paint(0xe04a2a, 0.3), ball(0.014, 0.8, 1.8, 0.8), [0.09, EDGE + 0.03, HAT.z + 0.09])
        .build('wear:hat:bucket'),
  },
  /** A paper party hat. */
  'hat:party': {
    on: 'head',
    make: () =>
      new PartKit()
        .tube(0x3aa0d8, [0.004, 0.075, 0.2], [0, HAT.top + 0.06, HAT.z], [TIP, 0, 0], 20)
        .tube(0xf4d23a, [0.033, 0.045, 0.03], [0, HAT.top + 0.055, HAT.z], [TIP, 0, 0], 20)
        .add(paint(0xf05a8a), ball(0.022, 1, 1, 1), [0, HAT.top + 0.165, HAT.z - 0.105 * EDGE_DROP])
        .build('wear:hat:party'),
  },
  /** A road worker's hard hat. */
  'hat:hard': {
    on: 'head',
    make: () =>
      new PartKit()
        .add(paint(0xf2c21a, 0.3), on(dome(), 0.135, 0.014), [0, EDGE, HAT.z], [TIP, 0, 0])
        .add(
          paint(0xf2c21a, 0.3),
          on(new THREE.CylinderGeometry(1.08, 1.12, 1, 24), 0.012, 0.014),
          [0, EDGE, HAT.z + 0.012],
          [TIP, 0, 0],
        )
        .add(
          paint(0xd8a812, 0.3),
          new THREE.BoxGeometry(0.03, 0.02, 0.2),
          [0, EDGE + 0.128, HAT.z - 0.01],
          [TIP, 0, 0],
        )
        .build('wear:hat:hard'),
  },
  /** The cone was a hat all along. */
  coneHat: {
    on: 'head',
    make: () =>
      new PartKit()
        .tube(0xf0641e, [0.026, 0.14, 0.44], [0, EDGE + 0.22, HAT.z], [TIP, 0, 0], 20)
        .tube(0xf4f2ea, [0.089, 0.112, 0.09], [0, EDGE + 0.16, HAT.z + 0.06 * EDGE_DROP], [TIP, 0, 0], 20)
        .box(0xd8541a, [0.34, 0.03, 0.34], [0, EDGE, HAT.z], [TIP, 0, 0])
        .build('wear:coneHat'),
  },
};
/** Whatever sits on the hair and presses it flat. */
export const PRESSES = (k: string): boolean =>
  k === 'headlamp' || k === 'hat:bucket' || k === 'hat:hard' || k === 'coneHat' || k === 'partyHat';

/** Things that stand on end in a hand lie on the floor: how far up the middle of them is then. */
export const LIES: Readonly<Record<string, number>> = {
  bigFish: 0.055,
  foldingChair: 0.03,
  trafficCone: 0.13,
};
