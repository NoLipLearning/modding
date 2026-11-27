import * as THREE from 'three';
import { std } from './materials';
import type { HumanColors } from './humanView';

/**
 * Small extra blocks that give the box people a face and clothes: eyes, brows, nose, mouth, ears,
 * hair style, collar, buttons, pockets, belt, soles and thumbs; officers get a badge, radio and
 * shoulder patches. Everything stays blocky. None of it casts shadows, and geometry and materials
 * are shared between people, so a crowd stays cheap.
 */
export type DetailMounts = {
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  neck: THREE.Object3D;
  hands: readonly THREE.Object3D[];
  shoulders: readonly THREE.Object3D[];
  knees: readonly THREE.Object3D[];
};

const geos = new Map<string, THREE.BoxGeometry>();
const box = (w: number, h: number, d: number) => {
  const k = `${w}|${h}|${d}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
};
const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (hex: number, rough = 0.85, metal = 0) => {
  const k = `${hex}|${rough}|${metal}`;
  let m = mats.get(k);
  if (!m) mats.set(k, (m = std(hex, rough, metal)));
  return m;
};

/** Multiplies each colour channel by `f` (below 1 darkens). */
export function shade(hex: number, f: number): number {
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** A stable small number from the colours, so the same look always gets the same hair and beard. */
function lookSeed(c: HumanColors): number {
  let h = 2166136261;
  for (const v of [c.skin, c.top, c.bottom, c.hair]) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}

export type HairStyle = 'short' | 'long' | 'buzz' | 'cap';

/** Adds the detail blocks. Returns the meshes so the caller can hide them with the box body. */
export function addHumanDetail(c: HumanColors, at: DetailMounts): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const seed = lookSeed(c);
  const add = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    p.add(mesh);
    out.push(mesh);
    return mesh;
  };
  const officer = !!c.vest;
  const skinDark = mat(shade(c.skin, 0.82), 0.62);
  const hair = mat(c.hair, 0.95);
  const dark = mat(0x0b0b0d, 0.5);

  // Face (the head sphere sits at y 0.17, z 0.01 in the neck group; +z is the front).
  for (const s of [1, -1]) {
    add(box(0.034, 0.02, 0.012), mat(0xe8e4dc, 0.4), at.neck, s * 0.04, 0.186, 0.112);
    add(box(0.017, 0.018, 0.008), dark, at.neck, s * 0.038, 0.186, 0.119);
    const brow = add(box(0.042, 0.011, 0.014), hair, at.neck, s * 0.041, 0.213, 0.11);
    brow.rotation.z = s * -0.12;
    add(box(0.02, 0.046, 0.03), skinDark, at.neck, s * 0.101, 0.172, 0.005);
  }
  add(box(0.026, 0.048, 0.028), skinDark, at.neck, 0, 0.162, 0.117);
  add(box(0.05, 0.009, 0.01), mat(shade(c.skin, 0.55), 0.6), at.neck, 0, 0.118, 0.11);

  const style: HairStyle = officer ? 'buzz' : (['short', 'long', 'buzz', 'cap'] as const)[seed % 4]!;
  if (style === 'long') add(box(0.2, 0.17, 0.06), hair, at.neck, 0, 0.14, -0.08);
  if (style === 'cap') {
    const cap = mat(shade(c.top, 0.7), 0.9);
    add(box(0.23, 0.07, 0.23), cap, at.neck, 0, 0.27, 0.0);
    add(box(0.2, 0.014, 0.1), cap, at.neck, 0, 0.24, 0.15);
  }
  if (!officer && (seed >> 3) % 3 === 0) {
    // Beard and moustache.
    add(box(0.16, 0.06, 0.05), hair, at.neck, 0, 0.1, 0.085);
    add(box(0.07, 0.014, 0.012), hair, at.neck, 0, 0.133, 0.113);
  }

  // Torso: collar, button line or zip, pockets (torso box is 0.42 x 0.56 x 0.25 centred at y 0.3).
  const topDark = mat(shade(c.top, 0.62), 0.9);
  const front = officer ? 0.142 : 0.127;
  add(box(0.22, 0.045, 0.06), topDark, at.spine, 0, 0.575, 0.095);
  if (!officer) {
    add(box(0.012, 0.5, 0.006), topDark, at.spine, 0, 0.3, front);
    for (const s of [1, -1]) add(box(0.1, 0.085, 0.006), topDark, at.spine, s * 0.1, 0.43, front);
  } else {
    // Badge, radio, name tag and shoulder patches.
    add(box(0.045, 0.055, 0.01), mat(0xc9a43a, 0.35, 0.8), at.spine, 0.11, 0.47, front + 0.004);
    add(box(0.1, 0.022, 0.008), mat(0xb8b8b8, 0.5, 0.4), at.spine, -0.11, 0.47, front + 0.002);
    add(box(0.055, 0.1, 0.035), dark, at.spine, -0.13, 0.36, front + 0.016);
    for (const sh of at.shoulders) add(box(0.104, 0.09, 0.07), mat(0x2c3e66, 0.9), sh, 0, -0.08, 0.0);
  }

  // Belt and buckle at the hips (hips box is 0.36 x 0.22 x 0.22).
  add(box(0.372, 0.05, 0.232), mat(officer ? 0x0c0c0c : 0x2a1c12, 0.7), at.hips, 0, 0.09, 0);
  add(box(0.045, 0.032, 0.008), mat(0x9a9a9a, 0.4, 0.8), at.hips, 0, 0.09, 0.118);
  if (officer) add(box(0.06, 0.16, 0.08), dark, at.hips, -0.21, -0.02, 0.02);

  // Soles under the shoes, and a thumb on each hand.
  for (const k of at.knees) add(box(0.108, 0.022, 0.262), mat(0x3a3a3a, 0.9), k, 0, -0.49, 0.05);
  const handMat = c.gloves ? mat(0x121212, 0.7) : mat(c.skin, 0.62);
  at.hands.forEach((h, i) =>
    add(box(0.022, 0.05, 0.026), handMat, h, (i === 0 ? 1 : -1) * 0.04, -0.01, 0.015),
  );
  return out;
}
