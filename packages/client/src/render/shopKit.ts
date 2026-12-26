import { civicFront } from './civicKit';
import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { seededRng, solidParts } from '@ci/shared';
import { Batch, quadGeo, type Frame } from './batch';
import { fuelPump } from './pumpKit';
import { dressShop, windowFrame, type Busy } from './shopDress';
import { paintTexture, signTexture, stripeTexture } from './signKit';
import { toon, toonUnique } from './style';
import { litLevel } from './timeOfDay';
import {
  cooler,
  lawnChair,
  noticeBoard,
  smoker,
  trailerBody,
  trailerEnd,
  yardLine,
  type Extras,
} from './trailerKit';
import { chainTex } from './worldTex';

type Building = NonNullable<Level['buildings']>[number];
type Landmark = NonNullable<Level['landmarks']>[number];

export type ShopView = {
  /** Blinks the mast light and flickers neon that is meant to flicker. `t` is seconds. */
  update(t: number): void;
};

/** Turn for a frame whose local +x points out of the `facing` side. */
const OUT: Record<'n' | 's' | 'e' | 'w', number> = { e: 0, n: -Math.PI / 2, w: Math.PI, s: Math.PI / 2 };

/**
 * Shopfront buildings (the `buildings` list: a dressed box with a lit sign) and one-off set pieces
 * (`landmarks`). Drawn only; a building's collision comes from the level when it is decorated.
 */
