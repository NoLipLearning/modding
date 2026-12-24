import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './style';
import { rb } from './weaponModels';

/**
 * Chunky toon models of the things the officer finds and handles: phone, knife, bottle, wallet,
 * handcuffs, flashlight, driver's licence, drugs baggie and a dropped pistol. Real-world size in
 * metres, lying on the ground (long axis +x, up +y) with the origin at the item's centre on the
 * ground. Parts are merged per material, and the materials come from the toon cache, so a handful
 * of draw calls (or `parts()` for dropping them into a bigger batch) covers a whole scene of them.
 */
export type ItemKind =
  'phone' | 'knife' | 'bottle' | 'wallet' | 'cuffs' | 'flashlight' | 'licence' | 'baggie' | 'pistol' | 'can';

export const ITEM_KINDS: ItemKind[] = [
  'phone',
  'knife',
  'bottle',
  'wallet',
  'cuffs',
  'flashlight',
  'licence',
  'baggie',
  'pistol',
  'can',
];

type Part = { mat: THREE.Material; geo: THREE.BufferGeometry };

/** A small self-light so little dark objects still read as shapes at night. */
const t = (hex: number, glow = 0.2) => toon(hex, { raw: false, emissive: hex, emissiveIntensity: glow });
const lit = (hex: number, emissive: number, k: number) =>
  toon(hex, { raw: true, emissive, emissiveIntensity: k });

class Parts {
  readonly list: Part[] = [];
  add(mat: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    this.list.push({ mat, geo: g });
    return this;
  }
  box(
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    r = 0.003,
  ): this {
    return this.add(mat, rb(w, h, d, r), x, y, z, 0, ry, 0);
  }
}

