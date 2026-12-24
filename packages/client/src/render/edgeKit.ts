import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { SEA, seededRng } from '@ci/shared';
import { Batch, type Frame } from './batch';
import { signFaces, signTexture, stripeTexture } from './signKit';
import { addChainLink } from './streetKit';
import { toon, toonUnique } from './style';
import { litLevel, renderTime } from './timeOfDay';

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
type Edge = NonNullable<Level['edges']>[number];

export type EdgeView = {
  /** Blinks the crossing and barricade lights and sways the light on the water. `t` is seconds. */
  update(t: number): void;
};

const FACING: Record<'n' | 's' | 'e' | 'w', number> = { n: Math.PI, s: 0, e: -Math.PI / 2, w: Math.PI / 2 };

/** The top of the planks of the boardwalk and the pier: just over the ground, where feet are. */
const PLANKS = 0.012;
const WATER = { day: 0x2f6f7a, dusk: 0x3a4660, night: 0x0e1c2a };

/**
 * Why the town stops (render only): the harbor, the rail line, the ridge and the road-end
 * barricades. Collision for anything inside the bounds lives in the level's `solids`.
 */
export function buildEdges(level: Level, root: THREE.Object3D, into?: Batch): EdgeView {
  const edges = level.edges ?? [];
  // Drawn into the caller's batch when given (it flushes), else into our own.
  const b = into ?? new Batch();
  const rand = seededRng(`${level.id}:edges`);
  const lit = litLevel();
  const time = renderTime() ?? 'night';
  const roads = (level.surfaces ?? []).filter((s) => s.kind === 'road').map((s) => s.area);
  const bounds = level.bounds;

  const wood = toonUnique({ color: 0x8a6c4a, raw: true });
  const woodDark = toonUnique({ color: 0x4e3c28, raw: true });
  const white = toon(0xf4f1ea);
  const steel = toon(0x8f949c);
  const rust = toon(0x6a4a3a);
  const gravel = toon(0x5c574f);
  const sleeper = toon(0x4a3a2c);
  const concrete = toon(0x9a968e);
  const pine = [toon(0x1d3a26), toon(0x22422a), toon(0x1a3324)];
  const hill = toonUnique({ color: 0x1f3a1d, raw: true });
  const meadow = toonUnique({ color: 0x3c5a2c, raw: true });
  const stripes = toonUnique({ map: stripeTexture(0xe0782a, 0xf4f1ea, 6), color: 0xffffff, raw: true });
  const gateArm = toonUnique({ map: stripeTexture(0xc8352a, 0xf4f1ea, 10), color: 0xffffff, raw: true });
  const blinkers: { mat: THREE.MeshToonMaterial; phase: number; rate: number }[] = [];
  const blinkCache = new Map<string, THREE.MeshToonMaterial>();
  /** One material per colour and beat, so every light that blinks together is one draw. */
  const blinker = (color: number, phase: number, rate: number) => {
    const key = `${color}:${phase}:${rate}`;
    const had = blinkCache.get(key);
    if (had) return had;
    const mat = toonUnique({ color: 0x2a1a10, emissive: color, emissiveIntensity: 2, raw: true });
    blinkers.push({ mat, phase, rate });
    blinkCache.set(key, mat);
    return mat;
  };
  const pool = (color: number, opacity: number) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
  const lampPool = pool(0xffc78a, 0.32);
  const streaks = pool(0xffc070, 0.4);
  const extra: THREE.Mesh[] = [];
  const sign = (text: string, glow: number, w: number, h: number, f: Frame, x: number, y: number) => {
    const m = signFaces(
      0.12,
      h,
      w,
      new THREE.MeshBasicMaterial({ map: signTexture(text, glow, w / h), fog: true }),
      toon(0x1a1b22),
    );
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, w), m);
    const c = Math.cos(f.ry);
    const s = Math.sin(f.ry);
    mesh.position.set(f.x + x * c, f.y + y, f.z - x * s);
    mesh.rotation.y = f.ry;
    mesh.castShadow = true;
    extra.push(mesh);
  };
  const disc = (m: THREE.Material, x: number, z: number, r: number, y = 0.03) => {
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 18), m);
    d.rotation.x = -Math.PI / 2;
    d.position.set(x, y, z);
    d.renderOrder = 2;
    extra.push(d);
  };

  for (const e of edges) {
    const a = e.area;
    switch (e.kind) {
      case 'water':
        if (a) water(a);
        break;
      case 'rail':
        if (a) rail(a);
        break;
      case 'ridge':
        if (a) ridge(a);
        break;
      case 'hills':
        if (a) hills(a, e.facing ?? 'e');
        break;
      case 'boardwalk':
        if (a) boardwalk(a);
        break;
      case 'pier':
        if (a) pier(a);
        break;
      case 'barricade':
        if (e.at) barricade(e);
        break;
      case 'boat':
        if (e.at) boat(e);
        break;
      case 'wagon':
        if (a) wagon(a);
        break;
    }
  }

  function water(a: Rect) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(a.maxX - a.minX, a.maxZ - a.minZ),
      toonUnique({
        color: WATER[time],
        raw: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set((a.minX + a.maxX) / 2, SEA, (a.minZ + a.maxZ) / 2);
    m.receiveShadow = true;
    m.name = 'water';
    extra.push(m);
    // The bank down to it, all the way along the shore.
    b.box(concrete, 0.3, 1.6, a.maxZ - a.minZ, a.minX - 0.14, -0.82, (a.minZ + a.maxZ) / 2);
  }

  /** Gravel bed, sleepers and two rails; crossings where a road meets it, a fence on the town side. */
  function rail(a: Rect) {
    const alongZ = a.maxZ - a.minZ > a.maxX - a.minX;
    if (!alongZ) return;
    const cx = (a.minX + a.maxX) / 2;
    const crossings = roads.filter((r) => r.minX < a.maxX && r.maxX > a.minX);
    const onRoad = (z: number) => crossings.some((r) => z > r.minZ - 0.4 && z < r.maxZ + 0.4);
    // The bed, broken where roads cross it so the road stays flat.
    let z0 = a.minZ;
    const cuts = [...crossings].sort((p, q) => p.minZ - q.minZ);
    for (const r of [...cuts, { minZ: a.maxZ, maxZ: a.maxZ }]) {
      const z1 = Math.min(r.minZ, a.maxZ);
      if (z1 - z0 > 0.5) b.box(gravel, a.maxX - a.minX, 0.16, z1 - z0, cx, 0.08, (z0 + z1) / 2);
      z0 = Math.max(z0, r.maxZ);
    }
    for (let z = a.minZ + 0.35; z < a.maxZ; z += 0.7)
      if (!onRoad(z)) b.box(sleeper, 2.6, 0.1, 0.24, cx, 0.2, z);
    for (const dx of [-0.72, 0.72])
      b.box(steel, 0.08, 0.1, a.maxZ - a.minZ, cx + dx, 0.27, (a.minZ + a.maxZ) / 2);
    // Fence on the town side inside the bounds, open at each crossing.
    const fx = a.maxX;
    const runs: [number, number][] = [];
    let f0 = Math.max(a.minZ, bounds.minZ);
    for (const r of cuts) {
      const gap0 = r.minZ - 3;
      if (gap0 > f0) runs.push([f0, gap0]);
      f0 = Math.max(f0, r.maxZ + 3);
    }
    const top = Math.min(a.maxZ, bounds.maxZ);
    if (top > f0) runs.push([f0, top]);
    for (const [s, t] of runs) addChainLink(b, { x: fx, y: 0, z: 0, ry: 0 }, s, t);
    // Crossings: planks over the rails, crossbucks with red lights and the gate arms down.
    for (const r of crossings) {
      const mid = (r.minZ + r.maxZ) / 2;
      const w = r.maxZ - r.minZ;
      b.box(woodDark, 2.6, 0.04, w, cx, 0.02, mid);
      for (const side of [-1, 1]) {
        const pz = side < 0 ? r.minZ - 0.8 : r.maxZ + 0.8;
        const px = a.maxX + 1.2;
        b.box(white, 0.16, 3.6, 0.16, px, 1.8, pz);
        b.box(white, 0.08, 0.22, 1.6, px + 0.06, 3.3, pz, undefined, 0.7);
        b.box(white, 0.08, 0.22, 1.6, px + 0.06, 3.3, pz, undefined, -0.7);
        b.box(toon(0x1a1b22), 0.2, 0.36, 1.1, px, 2.55, pz);
        for (const [i, dz] of [-0.36, 0.36].entries())
          b.add(
            blinker(0xff2a1a, i * 0.5, 1.1),
            new THREE.SphereGeometry(0.13, 10, 8),
            px + 0.14,
            2.55,
            pz + dz,
          );
        // The arm across the lane that leaves town is down; the other one is stuck up, so there is
        // a gap a car could drive round through (and the man at the crossing won't).
        const len = w / 2 - 0.3;
        // A mesh of its own: on the call at the crossing one that moves takes its place.
        if (side < 0) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, len), gateArm);
          arm.name = 'laneArm';
          arm.position.set(px, 1.05, pz + len / 2 + 0.2);
          extra.push(arm);
        } else b.add(gateArm, new THREE.BoxGeometry(0.1, len, 0.12), px, 1.05 + len / 2, pz);
      }
    }
  }

  /** Rolling ground drawn over an area, `height` metres high at each point, in squares of about `cell` metres. */
  function land(a: Rect, cell: number, height: (x: number, z: number) => number, mat: THREE.Material = hill) {
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / cell), Math.ceil(d / cell)).rotateX(-Math.PI / 2);
    g.translate((a.minX + a.maxX) / 2, 0, (a.minZ + a.maxZ) / 2);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    extra.push(m);
  }

  /** Grassy hills with a few trees: flat at the edge facing the town, and where a road runs out into them. */
  function hills(a: Rect, facing: 'n' | 's' | 'e' | 'w') {
    const dice = seededRng(`${level.id}:hills:${a.minX}:${a.minZ}`);
    const along = facing === 'e' || facing === 'w';
    const [from, to, deep] = along ? [a.minZ, a.maxZ, a.maxX - a.minX] : [a.minX, a.maxX, a.maxZ - a.minZ];
    const ease = (v: number) => {
      const k = Math.min(1, Math.max(0, v));
      return k * k * (3 - 2 * k);
    };
    const into = (x: number, z: number) =>
      ({ e: a.maxX - x, w: x - a.minX, n: a.maxZ - z, s: z - a.minZ })[facing];
    const gaps = roads
      .filter((r) => r.minX < a.maxX && r.maxX > a.minX && r.minZ < a.maxZ && r.maxZ > a.minZ)
      .map((r) => (along ? [r.minZ, r.maxZ] : [r.minX, r.maxX]) as [number, number]);
    const height = (x: number, z: number) => {
      const i = into(x, z);
      const s = along ? z : x;
      const roll = 0.62 + 0.26 * Math.sin(s * 0.043 + 0.8) + 0.2 * Math.sin(s * 0.083 + i * 0.05 + 2);
      let y =
        deep * 0.19 * ease(i / (deep * 0.8)) * roll +
        1.6 * ease(i / 14) * (1 + Math.sin(s * 0.14 + i * 0.11));
      y *= ease((s - from) / 26) * ease((to - s) / 26);
      for (const [lo, hi] of gaps)
        y *= Math.max(ease(Math.max(lo - 2 - s, s - hi - 2) / 18), ease((i - 14) / 40));
      return y;
    };
    land(a, 5, height, meadow);
    for (let n = Math.round(((to - from) * deep) / 330); n > 0; n--) {
      const i = deep * (0.16 + 0.8 * dice());
      const s = from + (to - from) * dice();
      const [x, z] = along
        ? [facing === 'e' ? a.maxX - i : a.minX + i, s]
        : [s, facing === 'n' ? a.maxZ - i : a.minZ + i];
      const size = 0.9 + dice() * 0.7;
      const m = pine[Math.floor(dice() * pine.length)]!;
      const turn = dice() * 3;
      const y = height(x, z);
      if (gaps.some(([lo, hi]) => s > lo - 4 && s < hi + 4)) continue;
      b.add(sleeper, new THREE.CylinderGeometry(0.2 * size, 0.3 * size, 1.8 * size, 5), x, y + 0.7 * size, z);
      for (let k = 0; k < 3; k++)
        b.add(
          m,
          new THREE.ConeGeometry((2 - k * 0.5) * size, 2.4 * size, 6),
          x,
          y + (2 + k * 1.4) * size,
          z,
          { ry: turn + k },
        );
    }
  }

  /** A rising dark slope with rows of pines on it. */
  function ridge(a: Rect) {
    const north = a.minZ > 0;
    // Higher and lower along its length, with dips in the crest, so it reads as hills and not as a ramp.
    const height = (x: number, into: number) => {
      const swell = 0.9 + 0.4 * Math.sin(x * 0.041 + (north ? 0.6 : 2.1)) + 0.17 * Math.sin(x * 0.097 + 1.3);
      return Math.max(
        0,
        into * Math.tan(0.32) * swell + Math.sin(x * 0.16 + into * 0.3) * Math.min(0.7, into * 0.05),
      );
    };
    const foot = (z: number) => (north ? z - a.minZ : a.maxZ - z);
    land({ ...a, ...(north ? { maxZ: a.maxZ + 3 } : { minZ: a.minZ - 3 }) }, 6, (x, z) => height(x, foot(z)));
    const rail = edges.filter((e) => e.kind === 'rail' && e.area).map((e) => e.area!);
    for (let z = a.minZ + 5; z < a.maxZ; z += 3.6)
      for (let x = a.minX + rand() * 3; x < a.maxX; x += 3 + rand() * 2.2) {
        if (rail.some((r) => x > r.minX - 2 && x < r.maxX + 2)) continue;
        // Keep the road ends open for a few rows so the barricades read.
        if (z < a.minZ + 16 && roads.some((r) => x > r.minX - 3 && x < r.maxX + 3)) continue;
        const into = north ? z - a.minZ : a.maxZ - z;
        const y = height(x, into);
        const s = 0.85 + rand() * 0.55 + into * 0.03;
        const m = pine[Math.floor(rand() * pine.length)]!;
        b.add(sleeper, new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 1.6 * s, 5), x, y + 0.8 * s, z);
        for (let i = 0; i < 3; i++)
          b.add(m, new THREE.ConeGeometry((2 - i * 0.5) * s, 2.4 * s, 6), x, y + (2 + i * 1.4) * s, z, {
            ry: rand() * 3,
          });
      }
  }

  /** Planks, a white rail on the water side, globe lamps, benches and two coin telescopes. */
  function boardwalk(a: Rect) {
    const w = a.maxX - a.minX;
    const len = a.maxZ - a.minZ;
    const cz = (a.minZ + a.maxZ) / 2;
    // (The top of the planks is where people's feet are. It was 14 cm higher, and everybody stood sunk in it.)
    b.box(wood, w, 0.14, len, (a.minX + a.maxX) / 2, PLANKS - 0.07, cz);
    for (let z = a.minZ + 1.2; z < a.maxZ; z += 1.2)
      b.box(woodDark, w, 0.02, 0.05, (a.minX + a.maxX) / 2, PLANKS - 0.005, z);
    // The quay face down to the water.
    b.box(woodDark, 0.3, 1.6, len, a.maxX + 0.15, -0.8, cz);
    const piers = edges.filter((e) => e.kind === 'pier' && e.area).map((e) => e.area!);
    const gap = (z: number) => piers.some((p) => z > p.minZ - 0.2 && z < p.maxZ + 0.2);
    const rx = a.maxX - 0.1;
    for (let z = a.minZ; z <= a.maxZ; z += 2) if (!gap(z)) b.box(white, 0.12, 1.22, 0.12, rx, 0.61, z);
    let s0: number | null = null;
    for (let z = a.minZ; z <= a.maxZ + 0.01; z += 0.5) {
      const open = !gap(z) && z < a.maxZ;
      if (open && s0 === null) s0 = z;
      if ((!open || z >= a.maxZ) && s0 !== null) {
        const e = Math.min(z, a.maxZ);
        if (e - s0 > 0.4) for (const y of [1.18, 0.7]) b.box(white, 0.08, 0.08, e - s0, rx, y, (s0 + e) / 2);
        s0 = null;
      }
    }
    // Globe lamps every 25 m, with a fake pool on the planks and a streak on the water.
    for (let z = a.minZ + 12; z < a.maxZ; z += 25) {
      if (gap(z)) continue;
      const lx = a.minX + 0.6;
      b.box(toon(0x2a2d33), 0.12, 3.6, 0.12, lx, 1.8, z);
      b.add(
        toonUnique({ color: 0xfff0d8, emissive: 0xffd9a0, emissiveIntensity: 2.4 }),
        new THREE.SphereGeometry(0.32, 12, 10),
        lx,
        3.8,
        z,
      );
      disc(lampPool, lx + 1, z, 3.2, PLANKS + 0.015);
      const st = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 14), streaks);
      st.rotation.x = -Math.PI / 2;
      st.position.set(a.maxX + 8, SEA + 0.03, z);
      st.renderOrder = 2;
      extra.push(st);
    }
    // Benches facing the water every 20 m, and two coin telescopes.
    for (let z = a.minZ + 6; z < a.maxZ; z += 20) {
      if (gap(z)) continue;
      const f: Frame = { x: a.maxX - 1.4, y: PLANKS, z, ry: 0 };
      b.box(wood, 0.5, 0.06, 1.8, 0, 0.45, 0, f);
      b.box(wood, 0.06, 0.45, 1.8, -0.25, 0.72, 0, f);
      for (const dz of [-0.75, 0.75]) b.box(toon(0x2a2d33), 0.45, 0.45, 0.06, 0, 0.22, dz, f);
    }
    for (const z of [cz - len * 0.22, cz + len * 0.28]) {
      if (gap(z)) continue;
      const x = a.maxX - 0.8;
      b.box(toon(0x2a2d33), 0.14, 1.22, 0.14, x, 0.61, z);
      b.add(toon(0x2f7fd0), new THREE.CylinderGeometry(0.16, 0.13, 0.6, 10), x + 0.1, 1.35, z, {
        rz: Math.PI / 2,
      });
    }
  }

  /** A deck on posts out over the water, railed both sides. */
  function pier(a: Rect) {
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    const len = a.maxX - a.minX;
    b.box(wood, len, 0.14, a.maxZ - a.minZ, cx, PLANKS - 0.07, cz);
    for (let x = a.minX + 0.6; x < a.maxX; x += 1.2)
      b.box(woodDark, 0.05, 0.02, a.maxZ - a.minZ, x, PLANKS - 0.005, cz);
    for (let x = a.minX + 2; x <= a.maxX; x += 3)
      for (const z of [a.minZ + 0.2, a.maxZ - 0.2]) {
        b.add(woodDark, new THREE.CylinderGeometry(0.14, 0.14, 1.9, 7), x, -0.8, z);
        b.box(white, 0.1, 1.22, 0.1, x, 0.61, z);
      }
    for (const z of [a.minZ + 0.2, a.maxZ - 0.2])
      for (const y of [1.18, 0.7]) b.box(white, len, 0.07, 0.07, cx, y, z);
    // A lamp at the end.
    b.box(toon(0x2a2d33), 0.12, 3.4, 0.12, a.maxX - 0.6, 1.7, a.maxZ - 0.4);
    b.add(
      toonUnique({ color: 0xfff0d8, emissive: 0xffd9a0, emissiveIntensity: 2.4 }),
      new THREE.SphereGeometry(0.3, 12, 10),
      a.maxX - 0.6,
      3.6,
      a.maxZ - 0.4,
    );
    disc(lampPool, a.maxX - 1.4, cz, 2.6, PLANKS + 0.015);
  }

  function barricade(e: Edge) {
    const at = e.at!;
    const f: Frame = { x: at.x, y: 0, z: at.z, ry: FACING[e.facing ?? 's'] };
    const style = e.style ?? 'closed';
    if (style === 'blocks') {
      // Concrete jersey blocks across the road and a mattress someone dumped.
      for (const dx of [-3.3, -1.1, 1.1, 3.3]) {
        b.box(concrete, 2, 0.5, 0.7, dx, 0.25, 0, f);
        b.box(concrete, 2, 0.4, 0.35, dx, 0.7, 0, f);
      }
      b.add(
        toonUnique({ map: stripeTexture(0xd8d0c0, 0xa8b8c8, 8), color: 0xffffff, raw: true }),
        new THREE.BoxGeometry(1.5, 0.22, 2),
        1.6,
        0.13,
        -1.6,
        {
          frame: f,
          rx: 0.04,
          ry: 0.4,
        },
      );
      return;
    }
    // Two sawhorses with striped boards, amber blinkers, and a board saying why.
    for (const dx of [-2.2, 2.2]) {
      for (const y of [0.55, 1.05])
        b.add(stripes, new THREE.BoxGeometry(3.2, 0.26, 0.06), dx, y, 0, { frame: f });
      for (const ex of [-1.4, 1.4]) {
        b.box(white, 0.08, 1.2, 0.08, dx + ex, 0.6, 0.25, f);
        b.box(white, 0.08, 1.2, 0.08, dx + ex, 0.6, -0.25, f);
      }
      b.add(
        blinker(0xffa020, dx > 0 ? 0.5 : 0, 0.8),
        new THREE.SphereGeometry(0.12, 10, 8),
        dx - 1.3,
        1.35,
        0,
        { frame: f },
      );
    }
    if (e.text) {
      for (const ex of [-1.6, 1.6]) b.box(toon(0x2a2d33), 0.1, 2.6, 0.1, ex, 1.3, -0.6, f);
      sign(e.text, 0xffb040, 3.8, 0.9, { ...f, ry: f.ry + Math.PI / 2 }, 0.6, 2.2);
    }
    if (style === 'gravel')
      b.add(gravel, new THREE.ConeGeometry(2.4, 1.4, 7), 1.2, 0.7, 3.5, { frame: f, ry: 0.3 });
  }

  /** A parked freight wagon on the rails, long side along z. */
  function wagon(a: Rect) {
    const cx = (a.minX + a.maxX) / 2;
    const cz = (a.minZ + a.maxZ) / 2;
    const w = a.maxX - a.minX;
    const len = a.maxZ - a.minZ;
    const body = toon(rand() < 0.5 ? 0x7a3a2a : 0x2f5a6a);
    b.box(body, w, 2.9, len, cx, 2.35, cz);
    for (let z = a.minZ + 1; z < a.maxZ; z += 1.4) b.box(rust, w + 0.04, 2.7, 0.08, cx, 2.35, z);
    b.box(toon(0x1e1f24), w * 0.9, 0.35, len - 1, cx, 0.7, cz);
    for (const z of [a.minZ + 1.6, a.maxZ - 1.6])
      for (const dz of [-0.6, 0.6])
        for (const dx of [-0.72, 0.72])
          b.add(toon(0x1e1f24), new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12), cx + dx, 0.62, z + dz, {
            rz: Math.PI / 2,
          });
    // A sliding door on each side.
    for (const side of [-1, 1]) b.box(rust, 0.06, 2.4, 3, cx + side * (w / 2 + 0.03), 2.2, cz);
  }

  function boat(e: Edge) {
    const at = e.at!;
    const f: Frame = { x: at.x, y: SEA, z: at.z, ry: FACING[e.facing ?? 'e'] };
    const style = e.style ?? 'row';
    if (style === 'fishing') {
      b.box(toon(0xc8352a), 2.4, 1, 6.5, 0, 0.1, 0, f);
      const bow = new THREE.Shape([
        new THREE.Vector2(-1.2, 0),
        new THREE.Vector2(1.2, 0),
        new THREE.Vector2(0, 1.6),
      ]);
      const wedge = new THREE.ExtrudeGeometry(bow, { depth: 1, bevelEnabled: false }).rotateX(Math.PI / 2);
      b.add(toon(0xc8352a), wedge, 0, 0.6, 3.25, { frame: f });
      b.box(white, 1.8, 1.4, 2, 0, 1.3, -0.8, f);
      b.box(toon(0x2a3a4a), 1.82, 0.4, 1.4, 0, 1.6, -0.4, f);
      b.box(steel, 0.08, 3.2, 0.08, 0, 2.2, 1.6, f);
    } else if (style === 'sunk') {
      b.add(toon(0xf4f1ea), new THREE.BoxGeometry(1.8, 0.8, 5), 0, -0.05, 0, {
        frame: f,
        rx: -0.25,
        rz: 0.2,
      });
      b.add(toon(0x2f7fd0), new THREE.BoxGeometry(1.82, 0.2, 5.02), 0, 0.2, 0, {
        frame: f,
        rx: -0.25,
        rz: 0.2,
      });
      b.box(steel, 0.06, 1.4, 0.06, 0.4, 1, -1.2, f);
      sign('FOR SALE', 0xffe080, 1.2, 0.5, { ...f, ry: f.ry + Math.PI / 2 }, 1.2, 1.6);
    } else {
      b.box(toon(0x2f7fd0), 1.2, 0.45, 3.2, 0, 0.12, 0, f);
      b.box(wood, 1.1, 0.06, 0.25, 0, 0.32, 0.3, f);
      b.add(wood, new THREE.BoxGeometry(0.06, 0.06, 2.4), 0.9, 0.36, 0, { frame: f, ry: 0.3 });
    }
  }

  if (!into) b.flush(root, true);
  for (const m of extra) root.add(m);
  return {
    update(t) {
      const k = 0.8 + 2.2 * lit;
      for (const { mat, phase, rate } of blinkers)
        mat.emissiveIntensity = ((t * rate + phase) % 1 < 0.5 ? 1 : 0.04) * k;
      streaks.opacity = 0.4 * lit * (0.75 + 0.25 * Math.sin(t * 0.9));
    },
  };
}
