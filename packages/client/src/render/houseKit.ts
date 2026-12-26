import * as THREE from 'three';
import { Batch, metreBox, quadGeo, triGeo, type Frame } from './batch';
import { toon } from './style';
import { shingleTex, sidingTex, slabTex } from './worldTex';

/** The top of anything laid outside a front door: where feet are. */
const FLOOR = 0.012;

/** Everything a house needs from the pass that owns the shared lights, glass and batches. */
export type HouseCtx = {
  solid: Batch;
  glows: Batch;
  glass: { warm: THREE.Material; tv: THREE.Material; dark: THREE.Material };
  blind: THREE.Material;
  curtains: THREE.Material[];
  bulb: { on: THREE.Material; flick: THREE.Material; off: THREE.Material };
  glow: { on: THREE.Material; flick: THREE.Material };
};

export type HouseSpec = {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  windows: [number, number, number, boolean][];
  /** Where the house really is, for its random looks when it is built at the origin and turned after. */
  seed?: { x: number; z: number };
  /** `nice`: the matching HOA look (one beige, white trim). `rough`: faded paint, no shutters. */
  look?: 'nice' | 'rough';
  /**
   * A house you can walk into: its siding and footing are hollow shells with a hole for the front
   * door (the inside walls and the hinged door come from the level, see `openUp`).
   */
  open?: boolean;
};

