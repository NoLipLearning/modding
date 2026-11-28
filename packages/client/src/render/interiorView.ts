import * as THREE from 'three';
import { FURNITURE, levelGeometry, type Level, type Piece } from '@ci/shared';
import { clutter, type InteriorView } from './interiorClutter';
import { mesh, noiseTex, std } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A canvas texture drawn by `paint` on a size×size canvas, set to repeat. */
function canvasTex(size: number, maxAniso: number, paint: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

/** Floor boards: 8 planks across, staggered joints, grain noise. One tile covers 1.2 m. */
function planks(maxAniso: number) {
  return canvasTex(256, maxAniso, (x) => {
    for (let i = 0; i < 8; i++) {
      const l = 92 + Math.random() * 26;
      x.fillStyle = `rgb(${l},${l * 0.68},${l * 0.42})`;
      x.fillRect(0, i * 32, 256, 32);
      for (let g = 0; g < 40; g++) {
        x.fillStyle = `rgba(30,18,8,${Math.random() * 0.12})`;
        x.fillRect(Math.random() * 256, i * 32 + Math.random() * 32, 30 + Math.random() * 60, 1);
      }
      x.fillStyle = 'rgba(20,12,6,.7)';
      x.fillRect(0, i * 32, 256, 1.5);
      x.fillRect(((i * 97) % 200) + 20, i * 32, 1.5, 32);
    }
  });
}

/** Square tiles with grout. One tile covers 0.3 m. */
function tiles(maxAniso: number) {
  return canvasTex(128, maxAniso, (x) => {
    x.fillStyle = '#c9c6bf';
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 300; i++) {
      x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      x.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }
    x.fillStyle = '#7b776f';
    x.fillRect(0, 0, 128, 3);
    x.fillRect(0, 0, 3, 128);
  });
}

type Mats = Record<'wood' | 'carpet' | 'tile' | 'concrete', THREE.Texture> & { plaster: THREE.Texture };

/** Each furniture kind is a few boxes inside its footprint (local space: X across, Z depth, back at -Z). */
function furniture(p: Piece, parent: THREE.Object3D): void {
  const kind = p.furniture!;
  const spec = FURNITURE[kind];
  const g = new THREE.Group();
  g.position.set(p.center.x, p.center.y - p.half.y, p.center.z);
  g.rotation.y = (p.turns ?? 0) * (Math.PI / 2);
  parent.add(g);
  const col = typeof p.color === 'string' ? new THREE.Color(p.color).getHex() : (p.color ?? spec.color);
  const m = std(col, 0.85);
  const dark = std(new THREE.Color(col).multiplyScalar(0.6).getHex(), 0.85);
  const { w, h, d } = spec;
  const box = (bw: number, bh: number, bd: number, x: number, y: number, z: number, mat = m) =>
    mesh(new THREE.BoxGeometry(bw, bh, bd), mat, V(x, y, z), g);
  switch (kind) {
    case 'sofa':
    case 'armchair':
      box(w, 0.42, d, 0, 0.21, 0);
      box(w, h - 0.42, 0.22, 0, 0.42 + (h - 0.42) / 2, -d / 2 + 0.11, dark);
      for (const sx of [-1, 1]) box(0.2, 0.62, d, sx * (w / 2 - 0.1), 0.31, 0, dark);
      break;
    case 'table':
    case 'dresser':
    case 'counter':
    case 'stove':
    case 'sink':
      if (kind === 'table') {
        box(w, 0.05, d, 0, h - 0.025, 0);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            box(0.06, h - 0.05, 0.06, sx * (w / 2 - 0.06), (h - 0.05) / 2, sz * (d / 2 - 0.06));
      } else {
        box(w, h - 0.04, d, 0, (h - 0.04) / 2, 0);
        box(w + 0.02, 0.04, d + 0.02, 0, h - 0.02, 0, kind === 'counter' ? std(0x3b3a38, 0.4) : dark);
        if (kind === 'stove')
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              mesh(
                new THREE.CylinderGeometry(0.09, 0.09, 0.01, 16),
                std(0x111111, 0.5),
                V(sx * 0.18, h + 0.005, sz * 0.15),
                g,
              );
      }
      break;
    case 'chair':
      box(w, 0.05, d, 0, 0.45, 0);
      box(w, 0.45, 0.05, 0, 0.7, -d / 2 + 0.025);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) box(0.04, 0.45, 0.04, sx * (w / 2 - 0.03), 0.22, sz * (d / 2 - 0.03));
      break;
    case 'bed':
      box(w, 0.3, d, 0, 0.15, 0, dark);
      box(w - 0.05, 0.22, d - 0.1, 0, 0.41, 0.03);
      box(w, 0.9, 0.08, 0, 0.45, -d / 2 + 0.04, std(0x4a3524, 0.8));
      box(w * 0.35, 0.1, 0.4, -w * 0.22, 0.57, -d / 2 + 0.35, std(0xe2e0da, 0.9));
      box(w * 0.35, 0.1, 0.4, w * 0.22, 0.57, -d / 2 + 0.35, std(0xe2e0da, 0.9));
      break;
    case 'tv': {
      box(w, h, d, 0, h / 2, 0);
      const screen = new THREE.MeshStandardMaterial({
        color: 0x050608,
        emissive: 0x2a4a6a,
        emissiveIntensity: 0.6,
      });
      mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), screen, V(0, h / 2, d / 2 + 0.002), g, false);
      break;
    }
    case 'shelf':
      box(w, h, 0.03, 0, h / 2, -d / 2 + 0.015);
      for (const sx of [-1, 1]) box(0.03, h, d, sx * (w / 2 - 0.015), h / 2, 0);
      for (let k = 0; k < 5; k++) box(w, 0.025, d, 0, 0.05 + (k * (h - 0.1)) / 4, 0);
      break;
    default:
      // fridge, toilet, bathtub: one block, close enough for a greybox.
      box(w, h, d, 0, h / 2, 0);
  }
}

