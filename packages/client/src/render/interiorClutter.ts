import * as THREE from 'three';
import { everyRoom, FURNITURE, type Level, type Piece } from '@ci/shared';
import { Batch, BUILT_UP, tiny } from './batch';
import { elsewhere } from './elsewhere';
import { std } from './materials';

/** A can or a mug, without the bottom it stands on: there are some 1,500 in town. */
function can(r: number, h: number): THREE.CylinderGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, 8);
  g.setIndex([...g.index!.array].slice(0, -8 * 3));
  return g;
}

export type InteriorView = { update(t: number): void };

/**
 * Small lived-in clutter on and around the furniture (cushions, mugs, books, frames, shoes, a TV
 * glow). Purely visual and merged by map tile (`Batch`), so it adds a handful of draw calls.
 */
export function clutter(level: Level, pieces: Piece[], root: THREE.Object3D): InteriorView {
  const batch = new Batch();
  let into: Batch = batch;
  const cache = new Map<string, THREE.MeshToonMaterial>();
  const M = (c: number, r = 0.8) => {
    const k = `${c}:${r}`;
    let v = cache.get(k);
    if (!v) cache.set(k, (v = std(c, r)));
    return v;
  };
  type F = { x: number; y: number; z: number; ry: number };
  const put = (
    mat: THREE.Material,
    geo: THREE.BufferGeometry,
    f: F,
    x: number,
    y: number,
    z: number,
    ry = 0,
    rz = 0,
  ) => into.add(mat, geo, x, y, z, { ry, rz, frame: f, small: tiny(geo) });
  const box = (
    m: THREE.Material,
    f: F,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    ry = 0,
    rz = 0,
  ) => put(m, new THREE.BoxGeometry(w, h, d), f, x, y, z, ry, rz);
  const cyl = (m: THREE.Material, f: F, r: number, h: number, x: number, y: number, z: number) =>
    put(m, can(r, h), f, x, y, z);
  const pick = <T>(a: readonly T[], n: number) => a[Math.floor(n * a.length) % a.length]!;
  const hs = (x: number, z: number, k = 0) => {
    const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const tvGlow = new THREE.MeshBasicMaterial({
    map: (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
      g.addColorStop(0, 'rgba(120,170,255,1)');
      g.addColorStop(1, 'rgba(120,170,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })(),
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cushions = [0x8a3a30, 0x2f4f6a, 0xb08a3a, 0x4a6a4a];
  const mugs = [0xd8d2c4, 0x2f5f8a, 0xa8382a];
  const bookCols = [0x7a2a2a, 0x2a4a6a, 0x3a5a3a, 0xb0a070, 0x4a3a5a, 0x222222];
  const paper = M(0xd9d4c4, 0.9);
  const steel = M(0x8a8f96, 0.35);
  const dark = M(0x141416, 0.6);

  // Which kind of place a piece stands in. The sim's level keeps only the rooms of the current site,
  // so read it off the call sites instead: scene points of a bar or store site mark its floor.
  const near = (kind: string, x: number, z: number) =>
    (level.sites ?? []).some(
      (st) =>
        st.kinds.includes(kind) &&
        Object.entries(st.points ?? {}).some(
          ([name, q]) =>
            !/^(playerStart|storeExit|backYard|patrolCar|callerExit|parkExit)$/.test(name) &&
            Math.hypot(q.x - x, q.z - z) < 5.5,
        ),
    );
  const bottleCols = [0xb4620e, 0x2f7a3a, 0xcfe0e0, 0x7a2a1a, 0x2a5a8a];
  const goodsCols = [0xd23a2a, 0xe8b020, 0x2a7ac8, 0x3a9a4a, 0xe86a20, 0xd8d4c4, 0x8a3a9a];
  /** A bottle standing at (x, y, z): body, shoulder, neck and cap, every one a chunky 8-sided piece. */
  const bottle = (f: F, x: number, y: number, z: number, hex: number, big = 1) => {
    put(
      M(hex, 0.3),
      new THREE.CylinderGeometry(0.032 * big, 0.034 * big, 0.15 * big, 8),
      f,
      x,
      y + 0.075 * big,
      z,
    );
    put(
      M(hex, 0.3),
      new THREE.CylinderGeometry(0.014 * big, 0.032 * big, 0.05 * big, 8),
      f,
      x,
      y + 0.175 * big,
      z,
    );
    put(
      M(hex, 0.3),
      new THREE.CylinderGeometry(0.014 * big, 0.014 * big, 0.07 * big, 8),
      f,
      x,
      y + 0.235 * big,
      z,
    );
    put(
      M(0xc9a24a, 0.4),
      new THREE.CylinderGeometry(0.016 * big, 0.016 * big, 0.012, 8),
      f,
      x,
      y + 0.275 * big,
      z,
    );
  };
  const trades = everyRoom(level).filter((r) => / shop$/i.test(r.name) && !/library/i.test(r.name));
  const shopAt = (x: number, z: number) =>
    trades.some((r) => r.areas.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));
  for (const p of pieces) {
    if (p.kind !== 'furniture') continue;
    const kind = p.furniture!;
    into = elsewhere.onTop?.(p, root) ?? batch;
    const isBar = near('bar', p.center.x, p.center.z);
    const isShop = !isBar && near('store', p.center.x, p.center.z);
    // A shop on Main Street that nobody calls from has its goods out too; only the library keeps books.
    const trade = shopAt(p.center.x, p.center.z);
    const { w, h, d } = FURNITURE[kind];
    const f: F = {
      x: p.center.x,
      y: p.center.y - p.half.y,
      z: p.center.z,
      ry: (p.turns ?? 0) * (Math.PI / 2),
    };
    const k = hs(p.center.x, p.center.z);
    switch (kind) {
      case 'sofa':
        for (const sx of [-1, 1])
          box(
            M(pick(cushions, hs(sx, p.center.x))),
            f,
            0.38,
            0.34,
            0.12,
            sx * (w / 2 - 0.5),
            0.6,
            -d / 2 + 0.3,
            sx * 0.2,
            sx * 0.12,
          );
        box(M(0x59606a, 0.95), f, 0.6, 0.06, 0.4, 0.2, 0.45, 0.05, 0.3);
        break;
      case 'armchair':
        box(M(pick(cushions, k)), f, 0.34, 0.3, 0.12, 0.1, 0.58, -d / 2 + 0.3, 0.2, 0.1);
        break;
      case 'washers': {
        // Detergent somebody left, and a folded pile somebody else is coming back for.
        const side = hs(p.center.x, p.center.z) > 0.5 ? 1 : -1;
        box(M(pick(goodsCols, k), 0.5), f, 0.13, 0.22, 0.09, side * 0.9, h + 0.11, -0.1, 0.2);
        cyl(M(0xf0ece2, 0.5), f, 0.03, 0.04, side * 0.9, h + 0.24, -0.1);
        for (let i = 0; i < 4; i++)
          box(
            M(goodsCols[(i * 2 + (side > 0 ? 1 : 0)) % goodsCols.length]!, 1),
            f,
            0.34 - i * 0.015,
            0.045,
            0.26,
            -side * 0.5,
            h + 0.025 + i * 0.045,
            0,
            i * 0.06,
          );
        break;
      }
      case 'coffeeTable':
      case 'table':
        if (h < 0.6) {
          // Coffee table: mug, remote, a magazine.
          cyl(M(pick(mugs, k)), f, 0.04, 0.09, 0.15, h + 0.045, 0.05);
          box(paper, f, 0.28, 0.012, 0.2, -0.2, h + 0.006, -0.05, 0.4);
          box(dark, f, 0.05, 0.015, 0.16, 0.0, h + 0.008, 0.12, 0.2);
        } else {
          cyl(M(0xdedad0, 0.4), f, 0.11, 0.015, -0.1, h + 0.008, 0.0);
          cyl(M(pick(mugs, k)), f, 0.04, 0.09, 0.2, h + 0.045, -0.1);
          box(dark, f, 0.3, 0.02, 0.22, -0.3, h + 0.01, 0.2, 0.2); // laptop shut
        }
        break;
      case 'counter':
        if (isBar) {
          // Behind the bar: a row of bottles, a beer tap with its handles, glasses, a till.
          for (let i = 0; i < 6; i++)
            bottle(
              f,
              -w * 0.42 + i * 0.17,
              h,
              -d * 0.28,
              bottleCols[Math.floor(hs(i, k) * bottleCols.length)]!,
            );
          box(steel, f, 0.05, 0.28, 0.05, w * 0.1, h + 0.14, 0.05);
          box(steel, f, 0.2, 0.04, 0.05, w * 0.1, h + 0.28, 0.05);
          for (const sx of [-1, 0, 1])
            box(M(0x2a2a2e, 0.5), f, 0.04, 0.12, 0.04, w * 0.1 + sx * 0.07, h + 0.34, 0.05);
          for (const sx of [0.3, 0.42]) cyl(M(0xd8e4e8, 0.2), f, 0.032, 0.11, w * 0.1 + sx, h + 0.055, 0.1);
          box(M(0x2a2a2e, 0.5), f, 0.3, 0.2, 0.26, w * 0.38, h + 0.1, -0.05);
          box(M(0xa83020, 0.5), f, 0.34, 0.02, 0.3, w * 0.38, h + 0.21, -0.05);
          break;
        }
        if (trade) {
          // A till with its screen up, a card reader and a tray of small things by it.
          box(dark, f, 0.38, 0.1, 0.36, w * 0.22, h + 0.05, -0.04);
          box(steel, f, 0.34, 0.24, 0.05, w * 0.22, h + 0.24, -0.1);
          box(M(0x5ec8d8, 0.4), f, 0.28, 0.17, 0.012, w * 0.22, h + 0.25, -0.13);
          box(M(0x2a2a2e, 0.5), f, 0.09, 0.05, 0.15, w * 0.02, h + 0.025, 0.1, 0.3);
          box(M(0x6a4a2a), f, 0.44, 0.07, 0.28, -w * 0.28, h + 0.035, 0);
          for (let i = 0; i < 4; i++)
            box(M(goodsCols[i]!, 0.7), f, 0.08, 0.1, 0.2, -w * 0.28 - 0.15 + i * 0.1, h + 0.09, 0);
          break;
        }
        box(M(0x6a4a2a), f, 0.35, 0.025, 0.25, -w * 0.25, h + 0.012, 0, 0.1);
        box(steel, f, 0.28, 0.2, 0.18, w * 0.2, h + 0.1, -0.05); // toaster
        cyl(M(pick(mugs, k)), f, 0.04, 0.09, 0, h + 0.045, 0.15);
        cyl(M(0x2a2a2e, 0.4), f, 0.09, 0.16, -w * 0.38, h + 0.08, -0.15);
        box(M(0xd0cfc8), f, 0.3, 0.012, 0.22, w * 0.05, h + 0.006, 0.12, 0.3);
        break;
      case 'stove':
        cyl(M(0x2a2a2e, 0.4), f, 0.11, 0.1, -0.18, h + 0.05, 0.15);
        break;
      case 'dresser':
        for (let i = 0; i < 3; i++) {
          const fx = -w * 0.3 + i * 0.28;
          box(M(0x3a2a1c), f, 0.2, 0.26, 0.025, fx, h + 0.14, -d / 2 + 0.06, 0, 0.0);
          box(
            M(pick([0x8a9aa8, 0xb8a888, 0x6a8a6a], hs(i, k))),
            f,
            0.15,
            0.2,
            0.01,
            fx,
            h + 0.14,
            -d / 2 + 0.075,
          );
        }
        break;
      case 'shelf':
        if (isBar || isShop || trade) {
          // Bottles behind the bar, boxes and cans of stock in the shop.
          for (let r = 0; r < 4; r++)
            for (let b = 0; b < 6; b++) {
              const x = -w / 2 + 0.1 + b * ((w - 0.2) / 5);
              const y = 0.065 + (r * (h - 0.1)) / 4;
              const c = (isBar ? bottleCols : goodsCols)[
                Math.floor(hs(r, b, k) * (isBar ? bottleCols : goodsCols).length)
              ]!;
              if (isBar) bottle(f, x, y, 0, c);
              else if (hs(b, r, 5) < 0.5) cyl(M(c, 0.4), f, 0.04, 0.14, x, y + 0.07, 0);
              else box(M(c, 0.7), f, 0.12, 0.17, d * 0.6, x, y + 0.085, 0);
            }
          break;
        }
        for (let r = 0; r < 4; r++) {
          let x = -w / 2 + 0.06;
          for (let b = 0; b < 9 && x < w / 2 - 0.1; b++) {
            const bw = 0.025 + hs(r, b, k) * 0.03;
            const bh = 0.16 + hs(b, r, k) * 0.1;
            box(
              M(pick(bookCols, hs(b, r))),
              f,
              bw,
              bh,
              d * 0.7,
              x + bw / 2,
              0.05 + (r * (h - 0.1)) / 4 + 0.0125 + bh / 2,
              0,
            );
            x += bw + 0.005;
            if (hs(r, b, 3) < 0.12) x += 0.12;
          }
        }
        break;
      case 'fridge':
        for (let i = 0; i < 4; i++)
          box(
            M(pick(cushions, hs(i, k))),
            f,
            0.06,
            0.06,
            0.006,
            -0.18 + i * 0.1,
            1.3 + hs(i, 4) * 0.2,
            d / 2 + 0.004,
          );
        break;
      case 'sink':
        cyl(M(0xd8d8d4, 0.4), f, 0.035, 0.1, w * 0.25, h + 0.05, -0.1);
        break;
      case 'chair':
        if (k < 0.6) box(M(0x3a4a3a, 0.95), f, 0.4, 0.08, 0.1, 0, 0.62, -d / 2 + 0.1);
        break;
      case 'tv': {
        // Light spilling from the screen onto the floor in front.
        put(tvGlow, new THREE.PlaneGeometry(2.4, 1.8).rotateX(-Math.PI / 2), f, 0, 0.02 - f.y, d / 2 + 0.9);
        break;
      }
    }
  }
  into = batch;
  // Entry: shoes and a mat in the hall, picture frames on bare walls.
  // Every room, so the pictures on a shop's walls are there on patrol as on a call in it (and the
  // town need not be built again for the call).
  const rooms = everyRoom(level).filter((r) => !r.own);
  const inRoom = (x: number, z: number) =>
    rooms.some((r) => r.areas.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));
  const world: F = { x: 0, y: 0, z: 0, ry: 0 };
  for (const r of rooms) {
    if (!/hall/i.test(r.id)) continue;
    for (const a of r.areas) {
      if (a.maxX - a.minX < 3) continue;
      const cx = a.minX + 0.9;
      const cz = a.maxZ - 0.25;
      box(M(0x4a3a2a, 1), world, 0.9, 0.015, 0.55, cx, 0.012, cz - 0.1);
      for (const [i, dx] of [-0.15, 0.1].entries()) {
        box(
          M(i ? 0x1a1a1c : 0x5a4030, 0.7),
          world,
          0.1,
          0.07,
          0.26,
          cx + dx,
          0.05,
          cz - 0.1,
          0.2 * (i ? -1 : 1),
        );
        box(M(0x1a1a1c, 0.7), world, 0.1, 0.07, 0.26, cx + dx + 0.14, 0.05, cz - 0.1, 0.1);
      }
    }
  }
  const frameMat = M(0x2a1f16, 0.7);
  const arts = [0x4a6a8a, 0x8a6a4a, 0x6a8a6a, 0x9a8a5a];
  let n = 0;
  for (const w of level.interior?.walls ?? []) {
    if (w.openings?.length) continue;
    const dx = w.to.x - w.from.x;
    const dz = w.to.z - w.from.z;
    const len = Math.hypot(dx, dz);
    if (len < 2.4) continue;
    const mx = (w.from.x + w.to.x) / 2;
    const mz = (w.from.z + w.to.z) / 2;
    // Hang on the side that faces a room.
    const nx = -dz / len;
    const nz = dx / len;
    const side = inRoom(mx + nx * 0.4, mz + nz * 0.4) ? 1 : inRoom(mx - nx * 0.4, mz - nz * 0.4) ? -1 : 0;
    if (!side) continue;
    const f: F = {
      x: mx + nx * side * 0.1,
      y: 0,
      z: mz + nz * side * 0.1,
      ry: Math.atan2(nx * side, nz * side),
    };
    box(frameMat, f, 0.6, 0.45, 0.03, 0, 1.55, 0);
    box(M(pick(arts, hs(mx, mz)), 0.9), f, 0.5, 0.35, 0.012, 0, 1.55, 0.012);
    if (len > 4) {
      box(frameMat, f, 0.3, 0.4, 0.03, 0.9, 1.5, 0);
      box(paper, f, 0.22, 0.32, 0.012, 0.9, 1.5, 0.012);
    }
    n++;
  }
  void n;
  // By map tile, or a book in every house in town is drawn whichever way you look.
  batch.flush(root, true, BUILT_UP);
  return {
    update(t) {
      tvGlow.opacity = 0.3 + Math.sin(t * 6) * 0.06 + Math.sin(t * 17.3) * 0.05;
    },
  };
}
