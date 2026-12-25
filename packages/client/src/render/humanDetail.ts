import * as THREE from 'three';
import { ownLit } from './bodyLight';
import { std } from './materials';
import type { HumanColors } from './humanView';
import { BUILD_WIDTH, variantFor } from './sculpt/body';

/**
 * Small extra blocks on officers: badge, radio, name tag, shoulder patches and a holster. The face,
 * hair, clothes, belt, soles and hands are part of the sculpted body now (see `sculpt.ts`). None of
 * these cast shadows, and geometry and materials are shared between people, so a crowd stays cheap.
 */
export type DetailMounts = {
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  neck: THREE.Object3D;
  hands: readonly THREE.Object3D[];
  shoulders: readonly THREE.Object3D[];
  knees: readonly THREE.Object3D[];
};

const geos = new Map<string, THREE.BufferGeometry>();
const box = (w: number, h: number, d: number) => {
  const k = `${w}|${h}|${d}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.BoxGeometry(w, h, d)));
  return g;
};
const cyl = (rt: number, rb: number, h: number, seg: number) => {
  const k = `c${rt}|${rb}|${h}|${seg}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.CylinderGeometry(rt, rb, h, seg)));
  return g;
};
const tor = (r: number, t: number) => {
  const k = `t${r}|${t}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new THREE.TorusGeometry(r, t, 5, 10)));
  return g;
};
const mats = new Map<string, THREE.MeshToonMaterial>();
const mat = (hex: number, rough = 0.85, metal = 0) => {
  const k = `${hex}|${rough}|${metal}`;
  let m = mats.get(k);
  if (!m) mats.set(k, (m = ownLit(std(hex, rough, metal))));
  return m;
};

/** Adds the officer detail blocks (none for anyone else). Returns the meshes so the caller can hide them with the body. */
export function addHumanDetail(c: HumanColors, at: DetailMounts): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  if (!c.vest) return out;
  const belly = variantFor(c).belly;
  // A broader build carries its vest and belt further out, and everything pinned to them with it.
  const wide = BUILD_WIDTH[c.build ?? 'average'];
  const add = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geo, m);
    const k = p === at.spine || p === at.hips ? wide : 1;
    mesh.position.set(x * k, y, z * k);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    p.add(mesh);
    out.push(mesh);
    return mesh;
  };
  const dark = mat(0x0b0b0d, 0.5);
  const leather = mat(0x17181c, 0.4);
  const steel = mat(0xc8ccd4, 0.3, 0.8);
  const gold = mat(0xe8b82a, 0.35, 0.8);
  const patchBlue = mat(0x2f5ccf, 0.8);
  const reflect = mat(0xf2c500, 0.5);
  const grip = mat(0x4a4e58, 0.5);
  const taser = mat(0xf0c000, 0.6);
  const front = 0.142; // the vest's front face in the spine group
  const bz = 0.026 * (belly === 2 ? 1 : belly === 1 ? 0.5 : 0); // belly pushes the belt gear forward
  // Chest: a chunky gold shield badge (wearer's left), name bar, shoulder radio with its antenna.
  add(cyl(0.034, 0.034, 0.012, 5), gold, at.spine, 0.115, 0.47, front + 0.004).rotation.x = Math.PI / 2;
  add(box(0.03, 0.03, 0.006), mat(0xfff0b0, 0.4), at.spine, 0.115, 0.47, front + 0.011);
  add(box(0.1, 0.024, 0.008), steel, at.spine, -0.11, 0.47, front + 0.002);
  add(box(0.058, 0.1, 0.038), dark, at.spine, -0.15, 0.37, front + 0.016);
  add(box(0.014, 0.014, 0.01), mat(0xd23030, 0.5), at.spine, -0.15, 0.405, front + 0.04);
  add(box(0.01, 0.12, 0.01), dark, at.spine, -0.165, 0.5, front + 0.004);
  add(box(0.012, 0.012, 0.012), dark, at.spine, -0.165, 0.565, front + 0.004);
  // Back: a reflective block-letter bar.
  for (let i = 0; i < 6; i++)
    add(box(0.026, 0.05, 0.008), reflect, at.spine, -0.087 + i * 0.035, 0.42, -0.142);
  add(box(0.22, 0.014, 0.008), reflect, at.spine, 0, 0.35, -0.142);
  // Round shoulder patches on the outer sleeves, with a gold rim.
  at.shoulders.forEach((sh, i) => {
    const out = i === 0 ? 1 : -1;
    for (const [r, h, m, o] of [
      [0.04, 0.012, gold, 0.078],
      [0.031, 0.014, patchBlue, 0.081],
    ] as const) {
      const p = add(cyl(r, r, h, 10), m, sh, out * o, -0.09, 0);
      p.rotation.z = Math.PI / 2;
    }
  });
  // Duty belt (hips group; the belt is at y +0.09). Holster with a pistol grip on the right hip.
  const hx = 0.216 + 0.008 * belly;
  add(box(0.058, 0.15, 0.09), leather, at.hips, -hx, -0.01, 0.03 + bz * 0.5);
  add(box(0.04, 0.05, 0.05), grip, at.hips, -hx, 0.098, -0.002 + bz * 0.5);
  add(box(0.062, 0.02, 0.094), steel, at.hips, -hx, 0.068, 0.03 + bz * 0.5);
  // Magazine pouches on the front left, a yellow taser holster and a flashlight on the left hip.
  for (const x of [0.075, 0.125]) add(box(0.04, 0.062, 0.042), leather, at.hips, x, 0.085, 0.128 + bz);
  add(box(0.052, 0.1, 0.06), taser, at.hips, hx, -0.005, 0.02 + bz * 0.4);
  add(cyl(0.013, 0.013, 0.12, 8), dark, at.hips, hx - 0.01, -0.09, -0.04);
  // Cuffs pouch and steel cuffs at the back.
  add(box(0.075, 0.065, 0.03), leather, at.hips, 0.0, 0.08, -0.13 - bz * 0.2);
  for (const x of [-0.07, -0.1]) {
    const ring = add(tor(0.02, 0.006), steel, at.hips, x, 0.075, -0.128 - bz * 0.2);
    ring.rotation.y = Math.PI / 2;
  }
  return out;
}
