import * as THREE from 'three';
import type { Face } from '@ci/sim';
import { std } from './materials';

/**
 * Faces by mood (character plan C9). The sculpted head keeps its calm painted face; the other five
 * moods lay a few small shapes over it (brows, lids, a mouth, a sweat drop, a red nose), so nothing
 * on the head is rebuilt. Positions are in the neck pivot's space, rig units (see `sculpt/anatomy.ts`:
 * head centre y 0.183, eyes at x ±0.056 y 0.185 on a surface at z 0.125, brows at y 0.244 z 0.135, mouth at
 * y 0.071 z 0.146, nose tip y 0.123 z 0.2; measured by casting rays at the sculpted head).
 */
export type FaceKit = {
  set(face: Face | undefined): void;
  setSkin(hex: number): void;
  /** Every mesh, for hiding with the body. */
  meshes: THREE.Mesh[];
};

const EYE_X = 0.056;
const EYE_Y = 0.185;
const EYE_Z = 0.128;
const BROW_Y = 0.246;
const BROW_Z = 0.14;
const MOUTH_Y = 0.071;
const MOUTH_Z = 0.15;

const geos = new Map<string, THREE.BufferGeometry>();
const box = (w: number, h: number, d: number) => {
  const k = `${w}|${h}|${d}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
};
const ball = (r: number) => {
  const k = `s${r}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.SphereGeometry(r, 8, 6)));
  return g;
};
const mats = new Map<number, THREE.Material>();
const mat = (hex: number) => {
  let m = mats.get(hex);
  if (!m) mats.set(hex, (m = std(hex, 0.7, 0)));
  return m;
};
const INK = 0x1a1210;

export function createFaceKit(neck: THREE.Object3D, skin: number): FaceKit {
  const meshes: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  const groups = new Map<Exclude<Face, 'calm'>, THREE.Group>();
  let shown: Exclude<Face, 'calm'> | undefined;
  let skinHex = skin;

  const add = (
    g: THREE.Group,
    geo: THREE.BufferGeometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat(hex));
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = false;
    g.add(m);
    meshes.push(m);
    return m;
  };
  /** Brows: `tilt` > 0 lifts the inner ends (worried), < 0 drops them (angry). */
  const brows = (g: THREE.Group, tilt: number, lift = 0, thick = 0.013) => {
    for (const s of [1, -1])
      add(g, box(0.05, thick, 0.012), INK, s * 0.047, BROW_Y + lift, BROW_Z, -s * tilt);
  };
  /** Lids over the eyes in skin colour: `k` 0.5 half shut, 1 shut. */
  const lid = (g: THREE.Group, k: number) => {
    for (const s of [1, -1]) {
      const h = 0.05 * k;
      lids.push(add(g, box(0.042, h, 0.01), skinHex, s * EYE_X, EYE_Y + 0.025 - h / 2, EYE_Z + 0.004));
    }
  };
  const build = (face: Exclude<Face, 'calm'>): THREE.Group => {
    const g = new THREE.Group();
    neck.add(g);
    switch (face) {
      case 'nervous':
        brows(g, 0.4, 0.012);
        add(g, box(0.036, 0.008, 0.01), INK, 0, MOUTH_Y, MOUTH_Z);
        add(g, ball(0.011), 0x9ad8ff, 0.112, 0.235, 0.07).scale.set(1, 1.5, 1); // a sweat drop
        add(g, ball(0.008), 0x9ad8ff, -0.115, 0.205, 0.06).scale.set(1, 1.5, 1);
        break;
      case 'drunk':
        lid(g, 0.5);
        add(g, ball(0.026), 0xd23a3a, 0, 0.124, 0.19); // a red nose, over the tip (z 0.2)
        add(g, box(0.05, 0.009, 0.01), INK, 0.006, MOUTH_Y - 0.004, MOUTH_Z, 0.28); // a crooked grin
        break;
      case 'hostile':
        brows(g, -0.45, -0.008, 0.017);
        add(g, box(0.05, 0.011, 0.01), INK, 0, MOUTH_Y, MOUTH_Z);
        for (const s of [1, -1])
          add(g, box(0.014, 0.01, 0.01), INK, s * 0.028, MOUTH_Y - 0.006, MOUTH_Z, s * 0.7);
        break;
      case 'pain':
        brows(g, 0.5, 0.008, 0.016);
        lid(g, 0.8);
        add(g, ball(0.024), INK, 0, MOUTH_Y - 0.004, MOUTH_Z - 0.012).scale.set(1.2, 0.8, 0.5); // open, gritted
        break;
      case 'out':
        lid(g, 1);
        for (const s of [1, -1])
          for (const r of [0.8, -0.8]) add(g, box(0.04, 0.008, 0.01), INK, s * EYE_X, EYE_Y, EYE_Z + 0.01, r); // X eyes
        add(g, ball(0.016), INK, 0.004, MOUTH_Y - 0.004, MOUTH_Z - 0.01).scale.set(1, 0.7, 0.5);
        break;
    }
    groups.set(face, g);
    return g;
  };

  return {
    meshes,
    set(wanted) {
      const face = wanted === 'calm' ? undefined : wanted; // calm is the painted face itself
      if (face === shown) return;
      if (shown) groups.get(shown)!.visible = false;
      shown = face;
      if (face) (groups.get(face) ?? build(face)).visible = true;
    },
    setSkin(hex) {
      if (hex === skinHex) return;
      skinHex = hex;
      for (const l of lids) l.material = mat(hex);
    },
  };
}