function make(kind: ItemKind): Parts {
  const p = new Parts();
  switch (kind) {
    case 'phone': {
      const cover = t(0xc43c6e, 0.25);
      const dark = t(0x1c1e26, 0.1);
      const white = lit(0xffffff, 0xffffff, 1.1);
      p.box(cover, 0.158, 0.012, 0.078, 0, 0.006, 0, 0, 0.008);
      p.box(dark, 0.146, 0.003, 0.068, 0, 0.0125, 0, 0, 0.002);
      p.box(lit(0x0a0c14, 0x7aa4ff, 1.5), 0.134, 0.002, 0.058, 0, 0.0145, 0.0);
      p.add(dark, new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), -0.062, 0.0135, 0.0);
      // What is on it: a bar at the top, rows of little pictures, a message.
      p.box(white, 0.006, 0.0015, 0.05, 0.057, 0.0155, 0);
      const apps = [0xffc83a, 0x5ad06a, 0xff5a5a].map((c) => lit(c, c, 1));
      for (let i = 0; i < 6; i++)
        p.box(apps[((i >> 1) + (i % 2)) % 3]!, 0.015, 0.0015, 0.014, 0.034 - (i % 2) * 0.022, 0.0155, -0.018 + (i >> 1) * 0.018); // prettier-ignore
      p.box(white, 0.03, 0.0015, 0.05, -0.022, 0.0155, 0);
      // On the back: the camera, two eyes and a light.
      p.box(dark, 0.036, 0.005, 0.036, 0.052, -0.0015, -0.014, 0, 0.004);
      for (const z of [-0.022, -0.006])
        p.add(white, new THREE.TorusGeometry(0.0055, 0.0012, 5, 12), 0.056, -0.0042, z, Math.PI / 2, 0, 0);
      p.add(white, new THREE.CylinderGeometry(0.003, 0.003, 0.002, 8), 0.042, -0.0045, -0.014);
      break;
    }
    case 'knife': {
      const steel = t(0xc8ccd2, 0.3);
      const brass = t(0xc9a24a, 0.2);
      const wood = t(0x7a4a2a, 0.2);
      p.box(wood, 0.12, 0.026, 0.032, 0.06, 0.013, 0, 0, 0.007);
      p.box(brass, 0.014, 0.03, 0.036, 0.127, 0.014, 0, 0, 0.002);
      for (const x of [0.03, 0.09])
        p.add(brass, new THREE.CylinderGeometry(0.0055, 0.0055, 0.034, 6), x, 0.013, 0, Math.PI / 2, 0, 0);
      const blade = new THREE.Shape();
      blade.moveTo(0.134, 0.015);
      blade.lineTo(0.3, 0.015);
      blade.lineTo(0.335, -0.002);
      blade.lineTo(0.29, -0.015);
      blade.lineTo(0.134, -0.015);
      blade.closePath();
      const bg = new THREE.ExtrudeGeometry(blade, {
        depth: 0.005,
        bevelEnabled: true,
        bevelThickness: 0.0015,
        bevelSize: 0.0015,
        bevelSegments: 1,
      });
      bg.rotateX(-Math.PI / 2);
      p.add(steel, bg, 0, 0.011, 0);
      break;
    }
    case 'bottle': {
      const prof = [
        [0, 0],
        [0.031, 0],
        [0.034, 0.006],
        [0.034, 0.13],
        [0.028, 0.165],
        [0.015, 0.2],
        [0.0135, 0.248],
        [0.0165, 0.256],
        [0, 0.256],
      ].map(([r, y]) => new THREE.Vector2(r!, y!));
      p.add(t(0xb4620e, 0.3), new THREE.LatheGeometry(prof, 9));
      p.add(t(0xeadba0, 0.3), new THREE.CylinderGeometry(0.0345, 0.0345, 0.06, 9), 0, 0.075, 0);
      p.add(t(0xc9a24a, 0.3), new THREE.CylinderGeometry(0.0175, 0.0175, 0.012, 9), 0, 0.262, 0);
      break;
    }
    case 'can': {
      p.add(t(0xd8d8d0, 0.3), new THREE.CylinderGeometry(0.033, 0.033, 0.12, 9), 0, 0.06, 0);
      p.add(t(0xc83a2a, 0.3), new THREE.CylinderGeometry(0.0335, 0.0335, 0.07, 9), 0, 0.06, 0);
      p.add(t(0x9aa0a8, 0.3), new THREE.CylinderGeometry(0.028, 0.033, 0.008, 9), 0, 0.124, 0);
      break;
    }
    case 'wallet': {
      const leather = t(0x6a3a1e, 0.25);
      p.box(leather, 0.118, 0.022, 0.092, 0, 0.011, 0, 0, 0.008);
      const stitch = t(0xc8a070, 0.3);
      for (const z of [-0.04, 0.04]) p.box(stitch, 0.108, 0.0025, 0.003, 0, 0.0225, z, 0, 0.001);
      p.box(stitch, 0.003, 0.0025, 0.082, -0.054, 0.0225, 0, 0, 0.001);
      p.box(t(0xe8e4d8, 0.3), 0.06, 0.004, 0.032, 0.01, 0.024, -0.04, 0.1, 0.001); // a card poking out
      p.box(t(0x4a9a52, 0.3), 0.05, 0.005, 0.03, 0.025, 0.0235, 0.045, -0.12, 0.001); // a few bills
      p.add(t(0xc9a24a, 0.3), new THREE.CylinderGeometry(0.008, 0.008, 0.004, 8), 0.055, 0.024, 0);
      break;
    }
    case 'cuffs': {
      const steel = t(0xb8bcc8, 0.3);
      for (const s of [-1, 1]) {
        p.add(
          steel,
          new THREE.TorusGeometry(0.034, 0.0065, 5, 10, Math.PI * 1.75),
          s * 0.075,
          0.0065,
          0,
          Math.PI / 2,
          0,
          s * 0.3 + (s > 0 ? Math.PI : 0),
        );
        p.box(steel, 0.03, 0.016, 0.026, s * 0.036, 0.008, 0, 0, 0.003);
        p.box(t(0x2a2d38, 0.2), 0.004, 0.017, 0.012, s * 0.036, 0.009, 0.0, 0, 0.001);
      }
      for (let i = -1; i <= 1; i++)
        p.box(steel, 0.016, 0.007, 0.012, i * 0.0165, 0.0035, 0, i % 2 ? 0 : 0, 0.002);
      break;
    }
    case 'flashlight': {
      const black = t(0x23262e, 0.2);
      p.add(black, new THREE.CylinderGeometry(0.0185, 0.0185, 0.17, 8), -0.0, 0.0185, 0, 0, 0, Math.PI / 2);
      for (const x of [-0.05, -0.02, 0.01])
        p.add(
          t(0x4a4e5a, 0.2),
          new THREE.CylinderGeometry(0.0205, 0.0205, 0.008, 8),
          x,
          0.0185,
          0,
          0,
          0,
          Math.PI / 2,
        );
      p.add(
        t(0xe0b810, 0.35),
        new THREE.CylinderGeometry(0.031, 0.021, 0.05, 8),
        0.11,
        0.0185 + 0.0125 * 0.0,
        0,
        0,
        0,
        Math.PI / 2,
      );
      p.add(
        lit(0xfff2d0, 0xfff0c8, 1.6),
        new THREE.CylinderGeometry(0.026, 0.026, 0.004, 8),
        0.136,
        0.0185,
        0,
        0,
        0,
        Math.PI / 2,
      );
      p.box(t(0xd8d8d8, 0.3), 0.016, 0.008, 0.012, -0.03, 0.0385, 0, 0, 0.002);
      p.add(
        t(0xe0b810, 0.35),
        new THREE.CylinderGeometry(0.0195, 0.0195, 0.018, 8),
        -0.088,
        0.0185,
        0,
        0,
        0,
        Math.PI / 2,
      );
      break;
    }
    case 'licence': {
      p.box(t(0xefe8d0, 0.3), 0.088, 0.004, 0.056, 0, 0.002, 0, 0, 0.004);
      p.box(t(0x2a5ab0, 0.3), 0.088, 0.0045, 0.014, 0, 0.0022, -0.021, 0, 0.001);
      p.box(t(0x8a9ab0, 0.3), 0.022, 0.0048, 0.028, -0.026, 0.0024, 0.007, 0, 0.001);
      p.add(t(0xe0b080, 0.3), new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 6), -0.026, 0.0026, 0.002);
      for (let i = 0; i < 3; i++)
        p.box(
          t(0x2a2d38, 0.2),
          0.034 - i * 0.006,
          0.0048,
          0.0035,
          0.02 + (i ? -0.003 * i : 0),
          0.0024,
          -0.004 + i * 0.0085,
          0,
          0.0005,
        );
      break;
    }
    case 'baggie': {
      p.box(t(0xcfe8f0, 0.35), 0.078, 0.016, 0.1, 0, 0.008, 0, 0, 0.006);
      p.box(t(0xe84a4a, 0.3), 0.076, 0.0165, 0.006, 0, 0.0085, -0.04, 0, 0.001);
      p.add(t(0xf6f4ee, 0.4), new THREE.IcosahedronGeometry(0.024, 0).scale(1, 0.55, 1), 0, 0.016, 0.012);
      p.add(
        t(0x7ac060, 0.35),
        new THREE.CylinderGeometry(0.009, 0.009, 0.004, 6),
        -0.018,
        0.0175,
        0.034,
        0.2,
        0,
        0,
      );
      p.add(
        t(0xf0a030, 0.35),
        new THREE.CylinderGeometry(0.009, 0.009, 0.004, 6),
        0.02,
        0.0175,
        0.034,
        -0.2,
        0,
        0,
      );
      break;
    }
    case 'pistol': {
      // On its side: the slide and barrel run along x, the grip lies out toward +z.
      const slide = t(0x8a93a8, 0.25);
      const frame = t(0x3c404c, 0.25);
      p.box(slide, 0.19, 0.034, 0.036, 0, 0.017, -0.03, 0, 0.006);
      p.box(frame, 0.15, 0.03, 0.022, -0.02, 0.016, -0.004, 0, 0.004);
      p.box(frame, 0.05, 0.032, 0.125, -0.06, 0.016, 0.055, -0.0, 0.006);
      p.box(slide, 0.012, 0.034, 0.012, 0.093, 0.017, -0.035, 0, 0.002);
      p.add(
        frame,
        new THREE.TorusGeometry(0.02, 0.004, 4, 8, Math.PI).rotateX(Math.PI / 2),
        0.03,
        0.016,
        0.012,
      );
      p.add(lit(0x1c7a30, 0x2cff55, 1.6), new THREE.BoxGeometry(0.008, 0.01, 0.006), 0.09, 0.037, -0.035);
      break;
    }
  }
  return p;
}

/** The item's parts as (material, geometry) pairs, to drop into a batch. Geometry is fresh each call. */
export function itemParts(kind: ItemKind): Part[] {
  return make(kind).list;
}

/** A merged-per-material group for one item. */
export function buildItem(kind: ItemKind, shadows = true): THREE.Group {
  const group = new THREE.Group();
  group.name = `item:${kind}`;
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const { mat, geo } of itemParts(kind)) {
    const a = by.get(mat);
    if (a) a.push(geo);
    else by.set(mat, [geo]);
  }
  for (const [mat, geos] of by) {
    const g = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
    if (!g) continue;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = shadows;
    group.add(m);
  }
  return group;
}

/** Every item laid out in a row (tests and the evidence-table look), centred on x = 0. */
export function buildItemSet(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'itemSet';
  const gap = 0.26;
  ITEM_KINDS.forEach((k, i) => {
    const it = buildItem(k);
    const col = i % 5;
    const row = Math.floor(i / 5);
    it.position.set((col - 2) * gap, 0, row * 0.26);
    if (k === 'knife' || k === 'pistol' || k === 'flashlight') it.rotation.y = 0.5;
    g.add(it);
  });
  return g;
}