/**
 * Builds the interior kit (walls, floors, ceilings, glass, furniture) under `root`.
 * Wall blocks are the same boxes the sim collides with and shoots against.
 */
export function buildInterior(level: Level, root: THREE.Object3D, maxAniso: number): InteriorView {
  const inside = level.interior;
  if (!inside) return { update() {} };
  const tex: Mats = {
    wood: planks(maxAniso),
    tile: tiles(maxAniso),
    carpet: noiseTex(92, 84, 76, 26, 128, 0, maxAniso),
    concrete: noiseTex(120, 120, 116, 22, 256, 6, maxAniso),
    plaster: noiseTex(214, 208, 196, 10, 128, 0, maxAniso),
  };
  const repeat = { wood: 1.2, tile: 0.3, carpet: 1, concrete: 3 };
  const geo = levelGeometry(level);
  const plaster = new THREE.MeshStandardMaterial({ map: tex.plaster, color: 0xd9d2c4, roughness: 0.95 });
  const byColor = new Map<string, THREE.MeshStandardMaterial>();
  for (const p of geo.pieces) {
    if (p.kind === 'furniture') {
      furniture(p, root);
      continue;
    }
    let mat = plaster;
    if (p.color !== undefined) {
      const key = String(p.color);
      mat =
        byColor.get(key) ??
        new THREE.MeshStandardMaterial({
          map: tex.plaster,
          color: new THREE.Color(p.color),
          roughness: 0.95,
        });
      byColor.set(key, mat);
    }
    mesh(
      new THREE.BoxGeometry(p.half.x * 2, p.half.y * 2, p.half.z * 2),
      mat,
      V(p.center.x, p.center.y, p.center.z),
      root,
    );
  }
  const glass = new THREE.MeshStandardMaterial({
    color: 0x0b1420,
    roughness: 0.05,
    metalness: 0.4,
    transparent: true,
    opacity: 0.35,
  });
  for (const g of geo.glass)
    mesh(
      new THREE.BoxGeometry(g.half.x * 2, g.half.y * 2, g.half.z * 2),
      glass,
      V(g.center.x, g.center.y, g.center.z),
      root,
      false,
    );
  for (const f of inside.floors) {
    const a = f.area;
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const t = tex[f.kind].clone();
    t.needsUpdate = true;
    t.repeat.set(w / repeat[f.kind], d / repeat[f.kind]);
    const mat = new THREE.MeshStandardMaterial({
      map: t,
      roughness: f.kind === 'tile' ? 0.35 : 0.85,
      ...(f.color !== undefined ? { color: new THREE.Color(f.color) } : {}),
    });
    const floor = mesh(
      new THREE.PlaneGeometry(w, d),
      mat,
      V((a.minX + a.maxX) / 2, 0.004, (a.minZ + a.maxZ) / 2),
      root,
      false,
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    if (inside.ceiling) {
      const ceil = mesh(
        new THREE.PlaneGeometry(w, d),
        std(0xe4e0d8, 0.95),
        V((a.minX + a.maxX) / 2, inside.height, (a.minZ + a.maxZ) / 2),
        root,
        false,
      );
      ceil.rotation.x = Math.PI / 2;
    }
  }
  return clutter(level, geo.pieces, root);
}
