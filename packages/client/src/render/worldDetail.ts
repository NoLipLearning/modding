import { addTownStreets } from './townStreets';
import { serviceAprons } from '@ci/shared';
import * as THREE from 'three';
import { litLevel } from './timeOfDay';
import { setFlat, toon, toonUnique } from './style';
import { Batch, BUILT_UP, type Frame } from './batch';
import { addHouse } from './houseKit';
import { KERB } from './groundKit';
import { kerbAt } from './terrain';
import { BUSH, Scatter, addBin, addChainLink, addMailbox, addPlanter } from './streetKit';
import { slabTex } from './worldTex';
import { itemParts, type ItemKind } from './itemModels';
import { glueLitter } from './streetProps';
import { metreBox } from './batch';
import { levelGeometry, seededRng, type Level } from '@ci/shared';
import { std } from './materials';

/**
 * Night-time dressing for a level: street furniture and yard props (from `decorateLevel`'s
 * `decor` props), window and porch-light variety on houses, curbs, and wear on the ground
 * (cracks, patches, oil, puddles, leaves, litter). Everything repeated is merged by material, so
 * the whole pass is a couple of dozen draw calls.
 */
export type WorldDetail = {
  /** Flickers porch lights and TV windows. `t` is mission time in seconds. */
  update(t: number): void;
};

/** The windows in the front wall of a walk-in house, from its middle: where, and how big. */
export function frontWindows(level: Level, at: { x: number; z: number }, w: number, d: number) {
  return levelGeometry(level)
    .glass.filter(
      (g) =>
        g.half.x < 0.02 && Math.abs(g.center.x - at.x - w / 2) < 0.4 && Math.abs(g.center.z - at.z) < d / 2,
    )
    .map((g) => ({ wz: g.center.z - at.z, wy: g.center.y, wide: g.half.z * 2, high: g.half.y * 2 }));
}

const canvasTex = (w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const blob = (rgb: string, soft: boolean) =>
  canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(soft ? 0.25 : 0.7, `rgba(${rgb},${soft ? 0.5 : 0.9})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });

function crackTex(): THREE.CanvasTexture {
  const r = seededRng('cracks');
  return canvasTex(256, 256, (x) => {
    x.strokeStyle = 'rgba(4,4,6,.85)';
    x.lineCap = 'round';
    const branch = (px: number, py: number, ang: number, n: number, w: number) => {
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(px, py);
      for (let i = 0; i < n; i++) {
        ang += (r() - 0.5) * 1.1;
        px += Math.cos(ang) * (12 + r() * 16);
        py += Math.sin(ang) * (12 + r() * 16);
        x.lineTo(px, py);
        if (r() < 0.22 && n > 3) branch(px, py, ang + (r() - 0.5) * 2, n - 3, w * 0.6);
      }
      x.stroke();
    };
    branch(20, 128, 0, 10, 2.4);
    branch(236, 100, Math.PI, 6, 1.6);
  });
}

function signTex(text: string, bg: string, fg: string, w = 256, h = 64, octagon = false) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = fg;
    x.lineWidth = 4;
    if (octagon) {
      x.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) * Math.PI) / 4;
        x.lineTo(w / 2 + Math.cos(a) * w * 0.45, h / 2 + Math.sin(a) * h * 0.45);
      }
      x.closePath();
      x.lineWidth = 5;
      x.stroke();
    } else x.strokeRect(3, 3, w - 6, h - 6);
    x.fillStyle = fg;
    x.font = `bold ${octagon ? 40 : 34}px sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 2);
  });
}

