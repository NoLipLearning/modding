import * as THREE from 'three';
import type { Hat, Outfit } from '@ci/shared';
import { std } from './materials';
import type { DetailMounts } from './humanDetail';
import { lookSeed, variantFor, BUILD_WIDTH } from './sculpt/body';
import { APRON_COLORS, type SculptColors } from './sculpt/palette';

/**
 * Outfits and wearables (character plan C8): small shapes added onto the sculpted body, in the same
 * chunky toon style as the officer's belt gear. The body itself carries the colours; these are the
 * apron's skirt, a bow tie, a robe's skirt and slippers (vests, ties, collars and the like are sculpted
 * into the trunk: anatomy.ts, `wearOver`). Hats and glasses are `loose`: a head hit knocks
 * them off and they tumble on their own (see `humanView.knockOff`). Geometry and materials are
 * shared, none of it casts shadows, so a crowd stays cheap.
 */
export type Wear = {
  /** Every mesh added (hidden with the body when the skinned characters are shown). */
  meshes: THREE.Mesh[];
  /** Things that can come off, with what they are and the group they sit on. */
  loose: { what: 'hat' | 'glasses'; obj: THREE.Object3D; home: THREE.Object3D }[];
};

const geos = new Map<string, THREE.BufferGeometry>();
const shared = (k: string, make: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) geos.set(k, (g = make()));
  return g;
};
const box = (w: number, h: number, d: number) =>
  shared(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt: number, rb: number, h: number, seg = 10) =>
  shared(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const dome = (r: number) =>
  shared(`d${r}`, () => new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
const mats = new Map<number, THREE.Material>();
const mat = (hex: number) => {
  let m = mats.get(hex);
  if (!m) mats.set(hex, (m = std(hex, 0.8, 0)));
  return m;
};

/** Where things sit, in the rig's units (the root scales the 1.96 m rig to the sim's height). */
const HEAD_TOP = 0.3; // neck group: crown of the head
const HEAD_Y = 0.17; // neck group: middle of the head
const FACE_Z = 0.105; // neck group: front of the face
/** Glasses sit over the eyes (head centre y 0.183, eyes at x ±0.051, face front z ~0.14). */
const GLASSES_Y = 0.186;
const GLASSES_Z = 0.146;

const CAP_COLORS = [0xd23a3a, 0x2f5d7a, 0x1c1c20, 0x3e5a36, 0xf0f0ec, 0xe0a020];
const SLIPPER_COLORS = [0xf0b0c8, 0xf0f0ec, 0x7a5a3a];

export function addWear(c: SculptColors, at: DetailMounts): Wear {
  const out: Wear = { meshes: [], loose: [] };
  if (c.vest) return out; // officers wear the uniform (see `humanDetail.ts`)
  const seed = lookSeed(c);
  const tint = (list: readonly number[], salt: number) => list[((seed >>> salt) ^ salt) % list.length]!;
  const v = variantFor(c);
  const w = BUILD_WIDTH[c.build ?? 'average'];
  // The torso's front and back faces in the spine group (a belly pushes the front out).
  const front = 0.132 + 0.012 * v.belly;
  const keep = (m: THREE.Mesh, p: THREE.Object3D) => {
    m.castShadow = false;
    m.receiveShadow = true;
    p.add(m);
    out.meshes.push(m);
    return m;
  };
  const add = (
    geo: THREE.BufferGeometry,
    hex: number,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Object3D => {
    const m = new THREE.Mesh(geo, mat(hex));
    m.position.set(x, y, z);
    return keep(m, p);
  };
  const fx = (x: number) => x * w; // across the chest, the build's width
  const outfit: Outfit = c.outfit ?? 'tee';
  // Vests, hi-vis, the bib of an apron, ties, collars, pockets and buttons are sculpted into the
  // trunk itself (anatomy.ts, `wearOver`), so they fit every body. Only what hangs free or sits on
  // another part is added here.
  switch (outfit) {
    case 'apron':
      add(box(fx(0.34), 0.42, 0.012), tint(APRON_COLORS, 3), at.hips, 0, -0.16, front + 0.012);
      break;
    case 'bartender':
      add(box(0.07, 0.03, 0.02), 0x18181c, at.spine, 0, 0.57, front - 0.01); // bow tie
      break;
    case 'jogger':
      // Wristbands only: the race number on the chest read as a white patch on the shirt (Eric, Dec 20).
      for (const h of at.hands) add(cyl(0.045, 0.045, 0.05), 0xf0f0ec, h, 0, 0.05, 0);
      break;
    case 'robe': {
      // A skirt of towelling round the hips and thighs, not two flat boards (they stood off the legs
      // like a sandwich board from the side).
      add(cyl(fx(0.2), fx(0.235), 0.5, 14), c.top, at.hips, 0, -0.2, 0).scale.z = 0.78;
      const slip = tint(SLIPPER_COLORS, 7);
      for (const k of at.knees) add(box(0.11, 0.06, 0.2), slip, k, 0, -0.47, 0.05);
      break;
    }
    default:
      break;
  }
  // Things that come off sit in their own group on the head, so they can leave as one piece.
  const loose = (what: 'hat' | 'glasses') => {
    const g = new THREE.Group();
    at.neck.add(g);
    out.loose.push({ what, obj: g, home: at.neck });
    return g;
  };
  if (c.hat) {
    const g = loose('hat');
    hat(c.hat, g, tint(CAP_COLORS, 11), add);
    // A woman's long hair is wider than a man's short cut: the hat sits on it instead of sinking in.
    if (v.fem && v.hair !== 'bun')
      for (const m of g.children) {
        m.position.x *= 1.14;
        m.position.z *= 1.14;
        m.scale.multiply(new THREE.Vector3(1.14, 1.04, 1.14));
      }
  }
  if (c.glasses) {
    const g = loose('glasses');
    for (const s of [1, -1]) add(box(0.046, 0.032, 0.01), 0x111114, g, s * 0.052, GLASSES_Y, GLASSES_Z);
    add(box(0.024, 0.008, 0.01), 0x111114, g, 0, GLASSES_Y + 0.006, GLASSES_Z + 0.006);
  }
  return out;
}

type Add = (
  geo: THREE.BufferGeometry,
  hex: number,
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
) => THREE.Object3D;

function hat(kind: Hat, g: THREE.Object3D, color: number, add: Add): void {
  const top = HEAD_TOP - 0.05;
  switch (kind) {
    case 'cap':
      add(dome(0.115), color, g, 0, top, 0).scale.set(1, 0.75, 1.05);
      add(box(0.16, 0.012, 0.1), color, g, 0, top + 0.005, 0.15);
      break;
    case 'visor':
      add(cyl(0.118, 0.118, 0.035, 12), color, g, 0, top + 0.01, 0).scale.set(1, 1, 1.05);
      add(box(0.17, 0.012, 0.11), color, g, 0, top + 0.0, 0.16);
      break;
    case 'beanie':
      add(dome(0.122), color, g, 0, top - 0.01, 0).scale.set(1, 1.05, 1.05);
      add(cyl(0.124, 0.124, 0.04, 12), color, g, 0, top - 0.005, 0).scale.set(1, 1, 1.05);
      break;
    case 'hardhat':
      add(dome(0.13), 0xf2c500, g, 0, top, 0).scale.set(1, 0.85, 1.1);
      add(cyl(0.16, 0.16, 0.012, 14), 0xf2c500, g, 0, top + 0.004, 0.01);
      break;
    case 'headlamp':
      add(cyl(0.118, 0.118, 0.025, 12), 0x1c1c20, g, 0, HEAD_Y + 0.07, 0).scale.set(1, 1, 1.05);
      add(cyl(0.03, 0.03, 0.03, 8), 0xfff6c0, g, 0, HEAD_Y + 0.07, FACE_Z + 0.02).rotation.x = Math.PI / 2;
      break;
  }
}