const hash = (a: number, b: number, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const pick = <T>(a: readonly T[], n: number): T => a[Math.floor(n * a.length) % a.length]!;

const SIDING = [0x6a8fc8, 0xd8c070, 0x7fa87a, 0xc8705a, 0xe0b040, 0x8f86c4, 0xcfcfc4, 0xb89868, 0x5ea0a0];
const ROOFS = [0x5a5f78, 0x8a4636, 0x3f6a4c, 0x6e4c34, 0x5e5e68, 0x3c4a66];
const TRIM = [0xf2efe6, 0xf2efe6, 0xe6dcc0, 0x3a3a44];
const DOORS = [0xb02a2a, 0x1f6a6a, 0xd9a02a, 0x25407a, 0x6a3a22, 0x4f7a3a];
const SHUTTERS = [0x2c4a3c, 0x25365a, 0x4a2a22, 0x2a2a30];

/** Half way to grey: sun-faded paint. */
const fade = (hex: number) => {
  const c = new THREE.Color(hex).lerp(new THREE.Color(0x8a8780), 0.5);
  return c.getHex();
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Builds one house's exterior into the batches: footing, lap siding, a peaked shingled roof with eaves,
 * rakes, ridge cap and gutters (side-gabled or front-gabled), framed windows with sills and shutters,
 * a framed front door, porch with posts, rails and steps, a chimney, house number and porch light.
 * Local space: the front (+x) wall faces the street, the door is 1 m toward -z of centre.
 */
export function addHouse(ctx: HouseCtx, s: HouseSpec): void {
  const B = ctx.solid;
  const f0: Frame = { x: s.x, y: s.y, z: s.z, ry: 0 };
  const hx = s.w / 2;
  const hz = s.d / 2;
  const H = 3.4;
  const sx = s.seed?.x ?? s.x;
  const sz = s.seed?.z ?? s.z;
  const r = (k: number) => hash(sx, sz, k);
  const nice = s.look === 'nice';
  const rough = s.look === 'rough';
  const trimHex = nice ? 0xf2efe6 : pick(TRIM, r(3));
  const sidingHex = nice ? 0xd6c6a2 : rough ? fade(pick(SIDING, r(1))) : pick(SIDING, r(1));
  const siding = toon(sidingHex, { map: sidingTex() });
  const roof = toon(nice ? 0x5e5e68 : rough ? fade(pick(ROOFS, r(2))) : pick(ROOFS, r(2)), {
    map: shingleTex(),
  });
  const trim = toon(trimHex);
  const dark = toon(0x2a2622);
  const stone = toon(0x7d7a74);
  const wood = toon(0x6a5a48);
  const brick = toon(0x9a4f3c);
  const doorHex = nice ? 0x6a3a22 : pick(DOORS, r(4));
  const shutterMat = nice ? toon(SHUTTERS[0]!) : !rough && r(5) < 0.65 ? toon(pick(SHUTTERS, r(6))) : null;
  const mb = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, fr = f0) =>
    B.mbox(m, w, h, d, x, y, z, fr);
  const quad = (
    m: THREE.Material,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    out: THREE.Vector3,
  ) => B.add(m, quadGeo(a, b, c, d, out), 0, 0, 0, { frame: f0 });

  // --- Walls on a stone footing, corner boards -------------------------------------------------
  const doorZ = -1;
  if (s.open) {
    // Thin walls (inside them stand the level's own walls) with a doorway 1 m wide.
    const t0 = 0.1;
    const shell = (m: THREE.Material, out: number, y0: number, y1: number, th: number) => {
      const ex = s.w / 2 + out;
      const ez = s.d / 2 + out;
      const h = y1 - y0;
      const y = (y0 + y1) / 2;
      mb(m, th, h, 2 * ez, -ex + th / 2, y, 0);
      mb(m, 2 * ex - 2 * th, h, th, 0, y, -ez + th / 2);
      mb(m, 2 * ex - 2 * th, h, th, 0, y, ez - th / 2);
      // The front, either side of the door and over it.
      const fx = ex - th / 2;
      const d0 = doorZ - 0.5;
      const d1 = doorZ + 0.5;
      mb(m, th, h, d0 + ez, fx, y, (-ez + d0) / 2);
      mb(m, th, h, ez - d1, fx, y, (d1 + ez) / 2);
      if (y1 > 2.1) {
        const lintel = Math.max(2.1, y0);
        const over = metreBox(th, y1 - lintel, d1 - d0);
        // Its boards line up with those either side of the door.
        const uv = over.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + d1, uv.getY(i) + lintel - y0);
        B.add(m, over, fx, (y1 + lintel) / 2, doorZ, { frame: f0 });
      }
    };
    shell(stone, 0.1, 0, 0.42, 0.22);
    shell(siding, 0, 0.42, H, t0);
    // The threshold: a low step in the doorway, flush with the floor inside.
    mb(stone, 0.3, 0.03, 1.0, s.w / 2, 0.015, doorZ);
  } else {
    mb(stone, s.w + 0.2, 0.42, s.d + 0.2, 0, 0.21, 0);
    mb(siding, s.w, H, s.d, 0, H / 2, 0);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) mb(trim, 0.13, H, 0.13, sx * (hx - 0.02), H / 2, sz * (hz - 0.02));

  // --- Roof: two slabs meeting at the ridge, pitched outward, eaves and rakes overhang ----------
  const frontGable = r(7) < 0.4;
  const L = frontGable ? s.w : s.d; // ridge length
  const S = frontGable ? s.d : s.w; // span across the ridge
  const rise = S * 0.3;
  const tan = rise / (S / 2);
  const La = L / 2 + 0.4;
  const Pe = S / 2 + 0.55;
  const yr = H + rise;
  const ye = yr - Pe * tan;
  const t = 0.13;
  /** Ridge-axis a, span-axis p and height y, mapped to house space. */
  const P = (a: number, p: number, y: number) => (frontGable ? V(a, y, p) : V(p, y, a));
  for (const sg of [-1, 1]) {
    const R0 = P(-La, 0, yr);
    const R1 = P(La, 0, yr);
    const E1 = P(La, sg * Pe, ye);
    const E0 = P(-La, sg * Pe, ye);
    const dn = (v: THREE.Vector3) => v.clone().setY(v.y - t);
    quad(roof, R0, R1, E1, E0, P(0, 0, 1));
    quad(dark, dn(R0), dn(R1), dn(E1), dn(E0), V(0, -1, 0));
    quad(trim, E0, E1, dn(E1), dn(E0), P(0, sg, 0));
    for (const e of [-1, 1])
      quad(
        trim,
        P(e * La, 0, yr),
        P(e * La, sg * Pe, ye),
        P(e * La, sg * Pe, ye - t),
        P(e * La, 0, yr - t),
        P(e, 0, 0),
      );
    // Gutter along the eave, and a downspout on the front corner.
    const gl = La * 2;
    B.add(
      trim,
      frontGable ? new THREE.BoxGeometry(gl, 0.09, 0.1) : new THREE.BoxGeometry(0.1, 0.09, gl),
      0,
      0,
      0,
      {
        frame: {
          ...f0,
          y: s.y + ye - t - 0.04,
          x: s.x + (frontGable ? 0 : sg * (Pe + 0.04)),
          z: s.z + (frontGable ? sg * (Pe + 0.04) : 0),
        },
      },
    );
  }
  // Ridge cap and the gable ends (siding triangles under the rakes).
  const ridge = new THREE.BoxGeometry(0.2, 0.2, La * 2 + 0.06).rotateZ(Math.PI / 4);
  if (frontGable) ridge.rotateY(Math.PI / 2);
  B.add(dark, ridge, 0, yr, 0, { frame: f0 });
  for (const e of [-1, 1])
    B.add(
      siding,
      triGeo(
        P(e * (L / 2), -S / 2, H),
        P(e * (L / 2), S / 2, H),
        P(e * (L / 2), 0, yr - t),
        P(e, 0, 0),
        P(0, 1, 0),
      ),
      0,
      0,
      0,
      { frame: f0 },
    );
  // Downspout at the front corner of the eave wall.
  const dsx = frontGable ? hx - 0.2 : hx + 0.06;
  const dsz = frontGable ? hz + 0.06 : hz - 0.2;
  const gy = ye - t - 0.04;
  mb(trim, 0.07, gy - 0.3, 0.07, dsx, (gy + 0.3) / 2, dsz);
  if (frontGable) mb(trim, 0.07, 0.07, 0.6, dsx, gy, hz + 0.25);
  else mb(trim, 0.6, 0.07, 0.07, hx + 0.25, gy, dsz);

  // --- Chimney through the back slope ----------------------------------------------------------
  if (r(8) < 0.45) {
    const a0 = (r(9) < 0.5 ? -1 : 1) * (L / 2 - 1.1);
    const p0 = -S / 4;
    const base = yr - Math.abs(p0) * tan - 0.9;
    const c = P(a0, p0, 0);
    mb(brick, 0.8, yr + 0.75 - base, 0.8, c.x, (base + yr + 0.75) / 2, c.z);
    mb(stone, 1.0, 0.12, 1.0, c.x, yr + 0.8, c.z);
    mb(dark, 0.3, 0.2, 0.3, c.x, yr + 0.96, c.z);
  }

  // --- Windows ---------------------------------------------------------------------------------
  const wallFrame = (face: 'front' | 'back' | 'left' | 'right'): Frame =>
    face === 'front'
      ? { x: s.x + hx, y: s.y, z: s.z, ry: 0 }
      : face === 'back'
        ? { x: s.x - hx, y: s.y, z: s.z, ry: Math.PI }
        : face === 'right'
          ? { x: s.x, y: s.y, z: s.z + hz, ry: -Math.PI / 2 }
          : { x: s.x, y: s.y, z: s.z - hz, ry: Math.PI / 2 };
  const win = (
    fr: Frame,
    wz: number,
    wy: number,
    kind: 'warm' | 'tv' | 'dark',
    shutters: boolean,
    k: number,
  ) => {
    const ww = 1.1;
    const wh = 1.2;
    const pane = ctx.glass[kind];
    B.add(pane, new THREE.PlaneGeometry(ww, wh), 0.02, wy, wz, { frame: fr, ry: Math.PI / 2 });
    // Moved out by a hair so the pane never z-fights the wall.
    for (const sz of [-1, 1]) {
      mb(trim, 0.07, wh + 0.16, 0.08, 0.035, wy, wz + sz * (ww / 2 + 0.04), fr);
    }
    mb(trim, 0.07, 0.08, ww + 0.16, 0.035, wy + wh / 2 + 0.04, wz, fr);
    mb(trim, 0.16, 0.06, ww + 0.34, 0.08, wy - wh / 2 - 0.05, wz, fr);
    mb(trim, 0.1, 0.05, ww + 0.34, 0.05, wy + wh / 2 + 0.11, wz, fr);
    mb(trim, 0.03, wh, 0.04, 0.03, wy, wz, fr);
    mb(trim, 0.03, 0.04, ww, 0.03, wy, wz, fr);
    if (shutters && shutterMat)
      for (const sz of [-1, 1]) {
        const zc = wz + sz * (ww / 2 + 0.34);
        mb(shutterMat, 0.05, wh + 0.1, 0.3, 0.03, wy, zc, fr);
        for (let i = -2; i <= 2; i++) mb(dark, 0.02, 0.025, 0.24, 0.06, wy + i * 0.2, zc, fr);
      }
    // Blind part-way down, or curtains drawn to the sides.
    const dressing = hash(sx, sz, k + 9);
    if (dressing < 0.35) {
      const drop = 0.35 + hash(sz, sx, k) * 0.5;
      B.add(ctx.blind, new THREE.PlaneGeometry(ww - 0.02, drop), 0.03, wy + wh / 2 - drop / 2, wz, {
        frame: fr,
        ry: Math.PI / 2,
      });
    } else if (dressing < 0.7) {
      const cm = pick(ctx.curtains, hash(k, sx));
      for (const sz of [-1, 1]) mb(cm, 0.03, wh - 0.1, 0.3, 0.03, wy, wz + sz * (ww / 2 - 0.17), fr);
    }
  };
  const kindOf = (n: number): 'warm' | 'tv' | 'dark' => (n < 0.2 ? 'tv' : n < 0.45 ? 'warm' : 'dark');
  const front = wallFrame('front');
  const wins = s.windows.map(([wz, wy, c, flick]) => ({
    // Its frame clear of the door's.
    wz: wz < doorZ ? Math.min(wz, doorZ - 1.45) : Math.max(wz, doorZ + 1.45),
    wy,
    own: true,
    kind: (c === 0 ? 'dark' : flick ? 'tv' : 'warm') as 'warm' | 'tv' | 'dark',
  }));
  for (const wz of [-2.9, 3.0])
    if (!wins.some((w) => Math.abs(w.wz - wz) < 1.4))
      wins.push({ wz, wy: 1.9, own: false, kind: kindOf(hash(sx, sz, wins.length + 1)) });
  wins.forEach((w, i) => win(front, w.wz, w.wy + 0.1, w.kind, Math.abs(w.wz - doorZ) > 2.2, i + 1));
  for (const face of ['back', 'left', 'right'] as const) {
    const len = face === 'back' ? s.d : s.w;
    for (let i = 0; i < 2; i++)
      win(
        wallFrame(face),
        (i - 0.5) * (len * 0.5),
        2.0,
        kindOf(hash(sx + i, sz, face.length)),
        false,
        20 + i,
      );
  }
  // A small lit window in a front gable.
  if (frontGable) {
    const ww = 0.7;
    B.add(ctx.glass[kindOf(r(30))], new THREE.PlaneGeometry(ww, 0.6), 0.02, H + 0.9, 0, {
      frame: front,
      ry: Math.PI / 2,
    });
    mb(trim, 0.06, 0.7, 0.08, 0.03, H + 0.9, ww / 2 + 0.04, front);
    mb(trim, 0.06, 0.7, 0.08, 0.03, H + 0.9, -ww / 2 - 0.04, front);
    mb(trim, 0.06, 0.08, ww + 0.2, 0.03, H + 0.9 + 0.34, 0, front);
    mb(trim, 0.1, 0.06, ww + 0.28, 0.05, H + 0.9 - 0.34, 0, front);
  }

  // --- Front door, house number, porch light ---------------------------------------------------
  const doorMat = toon(doorHex);
  const doorDark = toon(new THREE.Color(doorHex).multiplyScalar(0.7).getHex());
  mb(trim, 0.09, 2.3, 0.1, 0.045, 1.15, doorZ - 0.58, front);
  mb(trim, 0.09, 2.3, 0.1, 0.045, 1.15, doorZ + 0.58, front);
  mb(trim, 0.09, 0.12, 1.3, 0.045, 2.34, doorZ, front);
  // An open house's door is the level's hinged one (it swings); a shut house has it painted on.
  if (!s.open) {
    mb(doorMat, 0.07, 2.1, 1.02, 0.03, 1.05, doorZ, front);
    for (const py of [0.6, 1.5])
      for (const pz of [-0.22, 0.22])
        mb(doorDark, 0.03, py < 1 ? 0.55 : 0.7, 0.3, 0.07, py + 0.1, doorZ + pz, front);
    mb(toon(0xd2a64a), 0.08, 0.07, 0.07, 0.09, 1.05, doorZ + 0.38, front);
  }
  mb(toon(0xd2a64a), 0.03, 0.1, 0.26, 0.05, 2.5, doorZ, front);
  // Porch light over the door: on, flickering, or dead; its glow spills on the wall and step.
  const state = hash(sx, sz, 77);
  const bulb = state < 0.55 ? ctx.bulb.on : state < 0.75 ? ctx.bulb.flick : ctx.bulb.off;
  mb(dark, 0.16, 0.06, 0.1, 0.08, 2.55, doorZ - 0.0, front);
  B.add(bulb, new THREE.BoxGeometry(0.1, 0.14, 0.1), 0.1, 2.44, doorZ, { frame: front });
  if (bulb !== ctx.bulb.off) {
    const gm = bulb === ctx.bulb.on ? ctx.glow.on : ctx.glow.flick;
    ctx.glows.add(gm, new THREE.PlaneGeometry(2.8, 2.8), 0.04, 2.2, doorZ, { frame: front, ry: Math.PI / 2 });
    ctx.glows.add(gm, new THREE.PlaneGeometry(4.2, 3.4), 1.9, 0.03, doorZ, {
      frame: front,
      rx: -Math.PI / 2,
    });
  }

  // --- Porch: deck, posts, rails and a shed roof over the door -----------------------------
  if (r(11) < 0.85) {
    const pw = 2.9;
    const pd = 1.3;
    // (Level with the ground: people walk across it, and at 20 cm up they waded through the boards.)
    const deckH = FLOOR;
    mb(wood, pd, 0.1, pw, pd / 2, deckH - 0.05, doorZ, front);
    const post = (pz: number) => mb(trim, 0.13, 2.65, 0.13, pd - 0.12, deckH + 1.325, doorZ + pz, front);
    post(-(pw / 2 - 0.1));
    post(pw / 2 - 0.1);
    // Shed roof, sloping down away from the wall.
    B.add(roof, new THREE.BoxGeometry(pd + 0.5, 0.1, pw + 0.4), (pd + 0.5) / 2 - 0.2, deckH + 2.768, doorZ, {
      frame: front,
      rz: -0.1,
    });
    // Rails: both sides and either side of the way in.
    const rails: [number, number, number, number][] = [
      // x centre, z centre, length, along-x?
      [pd / 2, doorZ - (pw / 2 - 0.05), pd, 1],
      [pd / 2, doorZ + (pw / 2 - 0.05), pd, 1],
      [pd - 0.05, doorZ - (pw / 2 + 0.6) / 2, pw / 2 - 0.7, 0],
      [pd - 0.05, doorZ + (pw / 2 + 0.6) / 2, pw / 2 - 0.7, 0],
    ];
    for (const [cx, cz, len, ax] of rails) {
      const n = Math.max(2, Math.round(len / 0.2));
      for (let i = 0; i <= n; i++) {
        const q = -len / 2 + (len * i) / n;
        if (ax) mb(trim, 0.04, 0.7, 0.04, cx + q, deckH + 0.35, cz, front);
        else mb(trim, 0.04, 0.7, 0.04, cx, deckH + 0.35, cz + q, front);
      }
      if (ax) {
        mb(trim, len, 0.07, 0.07, cx, deckH + 0.74, cz, front);
        mb(trim, len, 0.05, 0.05, cx, deckH + 0.12, cz, front);
      } else {
        mb(trim, 0.07, 0.07, len, cx, deckH + 0.74, cz, front);
        mb(trim, 0.05, 0.05, len, cx, deckH + 0.12, cz, front);
      }
    }
  } else {
    // No porch: a stoop.
    mb(stone, 0.8, 0.14, 1.5, 0.4, FLOOR - 0.07, doorZ, front);
  }
  // Flagstone path out to the yard.
  B.add(toon(0xcfcac0, { map: slabTex() }), metreBox(2.6, 0.04, 1.1), 3.0, FLOOR - 0.02, doorZ, {
    frame: front,
  });
}