const hash = (a: number, b: number, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export function buildWorldDetail(
  level: Level,
  root: THREE.Object3D,
  maxAniso: number,
  into?: Batch,
): WorldDetail {
  const out = new THREE.Group();
  out.name = 'worldDetail';
  root.add(out);
  // Solid pieces join the caller's batch when given (it flushes), so shared materials draw once.
  const solid = into ?? new Batch();
  const scatter = new Scatter();
  const decals = new Batch();
  const glows = new Batch();
  const rand = seededRng(`${level.id}:detail`);

  const metal = std(0x3d4046, 0.55, 0.6);
  const wood = std(0x3b2d20, 0.9);
  const flickerMats: THREE.MeshToonMaterial[] = [];
  const flickerGlow: THREE.MeshBasicMaterial[] = [];

  // --- Materials shared by the whole pass --------------------------------------------------
  const cache = new Map<string, THREE.MeshToonMaterial>();
  /** One material per look, so repeated props merge into a single draw call. */
  const M = (c: number, rough = 0.7, metal = 0) => {
    const key = `${c}:${rough}:${metal}`;
    let v = cache.get(key);
    if (!v) cache.set(key, (v = std(c, rough, metal)));
    return v;
  };
  const hedgeMat = std(0x17301a, 1);
  const nameMats = new Map<string, THREE.MeshToonMaterial>();
  const plate = (key: string, text: string, bg: string, fg: string, w = 256, h = 64, oct = false) => {
    let m = nameMats.get(key);
    if (!m) nameMats.set(key, (m = toonUnique({ map: signTex(text, bg, fg, w, h, oct), roughness: 0.5 })));
    return m;
  };
  if (level.id === 'neighborhood') addTownStreets(solid, plate);
  const stopMat = plate('stop', 'STOP', '#a31616', '#f2efe8', 128, 128, true);
  const glowTex = blob('255,190,110', true);
  const glowOn = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowFlick = glowOn.clone();
  flickerGlow.push(glowFlick);
  const bulbOn = toonUnique({
    color: 0x222018,
    emissive: 0xffc27a,
    emissiveIntensity: 3.2,
  });
  const bulbFlick = bulbOn.clone();
  setFlat(bulbFlick, true);
  const bulbOff = std(0x2a2a28, 0.6);
  flickerMats.push(bulbFlick);

  // --- Decor props: furniture, yards ---------------------------------------------------------
  const poles = new Map<string, { i: number; f: Frame }[]>();
  for (const p of level.props) {
    if (p.kind !== 'decor') continue;
    const prm = (p.params ?? {}) as Record<string, unknown>;
    const f: Frame = { x: p.pos.x, y: 0, z: p.pos.z, ry: p.rotY ?? 0 };
    switch (prm.type) {
      case 'bin':
        addBin(solid, f, Number(prm.color), !!prm.recycle);
        break;
      case 'mailbox':
        addMailbox(solid, f, Number(prm.color));
        break;
      // (Hydrants can be driven into: `messView.ts` draws them.)
      case 'pole': {
        solid.add(wood, new THREE.CylinderGeometry(0.11, 0.15, 8.6, 8), 0, 4.3, 0, { frame: f });
        solid.box(wood, 2.0, 0.11, 0.11, 0, 8.1, 0, f);
        solid.box(wood, 1.2, 0.09, 0.09, 0, 7.0, 0, f);
        for (const sx of [-0.8, 0, 0.8]) solid.box(metal, 0.07, 0.14, 0.07, sx, 8.22, 0, f);
        if (hash(p.pos.x, p.pos.z, 2) < 0.4)
          solid.add(metal, new THREE.CylinderGeometry(0.28, 0.28, 0.7, 10), 0.35, 7.4, 0, { frame: f });
        const line = String(prm.line);
        const arr = poles.get(line) ?? [];
        arr.push({ i: Number(prm.i), f });
        poles.set(line, arr);
        break;
      }
      case 'sign': {
        solid.add(metal, new THREE.CylinderGeometry(0.035, 0.035, 2.8, 6), 0, 1.4, 0, { frame: f });
        const kind = prm.sign;
        if (kind === 'stop') {
          // Turned by where its corners start, not by turning it: that turns the word too.
          const geo = new THREE.CircleGeometry(0.4, 8, Math.PI / 8);
          solid.add(stopMat, geo, 0, 2.35, 0.06, { frame: f });
          solid.add(
            metal,
            new THREE.CircleGeometry(0.4, 8).rotateZ(Math.PI / 8).rotateY(Math.PI),
            0,
            2.35,
            0.055,
            { frame: f },
          );
        } else if (kind === 'bus') {
          const m = plate('bus', 'BUS', '#1b4f9a', '#f2efe8', 128, 128);
          solid.add(m, new THREE.PlaneGeometry(0.5, 0.5), 0, 2.4, 0.05, { frame: f });
          solid.add(m, new THREE.PlaneGeometry(0.5, 0.5), 0, 2.4, -0.05, { frame: f, ry: Math.PI });
        } else {
          const names = prm.names as string[];
          names.forEach((n, k) => {
            const m = plate(n, n.toUpperCase(), '#1f5a3a', '#eceae0');
            const ry = k * (Math.PI / 2);
            solid.add(m, new THREE.PlaneGeometry(1.0, 0.25), 0, 2.62 - k * 0.3, 0.045, { frame: f, ry });
            solid.add(m, new THREE.PlaneGeometry(1.0, 0.25), 0, 2.62 - k * 0.3, -0.045, {
              frame: f,
              ry: ry + Math.PI,
            });
          });
        }
        break;
      }
      case 'bench': {
        for (let k = 0; k < 3; k++) solid.box(wood, 1.8, 0.04, 0.12, 0, 0.45, -0.12 + k * 0.14, f);
        for (let k = 0; k < 3; k++) solid.box(wood, 1.8, 0.1, 0.03, 0, 0.62 + k * 0.14, -0.26, f);
        for (const sx of [-0.8, 0.8]) {
          solid.box(metal, 0.05, 0.45, 0.5, sx, 0.22, 0, f);
          solid.box(metal, 0.05, 0.5, 0.05, sx, 0.7, -0.26, f);
        }
        break;
      }
      case 'hedge': {
        const len = Number(prm.len);
        if (prm.style === 'picket') {
          const k = hash(p.pos.x, p.pos.z, 5);
          if (k < 0.35) addChainLink(solid, f, -len / 2, len / 2);
          else scatter.fence(f, -len / 2, len / 2, k < 0.7 ? 0xe8e4d8 : 0xb8c8d8, solid);
        } else {
          solid.box(hedgeMat, 0.6, 0.8, len, 0, 0.4, 0, f);
          solid.add(hedgeMat, new THREE.BoxGeometry(0.46, 0.3, len * 0.96), 0, 0.92, 0, { frame: f, rz: 0 });
          for (let z = -len / 2 + 0.5; z < len / 2 - 0.2; z += 0.9)
            solid.add(hedgeMat, new THREE.IcosahedronGeometry(0.34, 0), 0, 1.02, z, { frame: f });
        }
        break;
      }
      case 'planter':
        addPlanter(solid, f, hash(p.pos.x, p.pos.z, 3));
        break;
      case 'bike': {
        const tyre = M(0x0d0d0f, 0.9);
        for (const sx of [-0.42, 0.42])
          solid.add(tyre, new THREE.TorusGeometry(0.22, 0.02, 5, 14), sx, 0.04, 0, {
            frame: f,
            rx: Math.PI / 2,
          });
        const paint = M(Number(prm.color), 0.5, 0.3);
        solid.box(paint, 0.85, 0.035, 0.035, 0, 0.1, 0, f);
        solid.box(paint, 0.03, 0.03, 0.4, 0.44, 0.13, 0, f);
        solid.box(M(0x111111, 0.8), 0.14, 0.03, 0.08, -0.3, 0.14, 0, f);
        break;
      }
    }
  }
  // Sagging wires between neighbouring poles: three on the crossarm, one telephone line below.
  const wirePts: number[] = [];
  const toWorld = (f: Frame, lx: number, y: number) =>
    new THREE.Vector3(f.x + lx * Math.cos(f.ry), y, f.z - lx * Math.sin(f.ry));
  for (const list of poles.values()) {
    list.sort((a, b) => a.i - b.i);
    for (let k = 0; k + 1 < list.length; k++) {
      const a = list[k]!;
      const b = list[k + 1]!;
      if (Math.hypot(a.f.x - b.f.x, a.f.z - b.f.z) > 55) continue;
      for (const [lx, y, sag] of [
        [-0.8, 8.22, 0.7],
        [0, 8.22, 0.8],
        [0.8, 8.22, 0.7],
        [0.5, 7.05, 1.0],
      ] as const) {
        const p0 = toWorld(a.f, lx, y);
        const p1 = toWorld(b.f, lx, y);
        let prev = p0;
        for (let s = 1; s <= 8; s++) {
          const u = s / 8;
          const q = p0.clone().lerp(p1, u);
          q.y -= sag * 4 * u * (1 - u);
          wirePts.push(prev.x, prev.y, prev.z, q.x, q.y, q.z);
          prev = q;
        }
      }
    }
  }
  if (wirePts.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
    out.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x050507 })));
  }

  // --- Houses: window frames, blinds and curtains, lit / dark / TV windows, porch light ------
  const blindTex = canvasTex(16, 32, (x) => {
    x.clearRect(0, 0, 16, 32);
    x.fillStyle = '#cbbd9c';
    for (let y = 0; y < 32; y += 4) x.fillRect(0, y, 16, 3);
  });
  const blindMat = toonUnique({
    map: blindTex,
    alphaTest: 0.5,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const curtainMats = [std(0x6b3a3a, 1), std(0x3a4f6b, 1), std(0x7a7048, 1)];
  const darkGlass = toonUnique({
    color: 0x080b10,
    raw: true,
    // Not mirror-like: the light bar's red and blue used to flash off every dark pane on the street.
    roughness: 0.6,
    metalness: 0.1,
    emissive: 0x05080c,
    emissiveIntensity: 0.6,
  });
  const trim = std(0x1d1a17, 0.9);
  const warmWin = toonUnique({
    color: 0x111111,
    emissive: 0xffc27a,
    emissiveIntensity: 2,
  });
  const tvWin = toonUnique({ color: 0x111111, emissive: 0x6a99ff, emissiveIntensity: 2 });
  flickerMats.push(tvWin);
  const houseCtx = {
    solid,
    glows,
    glass: { warm: warmWin, tv: tvWin, dark: darkGlass },
    blind: blindMat,
    curtains: curtainMats,
    bulb: { on: bulbOn, flick: bulbFlick, off: bulbOff },
    glow: { on: glowOn, flick: glowFlick },
  };
  const slab = toon(0xb4b2ac, { map: slabTex() });
  /** Foundation bushes beside the porch and a driveway slab under the parked car. */
  const yardDressing = (hx0: number, hz0: number, w: number, d: number) => {
    const fx = hx0 + w / 2;
    for (let z = -d / 2 + 0.9; z < d / 2 - 0.5; z += 1.25 + hash(hx0, z) * 0.5) {
      if (z > -2.7 && z < 0.8) continue;
      scatter.bush(
        fx + 0.6,
        hz0 + z,
        0.8 + hash(z, hx0) * 0.5,
        BUSH[Math.floor(hash(hx0, hz0, z) * BUSH.length)]!,
      );
    }
    const car = level.props.find(
      (c) =>
        c.kind === 'car' && Math.abs(c.pos.x - (fx + 3.3)) < 0.1 && Math.abs(c.pos.z - (hz0 + 3.2)) < 0.1,
    );
    if (car) solid.add(slab, metreBox(2.9, 0.03, 6.8), car.pos.x, 0.016, car.pos.z);
  };
  for (const p of level.props) {
    if (p.kind !== 'house') continue;
    const prm = (p.params ?? {}) as {
      w: number;
      d: number;
      windows: [number, number, number, boolean][];
      inside?: boolean;
      open?: boolean;
      look?: 'nice' | 'rough';
    };
    if (!prm.inside && p.rotY) {
      // A house turned to face its street: built at the origin, then turned and moved into place.
      const own = { ...houseCtx, solid: new Batch(), glows: new Batch() };
      addHouse(own, {
        x: 0,
        y: 0,
        z: 0,
        w: prm.w,
        d: prm.d,
        windows: prm.windows,
        seed: p.pos,
        look: prm.look,
        open: prm.open,
      });
      const m = new THREE.Matrix4().makeRotationY(p.rotY).setPosition(p.pos.x, p.pos.y, p.pos.z);
      own.solid.moveInto(solid, m);
      own.glows.moveInto(glows, m);
      continue;
    }
    if (!prm.inside) {
      addHouse(houseCtx, {
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        w: prm.w,
        d: prm.d,
        windows: prm.windows,
        look: prm.look,
        open: prm.open,
      });
      yardDressing(p.pos.x, p.pos.z, prm.w, prm.d);
      continue;
    }
    const f: Frame = { x: p.pos.x, y: p.pos.y, z: p.pos.z, ry: 0 };
    const fx = prm.w / 2;
    // Round the holes that are really in the front wall: frames at fixed spots hung beside them.
    for (const [idx, w] of frontWindows(level, p.pos, prm.w, prm.d).entries()) {
      const frameDepth = fx + 0.035;
      const { wz, wy, wide, high } = w;
      for (const sz of [-1, 1])
        solid.box(trim, 0.05, high + 0.08, 0.07, frameDepth, wy, wz + (sz * wide) / 2, f);
      for (const sy of [-1, 1])
        solid.box(trim, 0.05, 0.07, wide + 0.07, frameDepth, wy + (sy * high) / 2, wz, f);
      const dressing = hash(p.pos.x, p.pos.z, idx + 9);
      if (dressing < 0.4) {
        // Blind pulled part-way down.
        const drop = high * (0.35 + hash(p.pos.z, p.pos.x, idx) * 0.5);
        solid.add(blindMat, new THREE.PlaneGeometry(wide, drop), fx + 0.03, wy + high / 2 - drop / 2, wz, {
          frame: f,
          ry: Math.PI / 2,
        });
      } else if (dressing < 0.75) {
        const cm = curtainMats[Math.floor(hash(idx, p.pos.x) * curtainMats.length)]!;
        const cloth = wide * 0.27;
        for (const sz of [-1, 1])
          solid.box(cm, 0.03, high, cloth, fx + 0.03, wy, wz + (sz * (wide - cloth)) / 2, f);
      }
    }
    // Door step and porch light over the door (z = -1): on, flickering, or dead.
    const doorZ = -1;
    solid.box(M(0x555552, 0.9), 0.5, 0.12, 1.4, fx + 0.25, -0.045, doorZ, f);
    const state = hash(p.pos.x, p.pos.z, 77);
    const bulb = state < 0.55 ? bulbOn : state < 0.75 ? bulbFlick : bulbOff;
    solid.box(bulb, 0.12, 0.16, 0.12, fx + 0.1, 2.45, doorZ, f);
    if (bulb !== bulbOff) {
      const gm = bulb === bulbOn ? glowOn : glowFlick;
      glows.add(gm, new THREE.PlaneGeometry(2.8, 2.8), fx + 0.04, 2.2, doorZ, { frame: f, ry: Math.PI / 2 });
      glows.add(gm, new THREE.PlaneGeometry(4.2, 3.4), fx + 1.9, 0.03, doorZ, { frame: f, rx: -Math.PI / 2 });
    }
  }

  // --- Ground wear ---------------------------------------------------------------------------
  const surfaces = level.surfaces ?? [];
  const roads = surfaces.filter((s) => s.kind === 'road').map((s) => s.area);
  const strips = surfaces.filter((s) => s.kind === 'concrete' || s.kind === 'gravel').map((s) => s.area);
  const curb = std(0x6d6d6a, 0.9);
  const flat = (mat: THREE.Material, w: number, d: number, x: number, z: number, ry: number, y = 0.013) =>
    decals.add(mat, new THREE.PlaneGeometry(w, d), x, y, z, { rx: -Math.PI / 2, ry });
  const cracks = toonUnique({
    map: crackTex(),
    transparent: true,
    roughness: 1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const patch = toonUnique({
    color: 0x0c0c0e,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const oil = toonUnique({
    map: blob('3,3,6', true),
    raw: true,
    transparent: true,
    opacity: 0.18,
    roughness: 0.25,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const puddle = toonUnique({
    map: blob('14,22,34', false),
    raw: true,
    transparent: true,
    opacity: 0.25,
    roughness: 0.03,
    metalness: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  for (const a of roads) {
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const alongZ = d >= w;
    const len = Math.max(w, d);
    const wide = Math.min(w, d);
    const spot = (edge = false) => {
      const t = (alongZ ? a.minZ : a.minX) + rand() * len;
      // Puddles and oil collect along the gutters; cracks and patches are anywhere.
      const s = edge
        ? (rand() < 0.5 ? -1 : 1) * (wide / 2 - 0.4 - rand() * 1.2)
        : (rand() - 0.5) * wide * 0.92;
      const c = (alongZ ? (a.minX + a.maxX) / 2 : (a.minZ + a.maxZ) / 2) + s;
      return alongZ ? { x: c, z: t } : { x: t, z: c };
    };
    const n = (per: number) => Math.round(len / per);
    for (let i = 0; i < n(7); i++) {
      const p = spot();
      flat(cracks, 2.6, 2.6, p.x, p.z, rand() * Math.PI * 2);
    }
    for (let i = 0; i < n(18); i++) {
      const p = spot();
      flat(patch, 0.7 + rand() * 1.6, 0.6 + rand() * 1.2, p.x, p.z, alongZ ? 0 : Math.PI / 2, 0.011);
    }
    for (let i = 0; i < n(14); i++) {
      const p = spot();
      const r = 0.5 + rand() * 0.7;
      flat(oil, r * 1.4, r * 0.45, p.x, p.z, rand() * 3);
    }
    for (let i = 0; i < n(16); i++) {
      const p = spot(true);
      const r = 0.8 + rand() * 1.6;
      flat(puddle, r * 1.5, r, p.x, p.z, rand() * 3, 0.0145);
    }
  }
  // Curbs along every sidewalk that meets a road, broken at the cross streets.
  const curbH = KERB;
  const bays = serviceAprons(level);
  for (const a of strips) {
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const alongZ = d >= w;
    if (Math.max(w, d) < 30) continue;
    for (const r of roads) {
      const side = alongZ
        ? Math.abs(r.maxX - a.minX) < 0.3
          ? -1
          : Math.abs(r.minX - a.maxX) < 0.3
            ? 1
            : 0
        : Math.abs(r.maxZ - a.minZ) < 0.3
          ? -1
          : Math.abs(r.minZ - a.maxZ) < 0.3
            ? 1
            : 0;
      if (!side) continue;
      const lo = alongZ ? a.minZ : a.minX;
      const hi = alongZ ? a.maxZ : a.maxX;
      const cuts = roads
        .filter(
          (c) =>
            c !== r && (alongZ ? c.maxX > a.minX && c.minX < a.maxX : c.maxZ > a.minZ && c.minZ < a.maxZ),
        )
        .map((c) => (alongZ ? [c.minZ, c.maxZ] : [c.minX, c.maxX]) as [number, number])
        .concat(
          alongZ && side === 1
            ? bays.filter((b) => b.maxX === r.minX).map((b) => [b.minZ, b.maxZ] as [number, number])
            : [],
        )
        .sort((p, q) => p[0] - q[0]);
      let cur = lo;
      const emit = (from: number, to: number) => {
        if (to - from < 0.5) return;
        const edge = alongZ ? (side < 0 ? a.minX : a.maxX) : side < 0 ? a.minZ : a.maxZ;
        const c = edge - side * 0.1;
        const mid = (from + to) / 2;
        kerbAt(alongZ ? c : mid, alongZ ? mid : c, alongZ ? 0.2 : to - from, alongZ ? to - from : 0.2);
        if (alongZ) solid.box(curb, 0.2, curbH, to - from, c, curbH / 2, (from + to) / 2);
        else solid.box(curb, to - from, curbH, 0.2, (from + to) / 2, curbH / 2, c);
      };
      for (const [c0, c1] of cuts) {
        emit(cur, Math.min(c0, hi));
        cur = Math.max(cur, c1);
      }
      emit(cur, hi);
    }
  }
  // Things people left on the sidewalk: bottles and cans mostly, now and then a wallet, a baggie or a lost phone.
  const things: ItemKind[] = [
    'bottle',
    'bottle',
    'can',
    'can',
    'can',
    'bottle',
    'baggie',
    'wallet',
    'licence',
    'phone',
  ];
  const dropped: { mat: THREE.Material; geo: THREE.BufferGeometry }[] = [];
  for (const a of strips) {
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const n = Math.min(24, Math.round((w * d) / 45));
    for (let i = 0; i < n; i++) {
      const k = things[Math.floor(rand() * things.length)]!;
      const x = a.minX + 0.3 + rand() * Math.max(0.1, w - 0.6);
      const z = a.minZ + 0.3 + rand() * Math.max(0.1, d - 0.6);
      const ry = rand() * Math.PI * 2;
      const tip = (k === 'bottle' || k === 'can') && rand() < 0.5;
      const put = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(0, ry, tip ? Math.PI / 2 : 0, 'YXZ'))
        .setPosition(x, tip ? 0.034 : 0.012, z);
      for (const part of itemParts(k)) dropped.push({ mat: part.mat, geo: part.geo.applyMatrix4(put) });
    }
  }
  glueLitter(dropped, out);
  // Leaves and litter: one instanced quad mesh scattered over sidewalks and gutters.
  const spots: { x: number; z: number; kind: number }[] = [];
  for (const a of strips) {
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const n = Math.min(500, Math.round((w * d) / 3.5));
    for (let i = 0; i < n; i++)
      spots.push({ x: a.minX + rand() * w, z: a.minZ + rand() * d, kind: rand() < 0.88 ? 0 : 1 });
  }
  if (spots.length) {
    const inst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      toonUnique({ roughness: 1, side: THREE.DoubleSide }),
      spots.length,
    );
    const leafCols = [0x4a3418, 0x6b4318, 0x3a2a14, 0x55511c, 0x2d3a18];
    const litterCols = [0xb8b4a8, 0x8a2a24, 0x2a4a7a, 0x9a9a92];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    spots.forEach((s, i) => {
      const lit = s.kind === 1;
      const size = lit ? 0.1 + rand() * 0.12 : 0.1 + rand() * 0.08;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2);
      m.compose(
        new THREE.Vector3(s.x, 0.016, s.z),
        q,
        new THREE.Vector3(size * (lit ? 1.2 : 1), 1, size * (lit ? 0.8 : 0.65)),
      );
      inst.setMatrixAt(i, m);
      const cs = lit ? litterCols : leafCols;
      inst.setColorAt(i, col.setHex(cs[Math.floor(rand() * cs.length)]!));
    });
    inst.receiveShadow = true;
    out.add(inst);
  }

  scatter.flush(out);
  if (!into) solid.flush(out, true, BUILT_UP);
  decals.flush(out, false);
  glows.flush(out, false);
  for (const o of out.children)
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial) o.renderOrder = 2;
  void maxAniso;

  const lit = litLevel();
  // Porch lamps that don't flicker are off by day too (they glared at two in the afternoon).
  bulbOn.emissiveIntensity *= lit;
  glowOn.opacity *= lit;
  return {
    update(t) {
      const on = (Math.sin(t * 31) * Math.sin(t * 7.3) > -0.25 ? 1 : 0.08) * lit;
      // A TV behind a window: a soft glow that drifts and now and then steps as the picture cuts.
      // It used to swing from nearly black to full several times a second, every TV window in town
      // at once, which read as the patrol car's lights glitching the houses (playtest, Dec 7).
      const cut = Math.sin(Math.floor(t * 0.9) * 12.9898) * 43758.5453;
      const tv =
        1.55 + Math.sin(t * 1.7) * 0.2 + Math.sin(t * 4.3) * 0.1 + (cut - Math.floor(cut) - 0.5) * 0.35;
      for (const m of flickerMats) m.emissiveIntensity = m.emissive.b > 0.8 ? tv * lit : 3.2 * on;
      for (const m of flickerGlow) m.opacity = 0.38 * on;
    },
  };
}
