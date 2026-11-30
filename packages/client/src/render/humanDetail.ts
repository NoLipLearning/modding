import * as THREE from 'three';
import { std } from './materials';
import type { HumanColors } from './humanView';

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

/** Adds the officer detail blocks (none for anyone else). Returns the meshes so the caller can hide them with the body. */
export function addHumanDetail(c: HumanColors, at: DetailMounts): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  if (!c.vest) return out;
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
  const dark = mat(0x0b0b0d, 0.5);
  const front = 0.142; // the vest's front face in the spine group
  // Badge, radio, name tag and shoulder patches.
  add(box(0.045, 0.055, 0.01), mat(0xc9a43a, 0.35, 0.8), at.spine, 0.11, 0.47, front + 0.004);
  add(box(0.1, 0.022, 0.008), mat(0xb8b8b8, 0.5, 0.4), at.spine, -0.11, 0.47, front + 0.002);
  add(box(0.055, 0.1, 0.035), dark, at.spine, -0.13, 0.36, front + 0.016);
  for (const sh of at.shoulders) add(box(0.104, 0.09, 0.07), mat(0x2c3e66, 0.9), sh, 0, -0.08, 0.0);
  // Duty belt holster.
  add(box(0.06, 0.16, 0.08), dark, at.hips, -0.21, -0.02, 0.02);
  return out;
}
