import * as THREE from 'three';
import { createDyeSmoke } from './dyeSmoke';
import { paint, PartKit } from './partKit';
import { HAT } from './outfitKit';
import { BAND_MID, EDGE_DROP, EDGE_Y, EDGE_Z } from './sculpt/hatLine';
import type { SetParams, SetView } from './setKit';

/**
 * Probable Cause Donuts for a crew: the glass case over the pink ones, with a full bag of powdered sugar on top of it,
 * the box the clerk put aside, and the birthday boy's hat. Pieces stand on their base at the origin and face +z.
 */
const PINK = 0xf3a6c6;
const STEEL = 0xb8bec8;
const DUST = new THREE.Color(0xa9b0bd);
const WHITE = new THREE.Color(0xffffff);

const glass = () =>
  new THREE.MeshBasicMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.16, depthWrite: false });

/** A paper bag of it, two pounds, blue band round the middle. */
const sugarBag = (k: PartKit, open: boolean) => {
  k.box(0xf4f1e8, [0.2, 0.24, 0.13], [0, 0.12, 0]);
  k.box(0x2f5fb0, [0.204, 0.09, 0.134], [0, 0.12, 0]);
  k.box(0xf4f1e8, [0.12, 0.03, 0.137], [0, 0.12, 0]);
  if (open) k.tube(0xffffff, [0.062, 0.05, 0.05], [0, 0.255, 0], [0.1, 0, 0.2], 9);
  else k.box(0xe4dfd0, [0.19, 0.05, 0.05], [0, 0.262, 0]);
  return k;
};

/** The hat, standing on its rim: striped cardboard, a pompom, and the elastic that went. */
const hat = (k: PartKit, y = 0, z = 0) => {
  const at = (r1: number, r2: number, h: number, up: number, c: number) =>
    k.tube(c, [r1, r2, h], [0, y + up, z], [0, 0, 0], 18);
  // Every band ends where the next begins, so the cone is one cone.
  const wide = (up: number) => 0.105 * (1 - up / 0.3);
  const bands = [0xff5fa8, 0xffe45c, 0x38b6e0, 0xff5fa8, 0xffe45c];
  bands.forEach((c, i) => at(wide((i + 1) * 0.05), wide(i * 0.05), 0.05, i * 0.05 + 0.025, c));
  k.add(paint(0xffffff), new THREE.IcosahedronGeometry(0.034, 1), [0, y + 0.262, z]);
  return k;
};

export const DONUT_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** Set to `open`: the lid comes up all at once, and what stood on it goes over. */
  pinkCase: () => {
    const [W, T, D] = [0.6, 0.3, 0.42];
    const group = new THREE.Group();
    const frame = new PartKit();
    for (const x of [-W / 2, W / 2])
      for (const z of [-D / 2, D / 2]) frame.box(STEEL, [0.016, T, 0.016], [x, T / 2, z]);
    for (const z of [-D / 2, D / 2]) frame.box(STEEL, [W, 0.016, 0.016], [0, 0.008, z]);
    for (const x of [-W / 2, W / 2]) frame.box(STEEL, [0.016, 0.016, D], [x, 0.008, 0]);
    group.add(frame.bake('set:pinkCase'));
    const pane = glass();
    pane.side = THREE.DoubleSide;
    const panes = new PartKit();
    for (const z of [-D / 2, D / 2]) panes.add(pane, new THREE.PlaneGeometry(W, T), [0, T / 2, z]);
    for (const x of [-W / 2, W / 2])
      panes.add(pane, new THREE.PlaneGeometry(D, T), [x, T / 2, 0], [0, Math.PI / 2, 0]);
    group.add(panes.build('set:pinkCase:glass', false));
    // The lid turns about its back edge.
    const lid = new PartKit()
      .box(STEEL, [W + 0.02, 0.018, D + 0.02], [0, 0.009, D / 2])
      .box(0x3a3e46, [0.14, 0.02, 0.02], [0, 0.024, D - 0.02])
      .bake('set:pinkCase:lid');
    lid.position.set(0, T, -D / 2);
    const shut = sugarBag(new PartKit(), false).bake('set:pinkCase:bag');
    shut.position.set(0.12, T + 0.018, -0.02);
    shut.rotation.y = 0.25;
    const spilt = new THREE.Group();
    const burst = sugarBag(new PartKit(), true).bake('set:pinkCase:burst');
    burst.position.set(0.34, 0.065, 0.12);
    burst.rotation.set(Math.PI / 2, 0, 0.5);
    const heap = new PartKit();
    for (const [x, z, r] of [
      [0.42, 0.33, 0.13],
      [0.3, 0.4, 0.08],
      [0.5, 0.2, 0.09],
      [0, 0.05, 0.12],
    ] as const)
      heap.add(paint(0xfbfaf5), new THREE.SphereGeometry(1, 10, 6).scale(r, r * 0.24, r * 0.9), [
        x,
        r * 0.18,
        z,
      ]);
    spilt.add(burst, heap.build('set:pinkCase:sugar'));
    const cloud = createDyeSmoke(DUST, WHITE);
    group.add(lid, shut, spilt, cloud.points);
    return {
      group,
      update: (set, since) => {
        const open = set === 'open';
        const k = open ? Math.min(1, since * 7) : 0;
        lid.rotation.x = -1.9 * k * (1 + 0.12 * Math.sin(since * 14) * Math.exp(-since * 4));
        shut.visible = !open;
        spilt.visible = open;
        cloud.update(open ? since : null);
      },
    };
  },
  /** Shut, taped, and a note on it in marker. */
  debBox: () =>
    new PartKit()
      .box(PINK, [0.36, 0.09, 0.26], [0, 0.045, 0])
      .box(0xe88fb6, [0.366, 0.02, 0.266], [0, 0.09, 0])
      .box(0xfff27a, [0.14, 0.004, 0.12], [0.03, 0.102, 0.02], [0, 0.12, 0])
      .box(0x1c1e26, [0.08, 0.003, 0.02], [0.03, 0.105, -0.005], [0, 0.12, 0])
      .box(0xb02a22, [0.11, 0.003, 0.014], [0.03, 0.105, 0.035], [0, 0.12, 0])
      .build('set:debBox'),
  /** On its side, where it came off. */
  partyHat: () => {
    const g = new THREE.Group();
    const h = hat(new PartKit()).build('set:partyHat');
    h.rotation.z = Math.PI / 2 - 0.34;
    h.position.set(0.12, 0.1, 0);
    g.add(h);
    return g;
  },
};

export const DONUT_WEARS = {
  partyHat: {
    on: 'head' as const,
    make: () =>
      hat(new PartKit(), EDGE_Y + BAND_MID - EDGE_DROP * EDGE_Z + 0.06, HAT.z).build('wear:partyHat'),
  },
};
