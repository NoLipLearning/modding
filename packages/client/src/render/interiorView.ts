import * as THREE from 'three';
import { toon, toonUnique } from './style';
import { Batch, BUILT_UP, type Frame, TINY } from './batch';
import { elsewhere } from './elsewhere';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rb } from './weaponModels';
import { FURNITURE, levelGeometry, type Level, type Piece } from '@ci/shared';
import { clutter, type InteriorView } from './interiorClutter';
import { dressRooms } from './roomDress';
import { ceilingOver, dressOutside } from './buildingDress';
import { mesh, noiseTex, std } from './materials';
import { wallShapes } from './wallShape';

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

const cyl = (rt: number, rb2: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb2, h, seg);

/**
 * Each furniture kind is chunky shaped boxes inside its footprint (local space: X across, Z depth,
 * back at -Z), merged per material into the shared batch: cushions, drawers, handles, legs.
 */
function furniture(p: Piece, batch: Batch): void {
  const kind = p.furniture!;
  const spec = FURNITURE[kind];
  const f: Frame = {
    x: p.center.x,
    y: p.center.y - p.half.y,
    z: p.center.z,
    ry: (p.turns ?? 0) * (Math.PI / 2),
  };
  const col = typeof p.color === 'string' ? new THREE.Color(p.color).getHex() : (p.color ?? spec.color);
  const shade = (k: number) => new THREE.Color(col).multiplyScalar(k).getHex();
  const m = toon(col);
  const dark = toon(shade(0.62));
  const light = toon(new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.22).getHex());
  const wood = toon(0x4a3524);
  const steel = toon(0x9aa0aa);
  const black = toon(0x15171c);
  const { w, h, d } = spec;
  /** A chunky rounded box centred at (x, y, z). */
  const box = (
    mat: THREE.Material,
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
  ) =>
    // Boards, slats, drawer fronts and handles are too thin for a round edge to show: 12 triangles, not 108.
    Math.min(bw, bh, bd) <= 0.05
      ? batch.box(mat, bw, bh, bd, x, y, z, f, ry, Math.max(bw, bh, bd) < TINY)
      : batch.add(mat, rb(bw, bh, bd, Math.min(0.03, bw / 3, bh / 3, bd / 3)), x, y, z, { frame: f, ry });
  const legs = (mat: THREE.Material, lw: number, lh: number, inset: number) => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        batch.add(mat, cyl(lw, lw * 0.8, lh, 6), sx * (w / 2 - inset), lh / 2, sz * (d / 2 - inset), {
          frame: f,
          small: lh < TINY,
        });
  };
  switch (kind) {
    case 'sofa':
    case 'armchair': {
      const arm = kind === 'sofa' ? 0.2 : 0.16;
      legs(black, 0.035, 0.1, 0.08);
      box(dark, w, 0.2, d, 0, 0.2, 0);
      const seats = kind === 'sofa' ? 2 : 1;
      const sw = (w - arm * 2) / seats;
      for (let i = 0; i < seats; i++) {
        box(m, sw - 0.02, 0.17, d - 0.3, -(w - arm * 2) / 2 + sw * (i + 0.5), 0.38, 0.12);
        box(light, sw - 0.06, 0.4, 0.16, -(w - arm * 2) / 2 + sw * (i + 0.5), 0.6, -d / 2 + 0.3, 0);
      }
      box(dark, w, h - 0.12, 0.2, 0, 0.12 + (h - 0.12) / 2, -d / 2 + 0.1);
      for (const sx of [-1, 1]) box(m, arm, 0.52, d, sx * (w / 2 - arm / 2), 0.38, 0);
      break;
    }
    case 'coffeeTable':
    case 'table': {
      if (h < 0.6) {
        box(wood, w, 0.05, d, 0, h - 0.025, 0);
        box(dark, w - 0.1, 0.03, d - 0.1, 0, 0.16, 0);
        legs(dark, 0.035, h - 0.05, 0.06);
      } else {
        box(m, w, 0.06, d, 0, h - 0.03, 0);
        box(dark, w - 0.12, 0.08, d - 0.12, 0, h - 0.1, 0);
        legs(dark, 0.045, h - 0.06, 0.07);
      }
      break;
    }
    case 'dresser':
    case 'counter':
    case 'stove':
    case 'sink': {
      const top = kind === 'counter' ? toon(0x3b3a38) : kind === 'dresser' ? dark : toon(0xcfd0d4);
      box(dark, w - 0.04, 0.09, d - 0.06, 0, 0.045, 0);
      box(m, w, h - 0.14, d, 0, 0.09 + (h - 0.14) / 2, 0);
      box(top, w + 0.04, 0.05, d + 0.04, 0, h - 0.025, 0);
      if (kind === 'stove') {
        box(black, w - 0.12, 0.5, 0.03, 0, 0.45, d / 2 + 0.005);
        box(steel, w - 0.2, 0.025, 0.04, 0, 0.74, d / 2 + 0.04);
        for (const sx of [-1, -0.33, 0.33, 1])
          batch.add(black, cyl(0.022, 0.022, 0.03, 6), sx * (w / 2 - 0.12), h - 0.1, d / 2 + 0.02, {
            frame: f,
            rx: Math.PI / 2,
          });
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            batch.add(black, cyl(0.1, 0.1, 0.012, 10), sx * 0.18, h + 0.006, sz * 0.14, { frame: f });
      } else if (kind === 'sink') {
        box(black, w * 0.6, 0.04, d * 0.6, 0, h + 0.0, 0.02);
        batch.add(steel, cyl(0.015, 0.015, 0.2, 6), 0, h + 0.1, -d / 2 + 0.07, { frame: f });
        batch.add(steel, cyl(0.012, 0.012, 0.12, 6), 0, h + 0.2, -d / 2 + 0.12, {
          frame: f,
          rx: Math.PI / 2,
        });
        for (const sx of [-1, 1]) box(light, w / 2 - 0.06, h - 0.22, 0.03, sx * (w / 4), 0.45, d / 2 + 0.01);
      } else {
        const n = kind === 'dresser' ? 3 : Math.max(2, Math.round(w / 0.6));
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + (w * (i + 0.5)) / n;
          box(
            light,
            w / n - 0.05,
            kind === 'dresser' ? 0.22 : h - 0.28,
            0.03,
            x,
            kind === 'dresser' ? 0.18 + (i % 2) * 0.0 : 0.5,
            d / 2 + 0.01,
          );
          box(steel, 0.1, 0.02, 0.025, x, kind === 'dresser' ? 0.22 : 0.74, d / 2 + 0.035);
        }
        if (kind === 'dresser')
          for (let r = 0; r < 2; r++)
            for (let i = 0; i < 3; i++)
              box(
                light,
                w / 3 - 0.06,
                0.2,
                0.03,
                -w / 2 + (w * (i + 0.5)) / 3,
                0.2 + r * 0.26 + 0.1 * 0,
                d / 2 + 0.012,
              );
      }
      break;
    }
    case 'washers': {
      // One rounded cabinet with seams between the four; the small parts are plain, there are dozens of machines.
      const mw = w / 4;
      const part = (
        mat: THREE.Material,
        bw: number,
        bh: number,
        bd: number,
        x: number,
        y: number,
        z: number,
      ) => batch.box(mat, bw, bh, bd, x, y, z, f, 0, true);
      box(m, w - 0.02, h - 0.06, d, 0, 0.06 + (h - 0.06) / 2, 0);
      box(dark, w - 0.06, 0.06, d - 0.08, 0, 0.03, 0);
      // control strip across the top of the front
      batch.box(toon(0x2f6f9f), w - 0.06, 0.13, 0.02, 0, h - 0.12, d / 2 + 0.004, f);
      for (let i = 0; i < 4; i++) {
        const x = -w / 2 + mw * (i + 0.5);
        if (i) part(dark, 0.02, h - 0.08, d + 0.012, x - mw / 2, 0.06 + (h - 0.08) / 2, 0);
        // a dial and a coin slot
        part(steel, 0.07, 0.07, 0.03, x - 0.18, h - 0.12, d / 2 + 0.02);
        part(steel, 0.12, 0.08, 0.03, x + 0.16, h - 0.12, d / 2 + 0.015);
        // round door: steel ring, dark glass
        const disc = (mat: THREE.Material, r: number, z: number) =>
          batch.add(mat, new THREE.CircleGeometry(r, 16), x, 0.46, d / 2 + z, { frame: f });
        disc(steel, 0.23, 0.012);
        disc(toon(0x1b2a36), 0.17, 0.02);
        part(black, 0.035, 0.1, 0.03, x + 0.2, 0.46, d / 2 + 0.025);
      }
      break;
    }
    case 'chair': {
      legs(wood, 0.022, 0.45, 0.04);
      box(m, w, 0.05, d, 0, 0.47, 0);
      box(m, w - 0.04, 0.05, 0.04, 0, 0.88, -d / 2 + 0.03);
      for (const sx of [-1, 0, 1]) box(m, 0.04, 0.4, 0.03, sx * (w / 2 - 0.05), 0.67, -d / 2 + 0.03);
      break;
    }
    case 'bed': {
      box(wood, w + 0.04, 0.22, d + 0.04, 0, 0.19, 0);
      box(light, w - 0.06, 0.18, d - 0.12, 0, 0.4, 0.04);
      box(m, w - 0.02, 0.1, d * 0.62, 0, 0.5, d * 0.17);
      box(dark, w - 0.02, 0.05, 0.16, 0, 0.55, -d * 0.14);
      box(wood, w + 0.08, 0.95, 0.09, 0, 0.47, -d / 2 - 0.02);
      for (const sx of [-1, 1]) box(wood, 0.1, 0.98, 0.1, sx * (w / 2 + 0.04), 0.49, -d / 2 - 0.02);
      for (const sx of [-1, 1]) box(toon(0xe8e6e0), w * 0.38, 0.12, 0.4, sx * w * 0.22, 0.58, -d / 2 + 0.3);
      break;
    }
    case 'tv': {
      box(black, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0);
      box(black, 0.5, 0.03, d * 3, 0, 0.015, 0);
      box(black, 0.08, 0.1, d, 0, 0.07, 0);
      const screen = toonUnique({ color: 0x050608, emissive: 0x2a4a6a, emissiveIntensity: 0.6 });
      batch.add(screen, new THREE.PlaneGeometry(w - 0.08, h - 0.2), 0, 0.12 + (h - 0.12) / 2, d / 2 + 0.003, {
        frame: f,
      });
      break;
    }
    case 'shelf': {
      box(wood, 0.03, h, d, -w / 2 + 0.015, h / 2, 0);
      box(wood, 0.03, h, d, w / 2 - 0.015, h / 2, 0);
      box(dark, w, h, 0.03, 0, h / 2, -d / 2 + 0.015);
      for (let k = 0; k < 5; k++) box(m, w, 0.03, d, 0, 0.04 + (k * (h - 0.1)) / 4, 0);
      box(m, w + 0.04, 0.04, d + 0.04, 0, h - 0.02, 0);
      break;
    }
    case 'fridge': {
      box(m, w, h - 0.06, d, 0, 0.03 + (h - 0.06) / 2, 0);
      box(dark, w - 0.06, 0.03, 0.02, 0, h * 0.64, d / 2 + 0.005);
      for (const y of [h * 0.78, h * 0.5]) box(steel, 0.035, 0.28, 0.04, w / 2 - 0.1, y, d / 2 + 0.03);
      box(black, w - 0.08, 0.06, d - 0.1, 0, 0.03, 0);
      break;
    }
    case 'toilet': {
      box(light, w * 0.9, 0.26, 0.2, 0, 0.62, -d / 2 + 0.12);
      batch.add(light, cyl(0.17, 0.12, 0.4, 8).scale(1, 1, 1.35), 0, 0.2, 0.05, { frame: f });
      batch.add(m, cyl(0.19, 0.19, 0.05, 8).scale(1, 1, 1.3), 0, 0.42, 0.06, { frame: f });
      box(steel, 0.05, 0.03, 0.04, 0.12, 0.77, -d / 2 + 0.12);
      break;
    }
    case 'bathtub': {
      box(m, w, h, d, 0, h / 2, 0);
      box(toon(0x6a7a8a), w - 0.2, 0.06, d - 0.2, 0, h + 0.002, 0);
      box(light, w + 0.03, 0.05, d + 0.03, 0, h - 0.02, 0);
      batch.add(steel, cyl(0.018, 0.018, 0.14, 6), -w / 2 + 0.1, h + 0.08, 0, { frame: f });
      break;
    }
    default:
      box(m, w, h, d, 0, h / 2, 0);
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
  const plaster = toonUnique({ map: tex.plaster, color: 0xd9d2c4, roughness: 0.95 });
  const byColor = new Map<string, THREE.MeshToonMaterial>();
  const furnishings = new Batch();
  // Walls are merged by colour (a town of walk-in buildings is hundreds of wall blocks), with the
  // plaster texture laid in metres so it repeats the same on a short wall as on a long one.
  const wallBatch = new Batch();
  for (const p of geo.pieces)
    if (p.kind === 'furniture') furniture(p, elsewhere.piece?.(p, root) ?? furnishings);
  const blocks = geo.pieces.filter((p) => p.kind !== 'furniture');
  const shapes = wallShapes(blocks);
  for (const [i, p] of blocks.entries()) {
    let mat = plaster;
    if (p.color !== undefined) {
      const key = String(p.color);
      mat =
        byColor.get(key) ??
        toonUnique({
          map: tex.plaster,
          color: new THREE.Color(p.color),
          roughness: 0.95,
        });
      byColor.set(key, mat);
    }
    wallBatch.add(mat, shapes[i]!, 0, 0, 0);
  }
  const wallGroup = new THREE.Group();
  wallBatch.flush(wallGroup, true, BUILT_UP);
  root.add(wallGroup);
  // The sun's shadow gives 15 cm of slack and a wall is 12 cm thick, so daylight came through every wall in
  // stripes. For the shadow alone each wall is a hand thicker.
  const thicker = new THREE.MeshDepthMaterial();
  thicker.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n\ttransformed += normal * 0.08;',
    );
  };
  wallGroup.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.customDepthMaterial = thicker;
    // The side facing the sun draws the shadow, so the room's own side always lies behind it.
    o.onBeforeShadow = (_r, _s, _c, _sc, _g, depth) => void (depth.side = THREE.FrontSide);
  });
  const glass = toonUnique({
    color: 0x0b1420,
    raw: true,
    roughness: 0.05,
    metalness: 0.4,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const panes = geo.glass.map((g) =>
    new THREE.BoxGeometry(g.half.x * 2, g.half.y * 2, g.half.z * 2).translate(
      g.center.x,
      g.center.y,
      g.center.z,
    ),
  );
  if (panes.length) mesh(mergeGeometries(panes, false)!, glass, V(0, 0, 0), root, false);
  for (const g of panes) g.dispose();
  // Floors merged by kind and colour, textured in world metres; every ceiling is one mesh.
  const floorGeo = (
    a: { minX: number; maxX: number; minZ: number; maxZ: number },
    y: number,
    up: boolean,
    rep: number,
  ) => {
    const g = new THREE.PlaneGeometry(a.maxX - a.minX, a.maxZ - a.minZ);
    g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    g.translate((a.minX + a.maxX) / 2, y, (a.minZ + a.maxZ) / 2);
    const pos = g.attributes.position!;
    const uv = g.attributes.uv!;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / rep, -pos.getZ(i) / rep);
    return g;
  };
  const floorPiles = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const ceilings: THREE.BufferGeometry[] = [];
  const shades: THREE.BufferGeometry[] = [];
  for (const f of inside.floors) {
    const key = `${f.kind}:${f.color ?? ''}`;
    let pile = floorPiles.get(key);
    if (!pile) {
      pile = {
        mat: toonUnique({
          map: tex[f.kind],
          roughness: f.kind === 'tile' ? 0.35 : 0.85,
          ...(f.color !== undefined ? { color: new THREE.Color(f.color) } : {}),
        }),
        geos: [],
      };
      floorPiles.set(key, pile);
    }
    pile.geos.push(floorGeo(f.area, 0.004, true, repeat[f.kind]));
    if (!inside.ceiling) continue;
    const top = ceilingOver(inside, f.area);
    ceilings.push(floorGeo(f.area, top, false, 1));
    const { minX, maxX, minZ, maxZ } = f.area;
    const over = { minX: minX - 0.3, maxX: maxX + 0.3, minZ: minZ - 0.3, maxZ: maxZ + 0.3 };
    shades.push(floorGeo(over, top + 0.25, false, 1));
  }
  for (const { mat, geos } of floorPiles.values()) {
    const floor = mesh(mergeGeometries(geos, false)!, mat, V(0, 0, 0), root, false);
    floor.receiveShadow = true;
    for (const g of geos) g.dispose();
  }
  if (ceilings.length) {
    mesh(mergeGeometries(ceilings, false)!, std(0xe4e0d8, 0.95), V(0, 0, 0), root, false);
    // An unseen sheet over the ceiling and the wall tops keeps the sun out: without it daylight fell through
    // every roof, and (level with the ceiling) left a bright strip along the top of the walls.
    const unseen = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    mesh(mergeGeometries(shades, false)!, unseen, V(0, 0, 0), root, true).name = 'sun-shade';
    for (const g of [...ceilings, ...shades]) g.dispose();
  }
  furnishings.flush(root, true, BUILT_UP);
  dressOutside(inside, root);
  dressRooms(level, root);
  return clutter(level, geo.pieces, root);
}
