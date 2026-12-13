import * as THREE from 'three';
import type { Hat, Outfit } from '@ci/shared';
import { std } from './materials';
import { shade } from './sculpt/palette';
import type { DetailMounts } from './humanDetail';
import { lookSeed, variantFor, BUILD_WIDTH } from './sculpt/body';
import type { SculptColors } from './sculpt/palette';

/**
 * Outfits and wearables (character plan C8): small shapes added onto the sculpted body, in the same
 * chunky toon style as the officer's belt gear. The body itself carries the colours; these are the
 * apron, the tie, the hood, the hi-vis stripes. Hats and glasses are `loose`: a head hit knocks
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
const sph = (r: number) => shared(`s${r}`, () => new THREE.SphereGeometry(r, 10, 8));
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
const APRON_COLORS = [0x3e6a3a, 0x8a6a3a, 0xe8e4da, 0x2f4a6e];
const TIE_COLORS = [0xa02a2a, 0x2a4a8a, 0x6a2a6a, 0x2a2a2a];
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
  const back = -0.128;
  const add = (
    geo: THREE.BufferGeometry,
    hex: number,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(geo, mat(hex));
    m.position.set(x, y, z);
    m.castShadow = false;
    m.receiveShadow = true;
    p.add(m);
    out.meshes.push(m);
    return m;
  };
  const fx = (x: number) => x * w; // across the chest, the build's width
  const outfit: Outfit = c.outfit ?? 'tee';
  switch (outfit) {
    case 'apron': {
      const col = tint(APRON_COLORS, 3);
      add(box(fx(0.26), 0.26, 0.012), col, at.spine, 0, 0.2, front + 0.006);
      add(box(fx(0.34), 0.42, 0.012), col, at.hips, 0, -0.16, front + 0.012);
      add(box(0.018, 0.2, 0.01), col, at.spine, fx(0.1), 0.42, front - 0.01);
      add(box(0.018, 0.2, 0.01), col, at.spine, fx(-0.1), 0.42, front - 0.01);
      add(box(0.06, 0.05, 0.016), 0xf0f0ec, at.spine, fx(0.08), 0.27, front + 0.014); // name tag
      break;
    }
    case 'bartender':
      for (const s of [1, -1])
        add(box(fx(0.11), 0.46, 0.014), 0x18181c, at.spine, s * fx(0.085), 0.2, front + 0.006);
      add(box(0.07, 0.03, 0.02), 0x18181c, at.spine, 0, 0.57, front - 0.01); // bow tie
      break;
    case 'tank':
      add(cyl(0.05, 0.05, 0.006, 7), 0xa08a5a, at.spine, fx(0.04), 0.18, front + 0.004).rotation.x =
        Math.PI / 2;
      add(cyl(0.03, 0.03, 0.006, 6), 0x8a5a3a, at.spine, fx(-0.07), 0.32, front + 0.004).rotation.x =
        Math.PI / 2;
      break;
    case 'jogger':
      add(box(fx(0.16), 0.12, 0.01), 0xf0f0ec, at.spine, 0, 0.3, front + 0.006); // race number
      add(box(0.02, 0.06, 0.006), 0x1c1c20, at.spine, -0.02, 0.3, front + 0.012);
      add(box(0.02, 0.06, 0.006), 0x1c1c20, at.spine, 0.02, 0.3, front + 0.012);
      for (const h of at.hands) add(cyl(0.045, 0.045, 0.05), 0xf0f0ec, h, 0, 0.05, 0);
      break;
    case 'polo':
      for (const s of [1, -1])
        add(box(0.06, 0.03, 0.05), c.top, at.spine, s * 0.045, 0.58, front - 0.02).rotation.z = s * 0.5;
      for (let i = 0; i < 3; i++)
        add(box(0.012, 0.012, 0.008), 0xf0f0ec, at.spine, 0, 0.53 - i * 0.04, front + 0.004);
      break;
    case 'hoodie':
      add(box(fx(0.22), 0.14, 0.09), c.top, at.spine, 0, 0.58, back - 0.01); // the hood, down
      for (const s of [1, -1])
        add(cyl(0.006, 0.006, 0.14, 5), 0xe8e4da, at.spine, s * 0.035, 0.46, front + 0.006);
      add(box(fx(0.22), 0.09, 0.02), c.top, at.spine, 0, 0.06, front + 0.008); // front pocket
      break;
    case 'robe': {
      for (const z of [front + 0.01, back - 0.008])
        add(box(fx(0.36), 0.5, 0.014), c.top, at.hips, 0, -0.2, z);
      add(box(fx(0.4), 0.04, 0.3), c.top, at.hips, 0, 0.1, 0).scale.set(1, 1, 0.95); // the sash
      add(box(0.09, 0.03, 0.05), c.top, at.hips, fx(0.1), 0.08, front + 0.03); // the knot
      const slip = tint(SLIPPER_COLORS, 7);
      for (const k of at.knees) add(box(0.11, 0.06, 0.2), slip, k, 0, -0.47, 0.05);
      break;
    }
    case 'suit': {
      add(box(0.07, 0.16, 0.01), 0xf0f0ec, at.spine, 0, 0.5, front + 0.002); // shirt
      add(box(0.04, 0.3, 0.012), tint(TIE_COLORS, 5), at.spine, 0, 0.4, front + 0.008);
      for (const s of [1, -1])
        add(box(0.05, 0.2, 0.014), 0x15161a, at.spine, s * 0.06, 0.47, front + 0.004).rotation.z = s * -0.35;
      break;
    }
    case 'hivis':
      for (const z of [front + 0.008, back - 0.008]) {
        add(box(fx(0.3), 0.44, 0.012), 0xd8f020, at.spine, 0, 0.22, z);
        for (const y of [0.12, 0.28]) add(box(fx(0.31), 0.03, 0.016), 0xc8ccd4, at.spine, 0, y, z);
      }
      break;
    case 'biker':
      for (const s of [1, -1])
        add(box(fx(0.12), 0.46, 0.016), 0x1a1410, at.spine, s * fx(0.09), 0.22, front + 0.008);
      add(box(fx(0.3), 0.46, 0.016), 0x1a1410, at.spine, 0, 0.22, back - 0.008);
      add(cyl(0.08, 0.08, 0.008, 10), 0xc8a040, at.spine, 0, 0.3, back - 0.02).rotation.x = Math.PI / 2; // back patch
      break;
    case 'cardigan':
      for (const s of [1, -1]) add(box(0.025, 0.48, 0.012), c.top, at.spine, s * 0.03, 0.22, front + 0.006);
      for (let i = 0; i < 4; i++)
        add(cyl(0.01, 0.01, 0.008, 6), 0xe8e4da, at.spine, 0.03, 0.4 - i * 0.1, front + 0.014).rotation.x =
          Math.PI / 2;
      break;
    case 'uniform': {
      // Plain grey tunic (no insignia, no flags). Detail 1: collar, buttons, belt, boots. 2: plus gut, suspenders,
      // pocket pack, key ring, shoulder boards. 3: plus pocket flaps, neckerchief, thermos, watch, coffee cup, cuffs.
      const D = tl80Opt.detail;
      const brass = 0xc9a23a;
      const leather = 0x2a1f18;
      add(box(fx(0.15), 0.05, 0.1), shade(c.top, 0.85), at.spine, 0, 0.6, front - 0.045); // stand collar
      for (const s of [1, -1]) {
        if (D >= 2) {
          add(box(0.075, 0.016, 0.1), shade(c.top, 0.7), at.spine, s * fx(0.2), 0.595, 0).rotation.z =
            s * -0.25;
          add(box(0.014, 0.4, 0.016), shade(c.top, 0.8), at.spine, s * fx(0.065), 0.32, front + 0.008);
        }
        for (let i = 0; i < (D === 1 ? 3 : 4); i++)
          add(
            cyl(0.012, 0.012, 0.008, 6),
            brass,
            at.spine,
            s * fx(0.06),
            0.5 - i * 0.1,
            front + 0.016,
          ).rotation.x = Math.PI / 2;
      }
      if (D >= 2) add(sph(0.12), c.top, at.spine, 0, 0.04, front - 0.06).scale.set(1.25, 0.7, 0.75); // gut over the belt
      add(box(fx(0.4), 0.05, 0.32), leather, at.hips, 0, 0.09, 0); // belt
      add(box(D === 1 ? 0.06 : 0.09, 0.06, 0.014), brass, at.hips, 0, 0.09, front + 0.05); // plain buckle
      if (D >= 2) {
        add(box(0.05, 0.035, 0.016), leather, at.hips, 0, 0.09, front + 0.058);
        add(cyl(0.02, 0.02, 0.012, 8), 0xd8d8d0, at.hips, fx(0.17), 0.075, front + 0.01).rotation.x =
          Math.PI / 2;
        for (const s of [1, -1])
          add(box(0.016, 0.42, 0.012), leather, at.spine, s * fx(0.11), 0.34, front + 0.012);
        add(box(0.05, 0.07, 0.016), 0xf2f0e8, at.spine, fx(-0.1), 0.43, front + 0.012); // cigarette pack
        add(box(0.05, 0.02, 0.016), 0xc02a2a, at.spine, fx(-0.1), 0.4, front + 0.02);
      }
      if (D >= 3) {
        for (const s of [1, -1]) {
          add(box(0.07, 0.05, 0.012), shade(c.top, 0.78), at.spine, s * fx(0.12), 0.26, front + 0.012); // pocket flaps
          add(cyl(0.008, 0.008, 0.006, 6), brass, at.spine, s * fx(0.12), 0.245, front + 0.02).rotation.x =
            Math.PI / 2;
          add(box(0.07, 0.02, 0.014), shade(c.top, 0.8), at.spine, s * fx(0.2), 0.57, 0.02); // shoulder-board trim
        }
        add(box(fx(0.12), 0.05, 0.06), 0x7a5a3c, at.spine, 0, 0.58, front - 0.03).rotation.z = 0.05; // neckerchief
        add(box(0.05, 0.05, 0.05), 0x7a5a3c, at.spine, 0.03, 0.54, front - 0.01).rotation.z = 0.7; // its knot
        add(cyl(0.035, 0.035, 0.12, 8), 0xa0a4a8, at.hips, fx(-0.2), 0.0, 0.0); // thermos on the belt
        add(cyl(0.036, 0.036, 0.03, 8), 0x2a2e33, at.hips, fx(-0.2), 0.075, 0.0); // its cap
        const watch = at.hands[1];
        if (watch) add(cyl(0.045, 0.045, 0.025, 8), 0xc9a23a, watch, 0, 0.07, 0); // wristwatch
        for (const h of at.hands) add(cyl(0.05, 0.05, 0.02, 8), shade(c.top, 0.7), h, 0, 0.1, 0); // sleeve cuffs
        const cup = at.hands[0];
        if (cup) {
          add(cyl(0.036, 0.03, 0.08, 10), 0xf0f0ec, cup, 0, 0.0, 0.07); // coffee cup in his left hand
          add(cyl(0.038, 0.038, 0.014, 10), 0x2a2e33, cup, 0, 0.045, 0.07); // its lid
          add(cyl(0.032, 0.032, 0.02, 10), 0x5a3a22, cup, 0, 0.042, 0.07); // coffee
        }
      }
      for (const k of at.knees) add(box(0.11, 0.2, 0.2), leather, k, 0, -0.38, 0.03); // boots
      break;
    }
    case 'tee':
      break;
  }
  // Things that come off sit in their own group on the head, so they can leave as one piece.
  const loose = (what: 'hat' | 'glasses') => {
    const g = new THREE.Group();
    at.neck.add(g);
    out.loose.push({ what, obj: g, home: at.neck });
    return g;
  };
  if (c.hat) hat(c.hat, loose('hat'), c.hat === 'peaked' ? c.top : tint(CAP_COLORS, 11), add);
  if (c.facial) facialHair(c, at.neck, add);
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
) => THREE.Mesh;

/** TL80's big moustache with curled tips, a full beard, bushy brows, and a cigarette with a live ember. */
/** How much detail TL80 gets: 1 plain and chunky, 2 the v4 look, 3 the richest (Eric picks; preview page can switch it). */
export const tl80Opt: { detail: 1 | 2 | 3 } = { detail: 2 };
const emberMat = std(0xff7a1a, 0.5, 0);
emberMat.emissive.set(0xff5a10);
emberMat.emissiveIntensity = 1.6;
export const TL80_EMBER = emberMat;
function facialHair(c: SculptColors, neck: THREE.Object3D, add: Add): void {
  const D = tl80Opt.detail;
  const hair = c.hair;
  const dark = shade(hair, 0.55);
  const grey = 0xb8b2a6;
  if (D === 1) {
    // light: three chunky blocks, like the rest of the town's faces
    add(box(0.14, 0.09, 0.07), hair, neck, 0, 0.085, 0.105);
    add(box(0.15, 0.04, 0.04), dark, neck, 0, 0.125, 0.15);
    for (const s of [1, -1]) add(box(0.05, 0.016, 0.02), dark, neck, s * 0.05, 0.215, 0.14);
    return;
  }
  // beard: a round bush wrapped from ear to ear under the mouth, with a grey streak and a pointed tip
  add(sph(0.12), hair, neck, 0, 0.085, 0.075).scale.set(1.0, 0.85, 0.95);
  add(sph(0.05), grey, neck, 0, 0.06, 0.15).scale.set(0.8, 1.3, 0.6);
  add(sph(0.045), shade(hair, 0.8), neck, 0, 0.025, 0.12).scale.set(1, 1.2, 0.9);
  for (const s of [1, -1]) add(sph(0.03), grey, neck, s * 0.075, 0.1, 0.12);
  // moustache: on the lip, thick middle, wings sweeping down-out, tips curling back up
  add(box(0.09, 0.03, 0.035), dark, neck, 0, 0.118, 0.152);
  for (const s of [1, -1]) {
    add(box(0.07, 0.024, 0.032), dark, neck, s * 0.07, 0.108, 0.145).rotation.z = s * -0.35;
    add(sph(0.024), dark, neck, s * 0.112, 0.092, 0.138).scale.set(0.9, 1.1, 0.9);
    add(box(0.016, 0.04, 0.022), dark, neck, s * 0.127, 0.12, 0.134).rotation.z = s * 0.35;
  }
  // brows: angled, heavy in the middle
  for (const s of [1, -1]) {
    add(box(0.055, 0.02, 0.022), dark, neck, s * 0.05, 0.218, 0.14).rotation.z = s * 0.28;
    add(box(0.03, 0.026, 0.022), dark, neck, s * 0.03, 0.214, 0.141).rotation.z = s * 0.28;
  }
  // cigarette from the corner of the mouth, angled out, with a live ember
  const stick = add(box(0.014, 0.014, 0.095), 0xf0f0ec, neck, 0.062, 0.1, 0.19);
  stick.rotation.y = -0.45;
  const tip = new THREE.Mesh(sph(0.011), emberMat);
  tip.position.set(0.062 + Math.sin(0.45) * 0.0475, 0.1, 0.19 + Math.cos(0.45) * 0.0475);
  tip.userData.ember = true;
  neck.add(tip);
  if (D >= 3) {
    // richest: a red nose bulb, weathered cheeks, eye bags, grey brow streaks, ear tufts, wax-tipped moustache, smoke
    add(sph(0.028), 0xd68a6a, neck, 0, 0.165, 0.158);
    for (const s of [1, -1]) {
      add(sph(0.03), 0xd9937a, neck, s * 0.075, 0.15, 0.11).scale.set(1, 0.8, 0.5); // ruddy cheeks
      add(box(0.04, 0.008, 0.012), shade(c.skin, 0.7), neck, s * 0.05, 0.188, 0.15); // eye bags
      add(box(0.03, 0.012, 0.022), grey, neck, s * 0.07, 0.222, 0.138).rotation.z = s * 0.28; // grey brow tips
      add(box(0.01, 0.03, 0.01), grey, neck, s * 0.1, 0.17, 0.05); // ear tufts
      add(sph(0.01), 0xe0d8b0, neck, s * 0.132, 0.145, 0.13); // wax on the moustache tips
    }
    for (let i = 0; i < 3; i++) {
      // smoke: three drifting puffs over the ember
      const puff = new THREE.Mesh(sph(0.01 + i * 0.004), mat(0xcfd2d6));
      puff.position.set(0.13 + i * 0.012, 0.11 + i * 0.04, 0.2);
      neck.add(puff);
    }
  }
}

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
    case 'peaked': {
      // Plain grey peaked cap. Detail 1: a flat-topped block and visor. 2: tapered crown, band, tilted visor. 3: plus a cord, a sweat stain.
      const D = tl80Opt.detail;
      if (D === 1) {
        add(cyl(0.15, 0.155, 0.09, 12), color, g, 0, top + 0.02, 0).scale.set(1, 1, 1.05);
        add(box(0.19, 0.014, 0.1), 0x2a1f18, g, 0, top - 0.02, 0.185);
        break;
      }
      add(cyl(0.135, 0.158, 0.1, 16), shade(color, 1.1), g, 0, top + 0.03, 0).scale.set(1, 1, 1.05);
      add(cyl(0.16, 0.16, 0.03, 16), 0x2a2e33, g, 0, top - 0.012, 0).scale.set(1, 1, 1.05);
      add(box(0.19, 0.014, 0.1), 0x2a1f18, g, 0, top - 0.025, 0.185).rotation.x = 0.3;
      if (D >= 3) {
        add(cyl(0.162, 0.162, 0.008, 16), 0xc9a23a, g, 0, top + 0.012, 0).scale.set(1, 1, 1.05); // gold cord over the band
        add(sph(0.03), shade(color, 0.8), g, -0.08, top + 0.06, 0.05).scale.set(1, 0.4, 1); // sweat stain
        add(box(0.012, 0.016, 0.012), 0xc9a23a, g, 0.1, top + 0.0, 0.12); // cord button
        add(box(0.04, 0.012, 0.03), shade(color, 0.7), g, 0, top + 0.082, 0.04); // a little dent in the crown
      }
      break;
    }
    case 'headlamp':
      add(cyl(0.118, 0.118, 0.025, 12), 0x1c1c20, g, 0, HEAD_Y + 0.07, 0).scale.set(1, 1, 1.05);
      add(cyl(0.03, 0.03, 0.03, 8), 0xfff6c0, g, 0, HEAD_Y + 0.07, FACE_Z + 0.02).rotation.x = Math.PI / 2;
      break;
  }
}