export function buildShops(level: Level, root: THREE.Object3D, into?: Batch): ShopView {
  // Drawn into the caller's batch when given (it flushes), else into our own.
  const b = into ?? new Batch();
  const rand = seededRng(`${level.id}:shops`);
  const extra: THREE.Object3D[] = [];
  const flickers: THREE.MeshBasicMaterial[] = [];
  const blinks: THREE.MeshToonMaterial[] = [];
  const ticks: ((t: number, lit: number) => void)[] = [];
  const extras: Extras = { add: (o) => void extra.push(o), tick: (fn) => void ticks.push(fn) };
  const dark = toon(0x1a1b22);
  const footing = toon(0x3a3634);
  const roofTop = toon(0x4a4846);
  const steel = toon(0x8f949c);
  const glassDark = toonUnique({ color: 0x1c2630, raw: true });
  const glassLit = toonUnique({ color: 0x2a2418, emissive: 0xffd49a, emissiveIntensity: 1.3, raw: true });
  const blinds = toonUnique({
    map: stripeTexture(0xd8d4c8, 0xb8b4a8, 16),
    color: 0xffffff,
    emissive: 0xffe2b0,
    emissiveIntensity: 0.35,
  });
  const boards = toon(0x8a6c4a);
  const headOn = toonUnique({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 2, raw: true });
  const bulb = toonUnique({ color: 0xffe0a0, emissive: 0xffc870, emissiveIntensity: 2.4, raw: true });
  const flagGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.18, -0.2),
    new THREE.Vector3(0, 0.18, 0.2),
    new THREE.Vector3(0, -0.22, 0),
  ]);
  flagGeo.computeVertexNormals();
  const tyreGeo = new THREE.TorusGeometry(0.34, 0.13, 6, 14);
  const wavers: THREE.Object3D[] = [];
  const rollup = toonUnique({ map: stripeTexture(0xd8742a, 0xb85a1e, 10), color: 0xffffff, raw: true });
  const tvGlass = toonUnique({ color: 0x101a30, emissive: 0x6a9aff, emissiveIntensity: 1.4, raw: true });
  const tape = toon(0xf2d020);

  /** A lit board (letters on dark), thin along local x, facing out of the frame. */
  const board = (
    text: string,
    glow: number,
    w: number,
    h: number,
    f: Frame,
    x: number,
    y: number,
    z: number,
    flicker = false,
  ) => {
    // The board itself merges with everything else; only the lettered face is its own mesh.
    b.box(dark, 0.14, h, w, x, y, z, f);
    const face = new THREE.MeshBasicMaterial({ map: signTexture(text, glow, w / h), fog: true });
    if (flicker) flickers.push(face);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
    const c = Math.cos(f.ry);
    const s = Math.sin(f.ry);
    const fx = x + 0.075;
    m.position.set(f.x + fx * c + z * s, f.y + y, f.z - fx * s + z * c);
    m.rotation.y = f.ry + Math.PI / 2;
    extra.push(m);
  };

  /** Letters painted on a wall or a window: a see-through plane just off the wall, lit like paint. */
  const paint = (text: string, color: number, w: number, h: number, f: Frame, y: number, z: number) => {
    const mat = new THREE.MeshLambertMaterial({
      map: paintTexture(text, color, w / h),
      transparent: true,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const c = Math.cos(f.ry);
    const s = Math.sin(f.ry);
    const x = 0.11;
    m.position.set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
    m.rotation.y = f.ry + Math.PI / 2;
    extra.push(m);
  };

  /** Local z on a wall's frame for a world position `p` along that wall (x for n/s walls, z for e/w). */
  const along = (f: Frame, p: number, onX: boolean) =>
    onX ? Math.sin(f.ry) * (p - f.x) : Math.cos(f.ry) * (p - f.z);

  for (const bd of level.buildings ?? []) building(bd);
  for (const lm of level.landmarks ?? []) landmark(lm);

  function building(bd: Building) {
    const a = bd.area;
    const f0 = bd.facing;
    const alongX = f0 === 'n' || f0 === 's';
    const W = alongX ? a.maxX - a.minX : a.maxZ - a.minZ;
    const D = alongX ? a.maxZ - a.minZ : a.maxX - a.minX;
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    const front = {
      n: { x: cx, z: a.maxZ },
      s: { x: cx, z: a.minZ },
      e: { x: a.maxX, z: cz },
      w: { x: a.minX, z: cz },
    }[f0];
    const f: Frame = { x: front.x, y: 0, z: front.z, ry: OUT[f0] };
    const h = bd.h;
    const wall = toon(bd.wall);
    const trim = toon(bd.trim ?? 0x3a2e2a);
    // Body, footing, a band under the roofline, and the parapet. A hollow shop's body is its
    // interior's walls (painted the same colour), so it has no solid block and no painted door.
    // A motel row with open rooms is built in runs of closed rooms, so the open ones are empty.
    if (!bd.hollow)
      for (const part of solidParts(bd)) {
        const lo = along(f, alongX ? part.minX : part.minZ, alongX);
        const hi = along(f, alongX ? part.maxX : part.maxZ, alongX);
        const pw = Math.abs(hi - lo);
        const pz = (lo + hi) / 2;
        b.mbox(wall, D, h, pw, -D / 2, h / 2, pz, f);
        b.box(footing, D + 0.08, 0.45, pw + 0.08, -D / 2, 0.22, pz, f);
      }
    b.box(trim, D + 0.16, 0.3, W + 0.16, -D / 2, h - 0.15, 0, f);
    const par = bd.parapet ?? 'flat';
    const ph = 0.8;
    b.box(trim, 0.22, ph, W + 0.16, 0.0, h + ph / 2, 0, f);
    b.box(trim, 0.22, ph, W + 0.16, -D, h + ph / 2, 0, f);
    for (const z of [-W / 2, W / 2]) b.box(trim, D, ph, 0.22, -D / 2, h + ph / 2, z, f);
    if (par === 'stepped') b.box(trim, 0.24, 1.2, W * 0.4, 0.0, h + ph + 0.6, 0, f);
    if (par === 'false') b.box(wall, 0.3, 1.8, W + 0.16, 0.05, h + ph + 0.9, 0, f);
    b.box(roofTop, D - 0.3, 0.06, W - 0.3, -D / 2, h + 0.03, 0, f);
    // Rooftop units.
    for (let i = 0; i < Math.max(1, Math.floor(W / 10)); i++)
      b.box(toon(0x9a9a96), 1.4, 0.9, 1.8, -D * (0.35 + rand() * 0.3), h + 0.45, (rand() - 0.5) * (W - 3), f);
    const door = bd.door === undefined ? 0 : along(f, bd.door, alongX);
    // A placed building (the station, the donut shop) is dressed by `dressOutside`, from its rooms.
    const placed = !!bd.hollow && !bd.shell;
    if (civicFront(b, f, W, h, bd.sign, bd.sub, trim, bd.signGlow ?? 0xffd060, glassLit, board, door)) {
      if (!placed) dressShop(b, level, bd, null);
      return;
    }
    const busy: Busy[] = [];
    const cream = toon(0xf2efe6);
    // Windows: big shop windows on the ground floor, smaller ones above.
    const floors = bd.floors ?? 1;
    const fh = h / floors;
    const winMat =
      bd.windows === 'dark'
        ? glassDark
        : bd.windows === 'blinds'
          ? blinds
          : bd.windows === 'boarded'
            ? boards
            : glassLit;
    // A walk-in slice (`cut`) has its interior's own door and windows, so none are painted there.
    const cutL = bd.cut ? bd.cut.map((c) => along(f, c, alongX)) : null;
    const inCut = (z: number) =>
      !!cutL && z > Math.min(cutL[0]!, cutL[1]!) - 0.2 && z < Math.max(cutL[0]!, cutL[1]!) + 0.2;
    if (bd.rooms) rooms(bd, f, W, h, trim);
    for (let fl = bd.rooms ? 1 : 0; fl < floors; fl++) {
      const ground = fl === 0;
      const ww = ground ? 2.6 : 1.3;
      const wh = ground ? 1.9 : 1.2;
      // Upstairs windows sit clear of the sign below them and the roof band above.
      const wy = fl * fh + (ground ? 0.7 + wh / 2 : Math.max(fh * 0.55, Math.min(2.1, fh - 1.1)));
      const step = ground ? 3.2 : 2.2;
      const n = Math.max(1, Math.floor((W - 1.2) / step));
      for (let i = 0; i < n; i++) {
        let z = -((n - 1) * step) / 2 + i * step;
        // A narrow shop with one window: put it beside the door rather than losing it.
        if (ground && n === 1 && door !== 0) z = door > 0 ? door - 2.0 : door + 2.0;
        if (ground && Math.abs(z - door) < (n === 1 ? 1.9 : 2.6)) continue;
        if (ground && (inCut(z) || bd.windows === 'own')) continue;
        // A lit board hung upstairs (IN / OUT) takes the place of the window behind it.
        const under = (bd.notes ?? []).some(
          (o) =>
            (o.side ?? f0) === f0 &&
            Math.abs(along(f, o.at, alongX) - z) < (o.w + ww) / 2 &&
            Math.abs(o.y - wy) < (o.h + wh) / 2,
        );
        if (!ground && under) continue;
        // A walk-in shop (`openUp`) has a real window here: glass you can see through, from its walls.
        if (ground && bd.shell && !bd.cut && bd.windows !== 'boarded') {
          windowFrame(b, f, z, wy, ww, wh, cream, undefined, false);
          busy.push([z - ww / 2, z + ww / 2, wy - wh / 2, wy + wh / 2]);
          continue;
        }
        const lit = winMat === glassLit && !ground ? (rand() < 0.3 ? glassLit : glassDark) : winMat;
        windowFrame(b, f, z, wy, ww, wh, cream, lit, !ground);
        busy.push([z - ww / 2, z + ww / 2, wy - wh / 2, wy + wh / 2]);
      }
    }
    if (bd.band) {
      const tex = stripeTexture(bd.band[0], bd.band[1], Math.max(8, Math.round(W / 0.9))).clone();
      tex.needsUpdate = true;
      tex.center.set(0.5, 0.5);
      tex.rotation = 0.5;
      b.box(toonUnique({ map: tex, color: 0xffffff, raw: true }), 0.06, 0.4, W, 0.03, h - 0.55, 0, f);
    }
    // Door, with an awning over the front if it has one.
    if (!bd.rooms && !bd.hollow && !inCut(door)) b.box(glassDark, 0.08, 2.3, 1.2, 0.04, 1.15, door, f);
    if (!bd.rooms) b.box(trim, 0.14, 0.14, 1.5, 0.07, 2.37, door, f);
    if (bd.awning) {
      const [c1, c2] = bd.awning;
      const can = toonUnique({ map: stripeTexture(c1, c2, 14), color: 0xffffff, raw: true });
      const long = Math.min(W - 0.6, 12);
      // Over the door, but never past the end of the wall.
      const room = (W - 0.2 - long) / 2;
      b.add(can, new THREE.BoxGeometry(1.3, 0.08, long), 0.6, 2.75, Math.max(-room, Math.min(room, door)), {
        frame: f,
        rz: -0.32,
      });
    }
    // The sign above, with an optional second line. On a placed building it stands on the parapet, in
    // front of the cornice its rooms bring, which used to cut straight through the letters.
    if (bd.sign) {
      const sw = Math.min(W * 0.8, 9);
      const sx = placed ? 0.4 : 0.12;
      // With a second line, high enough that the awning does not hide it.
      const low = bd.awning && bd.sub ? 4.0 : 0;
      const sy = placed ? h + 0.42 : Math.max(low, Math.min(h - 0.55, fh + 0.2 + 0.6));
      board(bd.sign, bd.signGlow ?? 0xffd060, sw, 1, f, sx, sy, 0);
      if (bd.sub) board(bd.sub, bd.signGlow ?? 0xffd060, sw * 0.9, 0.42, f, sx, sy - 0.78, 0);
      busy.push([-sw / 2, sw / 2, sy - (bd.sub ? 1 : 0.5), sy + 0.5]);
    }
    if (!placed) {
      if (!bd.rooms) busy.push([door - 0.8, door + 0.8, 0, 2.5]);
      if (bd.awning) busy.push([door - 6, door + 6, 2.2, 3.1]);
      dressShop(b, level, bd, bd.rooms ? null : busy);
    }
    for (const n of bd.notes ?? []) {
      const side = n.side ?? 'front';
      const c = side === 'front' ? f0 : side;
      // The wall's own frame: the middle of that wall, local +x out of it.
      const wc = {
        n: { x: cx, z: a.maxZ },
        s: { x: cx, z: a.minZ },
        e: { x: a.maxX, z: cz },
        w: { x: a.minX, z: cz },
      }[c];
      const wf: Frame = { x: wc.x, y: 0, z: wc.z, ry: OUT[c] };
      const z = along(wf, n.at, c === 'n' || c === 's');
      if (n.paint !== undefined) paint(n.text, n.paint, n.w, n.h, wf, n.y, z);
      else board(n.text, n.glow ?? 0xf0e8d0, n.w, n.h, wf, 0.1, n.y, z, n.flicker);
    }
  }

  /** A row of rooms along the front: motel doors with a window and a number, or storage roll-ups. */
  function rooms(bd: Building, f: Frame, W: number, h: number, trim: THREE.Material) {
    const n = bd.rooms!;
    const rw = W / n;
    for (let i = 0; i < n; i++) {
      const zc = -W / 2 + (i + 0.5) * rw;
      if (bd.rollups && bd.shell) {
        // Rolled up: the door is a drum under the lintel, and the unit stands open.
        const top = Math.min(2.4, h - 0.4);
        b.box(rollup, 0.3, 0.3, rw - 0.6, 0.16, top + 0.16, zc, f);
        b.box(trim, 0.14, 0.12, rw - 0.4, 0.07, top + 0.06, zc, f);
        continue;
      }
      if (bd.rollups) {
        b.box(rollup, 0.1, Math.min(2.4, h - 0.4), rw - 0.6, 0.05, Math.min(2.4, h - 0.4) / 2, zc, f);
        b.box(trim, 0.14, 0.12, rw - 0.4, 0.07, Math.min(2.4, h - 0.4) + 0.06, zc, f);
        continue;
      }
      const dz = zc - rw * 0.2;
      const wz = zc + rw * 0.22;
      // An open room has a real door and window, from its placed interior; it keeps its number.
      if (bd.open?.includes(i + 1)) {
        paint(String(i + 1), 0xf0e0b0, 0.36, 0.3, f, 2.4, dz);
        if (bd.taped === i + 1)
          for (const r of [0.5, -0.5])
            b.add(tape, new THREE.BoxGeometry(0.03, 0.12, 1.3), 0.11, 1.2, dz, { frame: f, rx: r });
        continue;
      }
      b.box(toon(0x6a4a3a), 0.08, 2.1, 0.95, 0.04, 1.05, dz, f);
      b.box(trim, 0.12, 0.1, 1.15, 0.06, 2.15, dz, f);
      b.box(
        bd.tv === i + 1 ? tvGlass : rand() < 0.4 ? glassLit : glassDark,
        0.08,
        1.0,
        1.3,
        0.04,
        1.55,
        wz,
        f,
      );
      paint(String(i + 1), 0xf0e0b0, 0.36, 0.3, f, 2.4, dz);
      if (bd.taped === i + 1)
        for (const r of [0.5, -0.5])
          b.add(tape, new THREE.BoxGeometry(0.03, 0.12, 1.3), 0.11, 1.2, dz, { frame: f, rx: r });
    }
    if (bd.walkway) {
      // A covered walkway: a flat roof on posts along the doors.
      b.box(trim, 2.4, 0.16, W, 1.2, h - 0.35, 0, f);
      for (let i = 0; i <= n; i++)
        b.box(steel, 0.12, h - 0.43, 0.12, 2.2, (h - 0.43) / 2, -W / 2 + i * rw, f);
    }
  }

  function landmark(lm: Landmark) {
    const at = lm.at ?? { x: 0, z: 0 };
    const f: Frame = { x: at.x, y: 0, z: at.z, ry: lm.rotY ?? 0 };
    switch (lm.kind) {
      case 'mast': {
        // A lattice tower in red and white bands with a blinking light on top, and its hut.
        const h = lm.h ?? 25;
        const red = toon(0xc8352a);
        const white = toon(0xf0ece4);
        const seg = 2.5;
        for (let i = 0; i * seg < h; i++) {
          const y0 = i * seg;
          const w0 = 1.6 * (1 - y0 / h) + 0.35;
          const w1 = 1.6 * (1 - (y0 + seg) / h) + 0.35;
          const m = Math.floor(i / 2) % 2 ? red : white;
          for (const [sx, sz] of [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ] as const)
            b.add(
              m,
              new THREE.CylinderGeometry(0.06, 0.06, seg, 5),
              (sx * (w0 + w1)) / 2,
              y0 + seg / 2,
              (sz * (w0 + w1)) / 2,
              {
                frame: f,
              },
            );
          for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
            b.add(m, new THREE.BoxGeometry(0.05, 0.05, w0 * 2.6), 0, y0 + seg / 2, 0, {
              frame: { ...f, x: f.x + Math.cos(r) * w0 * 0.0 + Math.sin(r) * w0, z: f.z + Math.cos(r) * w0 },
              rx: 0.75,
              ry: r,
            });
        }
        const beacon = toonUnique({ color: 0x3a0a08, emissive: 0xff2a1a, emissiveIntensity: 3, raw: true });
        blinks.push(beacon);
        b.add(beacon, new THREE.SphereGeometry(0.28, 10, 8), 0, h + 0.3, 0, { frame: f });
        b.box(toon(0xb8bcc2), 2.6, 2.3, 2.2, 2.6, 1.15, 0, f);
        break;
      }
      case 'donut': {
        // A giant donut on a pole: brown dough, pink icing, sprinkles.
        const h = lm.h ?? 6;
        b.add(toon(0x5a5a60), new THREE.CylinderGeometry(0.14, 0.18, h, 8), 0, h / 2, 0, { frame: f });
        b.add(toon(0xb07a3a), new THREE.TorusGeometry(1.2, 0.55, 10, 22), 0, h + 1.2, 0, {
          frame: f,
          ry: Math.PI / 2,
        });
        b.add(
          toonUnique({ color: 0xf08ab8, emissive: 0xf08ab8, emissiveIntensity: 0.6 }),
          new THREE.TorusGeometry(1.2, 0.5, 8, 22, Math.PI * 2),
          0.12,
          h + 1.25,
          0,
          { frame: f, ry: Math.PI / 2 },
        );
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * Math.PI * 2;
          b.add(
            toon([0xffe040, 0x40c0ff, 0xffffff, 0x60e060][i % 4]!),
            new THREE.BoxGeometry(0.12, 0.08, 0.25),
            0.62,
            h + 1.2 + Math.sin(ang) * 1.2,
            Math.cos(ang) * 1.2,
            { frame: f, rx: ang },
          );
        }
        break;
      }
      case 'transformer': {
        const m = toon(0x7a8a7a);
        b.box(m, 1.8, 2.2, 1.4, 0, 1.1, 0, f);
        for (let i = -3; i <= 3; i++) b.box(toon(0x6a7a6a), 2.0, 1.8, 0.06, 0, 1.0, i * 0.2, f);
        for (const z of [-0.4, 0, 0.4])
          b.add(toon(0xc8b080), new THREE.CylinderGeometry(0.1, 0.14, 0.7, 8), 0, 2.55, z, { frame: f });
        break;
      }
      case 'insulator': {
        const h = lm.h ?? 7;
        for (const z of [-1.6, 1.6]) b.box(steel, 0.25, h, 0.25, 0, h / 2, z, f);
        b.box(steel, 0.25, 0.25, 3.6, 0, h, 0, f);
        for (const z of [-1, 0, 1])
          b.add(toon(0xc8b080), new THREE.CylinderGeometry(0.12, 0.16, 0.9, 8), 0, h - 0.6, z, { frame: f });
        break;
      }
      case 'dumpster': {
        const c = toon(lm.color ?? 0x2f5a3a);
        b.box(c, 1.6, 1.3, 2.4, 0, 0.65, 0, f);
        b.box(toon(0x1e1f24), 1.7, 0.1, 2.5, 0, 1.35, 0, f);
        break;
      }
      case 'crates':
        for (let i = 0; i < 5; i++)
          b.box(
            toon(0x9a7a4a),
            0.7,
            0.6,
            0.7,
            (i % 2) * 0.75,
            0.3 + Math.floor(i / 2) * 0.6,
            (i % 3) * 0.3,
            f,
          );
        break;
      case 'cruiser':
      case 'parked':
      case 'wreck': {
        // A parked car as plain merged boxes (a full car model costs about 70 draw calls).
        const wreck = lm.kind === 'wreck';
        const paint = toon(lm.color ?? 0x1e2230);
        const tilt = wreck ? 0.05 : 0;
        b.add(paint, new THREE.BoxGeometry(1.84, 0.62, 4.6), 0, 0.62, 0, { frame: f, rz: tilt });
        b.add(paint, new THREE.BoxGeometry(1.6, 0.52, 2.3), 0, 1.18, -0.2, {
          frame: f,
          rz: tilt,
          rx: wreck ? 0.04 : 0,
        });
        b.add(glassDark, new THREE.BoxGeometry(1.64, 0.36, 2.0), 0, 1.2, -0.2, { frame: f, rz: tilt });
        if (lm.text && lm.text !== 'police') {
          // A price on the windscreen, readable from the side the car is parked toward.
          board(lm.text, 0xfff0a0, 1.3, 0.42, f, 0.82, 1.2, -0.2);
          // The cursed free car keeps its headlights on.
          if (/CURSED/.test(lm.text))
            for (const x of [-0.6, 0.6])
              b.add(headOn, new THREE.BoxGeometry(0.4, 0.18, 0.06), x, 0.78, 2.31, { frame: f });
        }
        if (lm.text === 'police') {
          b.add(toon(0xf2f2ee), new THREE.BoxGeometry(1.88, 0.4, 1.9), 0, 0.66, -0.1, { frame: f, rz: tilt });
          b.add(toon(0xd02a2a), new THREE.BoxGeometry(0.6, 0.12, 0.3), -0.32, 1.5, -0.2, { frame: f });
          b.add(toon(0x2a52d0), new THREE.BoxGeometry(0.6, 0.12, 0.3), 0.32, 1.5, -0.2, { frame: f });
        }
        for (const [sx, sz] of [
          [1, 1.45],
          [-1, 1.45],
          [1, -1.45],
          [-1, -1.45],
        ] as const) {
          if (wreck && sx === 1 && sz > 0) continue;
          b.add(dark, new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10), sx * 0.84, 0.34, sz, {
            frame: f,
            rz: Math.PI / 2,
          });
        }
        if (wreck) b.box(toon(0x6a6a6a), 0.4, 0.3, 0.5, 0.7, 0.15, 1.45, f);
        break;
      }
      case 'tubeman': {
        // The inflatable waving man: a stack of segments that sway, each a little more than the last.
        const g = new THREE.Group();
        g.position.set(at.x, 0, at.z);
        const m = toonUnique({
          color: lm.color ?? 0xff6a20,
          emissive: lm.color ?? 0xff6a20,
          emissiveIntensity: 0.25,
        });
        b.add(toon(0x3a3a40), new THREE.CylinderGeometry(0.5, 0.6, 0.6, 10), 0, 0.3, 0, { frame: f });
        let parent: THREE.Object3D = g;
        for (let i = 0; i < 6; i++) {
          const seg = new THREE.Group();
          seg.position.y = i === 0 ? 0.6 : 0.85;
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.85, 8), m);
          body.position.y = 0.42;
          seg.add(body);
          if (i === 4)
            for (const sx of [-1, 1]) {
              const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.2, 6), m);
              arm.position.set(sx * 0.6, 0.5, 0);
              arm.rotation.z = sx * 1.1;
              seg.add(arm);
            }
          parent.add(seg);
          wavers.push(seg);
          parent = seg;
        }
        extra.push(g);
        break;
      }
      case 'bulbs':
      case 'pennants': {
        // A sagging line between two poles: warm bulbs, or little coloured flags.
        const to = lm.to ?? at;
        const h = lm.h ?? 4.2;
        for (const p of [at, to]) b.add(steel, new THREE.CylinderGeometry(0.07, 0.09, h, 6), p.x, h / 2, p.z);
        const len = Math.hypot(to.x - at.x, to.z - at.z);
        const n = Math.max(2, Math.round(len / (lm.kind === 'bulbs' ? 1.1 : 0.7)));
        const ry = Math.atan2(to.x - at.x, to.z - at.z);
        for (let i = 1; i < n; i++) {
          const u = i / n;
          const x = at.x + (to.x - at.x) * u;
          const z = at.z + (to.z - at.z) * u;
          const y = h - 0.15 - Math.sin(u * Math.PI) * 0.9;
          if (lm.kind === 'bulbs') b.add(bulb, new THREE.SphereGeometry(0.09, 6, 5), x, y - 0.1, z);
          else
            b.add(
              toon([0xd03030, 0xf0f0f0, 0x2a5ad0, 0xf0c020][i % 4]!, { side: THREE.DoubleSide }),
              flagGeo,
              x,
              y - 0.18,
              z,
              { ry },
            );
        }
        break;
      }
      case 'trailer': {
        trailerBody(b, f, lm.color, footing, glassLit);
        if (lm.text) trailerEnd(b, f, glassLit, lm.text);
        break;
      }
      case 'tyres':
        for (let i = 0; i < 5; i++)
          b.add(dark, tyreGeo, (i % 2) * 0.1, 0.13 + i * 0.26, 0, { frame: f, rx: Math.PI / 2 });
        break;
      case 'pool': {
        // An empty pool from `at` to `to`: a tiled rim, pale walls and a darker deep end, no water.
        const to = lm.to ?? at;
        const x0 = Math.min(at.x, to.x);
        const x1 = Math.max(at.x, to.x);
        const z0 = Math.min(at.z, to.z);
        const z1 = Math.max(at.z, to.z);
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        const tile = toon(0xe8ecea);
        b.add(
          toon(0x8cc8d8),
          new THREE.BoxGeometry(x1 - x0 - 0.6, 0.04, (z1 - z0) / 2),
          cx,
          0.03,
          z0 + (z1 - z0) * 0.75,
        );
        b.add(
          toon(0x4a8aa0),
          new THREE.BoxGeometry(x1 - x0 - 0.6, 0.04, (z1 - z0) / 2 - 0.6),
          cx,
          0.03,
          z0 + (z1 - z0) * 0.25 + 0.3,
        );
        for (const [w, d, x, z] of [
          [x1 - x0, 0.3, cx, z0 + 0.15],
          [x1 - x0, 0.3, cx, z1 - 0.15],
          [0.3, z1 - z0, x0 + 0.15, cz],
          [0.3, z1 - z0, x1 - 0.15, cz],
        ] as const)
          b.add(tile, new THREE.BoxGeometry(w, 0.3, d), x, 0.15, z);
        // A shopping trolley and a rubber duck in the deep end.
        b.add(steel, new THREE.BoxGeometry(0.6, 0.55, 0.9), cx + 1.2, 0.42, z0 + 1.6, { rz: 0.5 });
        b.add(
          toonUnique({ color: 0xffd020, emissive: 0x403000, emissiveIntensity: 0.3 }),
          new THREE.SphereGeometry(0.16, 8, 6),
          cx - 1.4,
          0.18,
          z0 + 1.4,
        );
        break;
      }
      case 'vending': {
        // A glowing drinks machine (or an ice machine with `text: 'ICE'`).
        const ice = lm.text === 'ICE';
        b.box(toon(ice ? 0xd8dde2 : 0xb02424), 0.9, 1.9, 1.0, 0, 0.95, 0, f);
        b.box(
          toonUnique({
            color: 0x202830,
            emissive: ice ? 0xa8d8ff : 0xffe8c0,
            emissiveIntensity: 1.6,
            raw: true,
          }),
          0.04,
          ice ? 0.5 : 1.2,
          0.7,
          0.46,
          ice ? 1.5 : 1.15,
          0,
          f,
        );
        break;
      }
      case 'pylon': {
        // A tall roadside sign on one pole: the name, and a second line under it.
        const h = lm.h ?? 10;
        b.add(steel, new THREE.CylinderGeometry(0.14, 0.18, h, 8), 0, h / 2, 0, { frame: f });
        const [top, sub] = (lm.text ?? '').split('\n');
        board(top ?? '', lm.color ?? 0xff4040, 4.2, 1.5, f, 0.2, h - 0.6, 0);
        if (sub) board(sub, 0xffd060, 4.0, 0.6, f, 0.2, h - 1.8, 0);
        break;
      }
      case 'hut': {
        const cream = toon(0xf2efe6);
        b.box(toon(0x7d7a74), 2.34, 0.2, 2.34, 0, 0.1, 0, f);
        b.box(toon(lm.color ?? 0xb8bcc2), 2.2, 2.4, 2.2, 0, 1.2, 0, f);
        for (const x of [-1.08, 1.08])
          for (const z of [-1.08, 1.08]) b.box(cream, 0.12, 2.3, 0.12, x, 1.2, z, f);
        // A lid that leans to the back, a window in a frame and a door round the side.
        b.add(toon(0x4a4f58), new THREE.BoxGeometry(2.7, 0.12, 2.7), 0, 2.48, 0, { frame: f, rz: 0.07 });
        b.box(cream, 0.08, 1.0, 1.4, 1.11, 1.6, 0, f);
        b.box(glassLit, 0.06, 0.8, 1.2, 1.14, 1.6, 0, f);
        b.box(cream, 1.0, 2.0, 0.08, -0.2, 1.05, 1.1, f);
        b.box(toon(0x3d5a4a), 0.86, 1.9, 0.1, -0.2, 1.0, 1.11, f);
        break;
      }
      // --- Yard pieces -------------------------------------------------------------------------
      case 'sofa': {
        const c = toon(lm.color ?? 0x6a5a3a);
        b.box(c, 0.9, 0.45, 2.0, 0, 0.3, 0, f);
        b.box(c, 0.25, 0.85, 2.0, -0.35, 0.5, 0, f);
        for (const z of [-0.9, 0.9]) b.box(c, 0.9, 0.6, 0.22, 0, 0.4, z, f);
        break;
      }
      case 'dish':
        b.add(
          toon(0xd8d8d4, { side: THREE.DoubleSide }),
          new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, 0.9),
          0,
          lm.h ?? 3.2,
          0,
          {
            frame: f,
            rz: -1.1,
          },
        );
        b.box(steel, 0.06, 0.6, 0.06, -0.15, (lm.h ?? 3.2) - 0.2, 0, f);
        break;
      case 'kiddiepool':
        b.add(toon(0x4ab0e0), new THREE.CylinderGeometry(1.0, 1.0, 0.25, 14), 0, 0.12, 0, { frame: f });
        b.add(toon(0x9ad8f0), new THREE.CylinderGeometry(0.88, 0.88, 0.02, 14), 0, 0.25, 0, { frame: f });
        break;
      case 'grill':
        b.add(
          dark,
          new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
          0,
          0.85,
          0,
          { frame: f },
        );
        for (const z of [-0.2, 0.2]) b.box(steel, 0.04, 0.85, 0.04, 0, 0.42, z, f);
        break;
      case 'fuelpump':
        if (lm.at) fuelPump(b, lm.at, lm.text ?? '', extras);
        break;
      case 'smoker':
        smoker(b, f, extras);
        break;
      case 'noticeboard':
        noticeBoard(b, f, extras, lm.text ?? '');
        break;
      case 'yardline':
        yardLine(f, extras, lm.text ?? '');
        break;
      case 'lawnchair':
        lawnChair(b, f, lm.color ?? 0x2f8a5a);
        break;
      case 'cooler':
        cooler(b, f, lm.color ?? 0x2a62b8);
        break;
      case 'chair': {
        const c = toon(lm.color ?? 0x3a7ad0);
        b.box(c, 0.5, 0.05, 0.5, 0, 0.42, 0, f);
        b.box(c, 0.05, 0.55, 0.5, -0.25, 0.68, 0, f, 0);
        for (const [x, z] of [
          [0.22, 0.22],
          [0.22, -0.22],
          [-0.22, 0.22],
          [-0.22, -0.22],
        ] as const)
          b.box(steel, 0.03, 0.42, 0.03, x, 0.21, z, f);
        break;
      }
      case 'washline': {
        const to = lm.to ?? at;
        for (const p of [at, to])
          b.add(steel, new THREE.CylinderGeometry(0.04, 0.05, 1.9, 6), p.x, 0.95, p.z);
        const n = 5;
        const ry = Math.atan2(to.x - at.x, to.z - at.z);
        for (let i = 1; i < n; i++) {
          const u = i / n;
          b.add(
            toon([0xf0f0f0, 0xd04040, 0x4060c0, 0xe0c040][i % 4]!),
            new THREE.BoxGeometry(0.03, 0.6, 0.5),
            at.x + (to.x - at.x) * u,
            1.5,
            at.z + (to.z - at.z) * u,
            { ry },
          );
        }
        break;
      }
      case 'flamingo': {
        const pink = toon(0xf06aa0);
        b.add(pink, new THREE.SphereGeometry(0.2, 8, 6), 0, 0.75, 0, { frame: f });
        b.add(pink, new THREE.CylinderGeometry(0.03, 0.04, 0.4, 5), 0.15, 1.0, 0, { frame: f, rz: -0.3 });
        b.add(pink, new THREE.SphereGeometry(0.08, 6, 5), 0.22, 1.22, 0, { frame: f });
        b.add(steel, new THREE.CylinderGeometry(0.01, 0.01, 0.6, 4), 0, 0.3, 0, { frame: f });
        break;
      }
      case 'postbox':
        b.box(toon(lm.color ?? 0x2a2a30), 0.45, 0.35, 0.25, 0, 1.05, 0, f);
        b.box(toon(0x6a5a48), 0.08, 0.9, 0.08, 0, 0.45, 0, f);
        break;
      case 'carport': {
        // A flat roof on posts from `at` to `to` (opposite corners).
        const to = lm.to ?? at;
        const x0 = Math.min(at.x, to.x);
        const x1 = Math.max(at.x, to.x);
        const z0 = Math.min(at.z, to.z);
        const z1 = Math.max(at.z, to.z);
        const h = lm.h ?? 2.6;
        b.add(
          toon(lm.color ?? 0x8a9098),
          new THREE.BoxGeometry(x1 - x0, 0.12, z1 - z0),
          (x0 + x1) / 2,
          h,
          (z0 + z1) / 2,
        );
        for (const x of [x0 + 0.15, x1 - 0.15])
          for (
            let z = z0 + 0.15;
            z <= z1 - 0.1;
            z += Math.max(2, (z1 - z0 - 0.3) / Math.max(1, Math.round((z1 - z0) / 5.2)))
          )
            b.add(steel, new THREE.BoxGeometry(0.12, h, 0.12), x, h / 2, z);
        break;
      }
      case 'hoop':
        b.box(steel, 0.12, 3.05, 0.12, 0, 1.52, 0, f);
        b.box(toon(0xf0f0f0), 0.06, 1.05, 1.8, 0.25, 3.3, 0, f);
        b.add(toon(0xe0602a), new THREE.TorusGeometry(0.23, 0.02, 5, 12), 0.55, 3.05, 0, {
          frame: f,
          rx: Math.PI / 2,
        });
        break;
      case 'pallets':
        for (let i = 0; i < 4; i++)
          b.box(toon(0xa88a5a), 1.2, 0.14, 1.0, 0, 0.07 + i * 0.16, (i % 2) * 0.06, f);
        break;
      case 'cone':
        b.add(toon(0xe0602a), new THREE.ConeGeometry(0.2, 0.75, 8), 0, 0.37, 0, { frame: f });
        break;
      case 'cones':
        for (let i = 0; i < 7; i++)
          b.add(
            toon(0xe0602a),
            new THREE.ConeGeometry(0.18, 0.7, 8),
            (rand() - 0.5) * 1.6,
            0.35,
            (rand() - 0.5) * 1.6,
            { frame: f },
          );
        break;
      case 'bikerack':
        for (let i = 0; i < 3; i++)
          b.add(steel, new THREE.TorusGeometry(0.4, 0.03, 6, 12, Math.PI), 0, 0, i * 0.6, { frame: f });
        b.add(toon(0x1e1f24), new THREE.TorusGeometry(0.33, 0.04, 6, 16), 0.05, 0.36, 0.6, { frame: f });
        break;
      case 'fence': {
        // A tall chain-link run from `at` to `to`.
        const to = lm.to ?? at;
        const len = Math.hypot(to.x - at.x, to.z - at.z);
        const ff: Frame = { x: at.x, y: 0, z: at.z, ry: Math.atan2(to.x - at.x, to.z - at.z) - Math.PI / 2 };
        const h = lm.h ?? 2.4;
        const mesh = toon(0xc8ccd2, { map: chainTex(), alphaTest: 0.5, side: THREE.DoubleSide });
        const n = Math.max(1, Math.round(len / 2.5));
        for (let i = 0; i <= n; i++) b.box(steel, 0.07, h, 0.07, (len * i) / n, h / 2, 0, ff);
        b.box(steel, len, 0.05, 0.05, len / 2, h, 0, ff);
        b.add(
          mesh,
          quadGeo(
            new THREE.Vector3(0, 0.1, 0),
            new THREE.Vector3(len, 0.1, 0),
            new THREE.Vector3(len, h, 0),
            new THREE.Vector3(0, h, 0),
            new THREE.Vector3(0, 0, 1),
          ),
          0,
          0,
          0,
          { frame: ff },
        );
        break;
      }
      case 'sign': {
        // A free-standing board on two posts.
        const h = lm.h ?? 2.2;
        const lines = (lm.text ?? '').split('\n');
        const w = Math.max(1.6, Math.max(...lines.map((l) => l.length)) * 0.2);
        const bh = Math.max(0.8, lines.length * 0.36);
        for (const z of [-w / 2 + 0.2, w / 2 - 0.2]) b.box(toon(0x2a2d33), 0.1, h, 0.1, 0, h / 2, z, f);
        board(lm.text ?? '', lm.color ?? 0xf0e8d0, w, bh, f, 0.08, h + bh / 2 - 0.2, 0);
        break;
      }
      case 'lamp': {
        // A glass globe under an iron cap: on a wall bracket (`rotY` turns it out of the wall behind it, 25 cm
        // off), or on a mast without one. A bare ball read as a balloon. The station's is the old blue police lamp.
        const h = lm.h ?? 2.8;
        const glow = lm.color ?? 0x3a7aff;
        const glass = new THREE.Color(glow).multiplyScalar(0.45).getHex();
        b.add(
          toonUnique({ color: glass, emissive: glow, emissiveIntensity: 2.6, raw: true }),
          new THREE.SphereGeometry(0.17, 12, 9),
          0,
          h,
          0,
          { frame: f },
        );
        b.add(dark, new THREE.CylinderGeometry(0.07, 0.19, 0.1, 10), 0, h + 0.15, 0, { frame: f });
        b.add(dark, new THREE.CylinderGeometry(0.11, 0.07, 0.07, 10), 0, h - 0.17, 0, { frame: f });
        if (lm.rotY === undefined) b.box(dark, 0.08, h - 0.2, 0.08, 0, (h - 0.2) / 2, 0, f);
        else {
          b.box(dark, 0.27, 0.045, 0.045, -0.12, h + 0.19, 0, f);
          b.box(dark, 0.04, 0.42, 0.16, -0.235, h + 0.05, 0, f);
        }
        break;
      }
    }
  }

  if (!into) b.flush(root, true);
  for (const m of extra) root.add(m);
  const lit = litLevel();
  return {
    update(t) {
      for (const fn of ticks) fn(t, lit);
      for (const m of blinks) m.emissiveIntensity = (t % 1.6 < 0.8 ? 3 : 0.05) * (0.4 + lit);
      flickers.forEach((m, i) => {
        const on = Math.sin(t * 11 + i * 3) + Math.sin(t * 29 + i) > -0.6;
        m.color.setScalar(on ? 1 : 0.12);
      });
      tvGlass.emissiveIntensity = (1.0 + Math.sin(t * 1.9) * 0.2 + Math.sin(t * 4.7) * 0.12) * lit;
      wavers.forEach((seg, i) => {
        seg.rotation.z = Math.sin(t * 2.3 - i * 0.7) * 0.18 * (1 + i * 0.25);
        seg.rotation.x = Math.sin(t * 1.7 - i * 0.9) * 0.12;
      });
    },
  };
}
