import * as THREE from 'three';
import { heightAt, seededRng, type Level } from '@ci/shared';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, quadGeo, type Frame } from './batch';
import { STYLE_LIGHT, capAlbedo, saturate, toon, toonUnique } from './style';
import { chainTex } from './worldTex';

/**
 * Street and yard props built from a few chunky faceted pieces: wheelie bins, mailboxes, hydrants,
 * planters, tiered pines and round deciduous trees, chain-link runs, plus instanced picket fences and
 * bushes. Everything goes into a `Batch` (merged per material) or the instanced `Scatter`.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const darker = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

export function addBin(b: Batch, f: Frame, color: number, recycle = false): void {
  const body = toon(color);
  const lid = toon(recycle ? 0xd8b02a : darker(color, 0.7));
  const black = toon(0x15161a);
  // A tapered square tub, a hinged lid with a lip, a handle bar, two wheels and a label band.
  b.add(body, new THREE.CylinderGeometry(0.42, 0.34, 0.86, 4, 1).rotateY(Math.PI / 4), 0, 0.46, 0, {
    frame: f,
  });
  b.add(lid, new THREE.BoxGeometry(0.66, 0.07, 0.68), 0, 0.92, 0.0, { frame: f, rx: -0.04 });
  b.add(black, new THREE.BoxGeometry(0.4, 0.05, 0.06), 0, 0.98, -0.31, { frame: f });
  b.add(lid, new THREE.BoxGeometry(0.5, 0.2, 0.03), 0, 0.5, 0.31, { frame: f });
  for (const sx of [-1, 1])
    b.add(black, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), sx * 0.27, 0.1, -0.2, {
      frame: f,
      rz: Math.PI / 2,
    });
}

export function addMailbox(b: Batch, f: Frame, color: number): void {
  const box = toon(color);
  b.add(toon(0x5a4630), new THREE.BoxGeometry(0.09, 1.0, 0.09), 0, 0.5, 0, { frame: f });
  b.add(toon(0x5a4630), new THREE.BoxGeometry(0.09, 0.09, 0.3), 0, 0.97, 0.12, { frame: f });
  b.add(box, new THREE.BoxGeometry(0.24, 0.1, 0.5), 0, 1.04, 0.05, { frame: f });
  b.add(box, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8).rotateX(Math.PI / 2), 0, 1.1, 0.05, { frame: f });
  b.add(toon(0x15161a), new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8).rotateX(Math.PI / 2), 0, 1.1, 0.305, {
    frame: f,
  });
  b.add(toon(0xc02820), new THREE.BoxGeometry(0.025, 0.16, 0.05), 0.145, 1.17, -0.1, { frame: f });
}

export function addHydrant(b: Batch, f: Frame, color: number): void {
  const m = toon(color);
  const cap = toon(darker(color, 1.0) === color ? 0xd8d4c8 : color);
  const steel = toon(0x8f949c);
  b.add(m, new THREE.CylinderGeometry(0.15, 0.18, 0.56, 8), 0, 0.32, 0, { frame: f });
  b.add(m, new THREE.CylinderGeometry(0.22, 0.22, 0.07, 8), 0, 0.06, 0, { frame: f });
  b.add(m, new THREE.SphereGeometry(0.17, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.6, 0, { frame: f });
  b.add(cap, new THREE.CylinderGeometry(0.19, 0.19, 0.05, 8), 0, 0.58, 0, { frame: f });
  b.add(steel, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), 0, 0.8, 0, { frame: f });
  b.add(m, new THREE.CylinderGeometry(0.07, 0.07, 0.56, 8), 0, 0.42, 0, { frame: f, rz: Math.PI / 2 });
  for (const sx of [-1, 1]) {
    b.add(cap, new THREE.CylinderGeometry(0.095, 0.095, 0.06, 8), sx * 0.3, 0.42, 0, {
      frame: f,
      rz: Math.PI / 2,
    });
    b.add(steel, new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6), sx * 0.34, 0.42, 0, {
      frame: f,
      rz: Math.PI / 2,
    });
  }
  b.add(steel, new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), 0, 0.42, 0.17, { frame: f, rx: Math.PI / 2 });
}

export function addPlanter(b: Batch, f: Frame, seed: number): void {
  b.add(toon(0x8a4a30), new THREE.CylinderGeometry(0.22, 0.15, 0.34, 8), 0, 0.17, 0, { frame: f });
  b.add(toon(0x6a3a26), new THREE.CylinderGeometry(0.24, 0.24, 0.05, 8), 0, 0.35, 0, { frame: f });
  b.add(toon(0x2f6b34), new THREE.IcosahedronGeometry(0.26, 0), 0, 0.55, 0, { frame: f });
  b.add(toon(0x3d7a2e), new THREE.IcosahedronGeometry(0.18, 0), 0.12, 0.7, 0.05, { frame: f });
  const flower = toon(seed < 0.33 ? 0xe04050 : seed < 0.66 ? 0xf0c030 : 0xe880c0);
  for (const [x, z] of [
    [-0.1, 0.1],
    [0.1, -0.1],
    [0, 0.18],
  ] as const)
    b.add(flower, new THREE.IcosahedronGeometry(0.06, 0), x, 0.72, z, { frame: f });
}

const LEAF = [0x2f6b34, 0x3d7a2e, 0x27593a, 0x4f7f2c];
const LEAF2 = [0x3f8a40, 0x4f9438, 0x33704a, 0x6a9534];
export const BUSH = [0x1f4f2a, 0x2a5f2a, 0x1f4a3a, 0x3a5a22, 0x5a2f55, 0x2a4a60];

/** A tiered pine (`kind` < 0.5) or a round deciduous tree built from faceted blobs. */
export function addTree(b: Batch, x: number, z: number, s: number, seed: number, y = 0): void {
  const trunk = toon(0x5a3d26);
  const pick = Math.floor(seed * 100) % LEAF.length;
  const a = toon(LEAF[pick]!);
  const c = toon(LEAF2[pick]!);
  const f: Frame = { x, y, z, ry: seed * 6 };
  if (seed < 0.45) {
    b.add(trunk, new THREE.CylinderGeometry(0.13 * s, 0.2 * s, 1.8 * s, 6), 0, 0.9 * s, 0, { frame: f });
    for (let i = 0; i < 4; i++)
      b.add(
        i % 2 ? c : a,
        new THREE.ConeGeometry((1.75 - i * 0.4) * s, 1.7 * s, 7, 1),
        0,
        (1.7 + i * 1.05) * s,
        0,
        { frame: f, ry: i * 0.45 },
      );
  } else {
    b.add(trunk, new THREE.CylinderGeometry(0.16 * s, 0.25 * s, 2.6 * s, 6), 0, 1.3 * s, 0, { frame: f });
    b.add(trunk, new THREE.CylinderGeometry(0.06 * s, 0.1 * s, 1.1 * s, 5), 0.38 * s, 2.5 * s, 0, {
      frame: f,
      rz: -0.8,
    });
    const blobs: [number, number, number, number][] = [
      [0, 3.4, 0, 1.35],
      [1.0, 2.9, 0.3, 1.0],
      [-0.9, 3.0, -0.4, 1.05],
      [0.2, 4.1, -0.5, 0.95],
      [-0.2, 3.7, 0.8, 0.95],
      [0.6, 3.5, -0.9, 0.85],
    ];
    blobs.forEach(([bx, by, bz, br], i) =>
      b.add(i % 2 ? c : a, new THREE.IcosahedronGeometry(br * s, 1), bx * s, by * s, bz * s, {
        frame: f,
        ry: i,
      }),
    );
  }
  void V;
}

/** A run of chain-link fence along local z from `z0` to `z1` (post tops 1.2 m). */
export function addChainLink(b: Batch, f: Frame, z0: number, z1: number): void {
  const steel = toon(0x8f949c);
  const len = z1 - z0;
  const mesh = toon(0xc8ccd2, { map: chainTex(), alphaTest: 0.5, side: THREE.DoubleSide });
  const n = Math.max(1, Math.round(len / 2.4));
  for (let i = 0; i <= n; i++)
    b.add(steel, new THREE.CylinderGeometry(0.03, 0.03, 1.25, 6), 0, 0.62, z0 + (len * i) / n, { frame: f });
  b.add(steel, new THREE.BoxGeometry(0.04, 0.04, len), 0, 1.22, (z0 + z1) / 2, { frame: f });
  b.add(steel, new THREE.BoxGeometry(0.03, 0.03, len), 0, 0.1, (z0 + z1) / 2, { frame: f });
  b.add(mesh, quadGeo(V(0, 0.1, z0), V(0, 0.1, z1), V(0, 1.2, z1), V(0, 1.2, z0), V(1, 0, 0)), 0, 0, 0, {
    frame: f,
  });
}

/** Pickets and bushes as instanced meshes, coloured per instance. Built once, culled as a whole. */
export class Scatter {
  private pickets: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private bushes: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private static mat: THREE.MeshToonMaterial | null = null;
  private static colour(hex: number): THREE.Color {
    return capAlbedo(saturate(new THREE.Color(hex)).multiplyScalar(STYLE_LIGHT.albedoGain));
  }
  picket(x: number, y: number, z: number, ry: number, hex: number): void {
    this.pickets.push({
      m: new THREE.Matrix4().compose(
        V(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry),
        V(1, 1, 1),
      ),
      c: Scatter.colour(hex),
    });
  }
  /** A fence run of upright pickets along local z with two rails (rails go in `rails`). */
  fence(f: Frame, z0: number, z1: number, hex: number, rails: Batch): void {
    for (let z = z0 + 0.1; z < z1; z += 0.2) {
      const c = Math.cos(f.ry);
      const s = Math.sin(f.ry);
      this.picket(f.x + z * s, f.y, f.z + z * c, f.ry, hex);
    }
    const m = toon(hex);
    for (const y of [0.25, 0.62])
      rails.add(m, new THREE.BoxGeometry(0.04, 0.07, z1 - z0), -0.04, y, (z0 + z1) / 2, { frame: f });
    for (let z = z0; z <= z1 + 0.01; z += 2.2)
      rails.add(m, new THREE.BoxGeometry(0.09, 0.95, 0.09), -0.045, 0.47, Math.min(z, z1), { frame: f });
  }
  bush(x: number, z: number, s: number, hex: number, y = 0): void {
    this.bushes.push({
      m: new THREE.Matrix4().compose(
        V(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), x * 7.3 + z),
        V(s, s * 0.85, s),
      ),
      c: Scatter.colour(hex),
    });
  }
  flush(root: THREE.Object3D): void {
    // The same flat, double-sided, instance-coloured toon material the leaf litter uses, so no new program.
    const mat = (Scatter.mat ??= toonUnique({ roughness: 1, side: THREE.DoubleSide, raw: true }));
    const make = (geo: THREE.BufferGeometry, list: { m: THREE.Matrix4; c: THREE.Color }[]) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((e, i) => {
        inst.setMatrixAt(i, e.m);
        inst.setColorAt(i, e.c);
      });
      inst.castShadow = inst.receiveShadow = true;
      inst.frustumCulled = false;
      root.add(inst);
    };
    const pk = new THREE.BoxGeometry(0.07, 0.78, 0.03).translate(0, 0.39, 0);
    const tip = new THREE.ConeGeometry(0.05, 0.1, 4).rotateY(Math.PI / 4).translate(0, 0.83, 0);
    const picket = mergeTwo(pk, tip);
    make(picket, this.pickets);
    const bush = mergeTwo(
      new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.36, 0),
      mergeTwo(
        new THREE.IcosahedronGeometry(0.3, 0).translate(0.32, 0.26, 0.08),
        new THREE.IcosahedronGeometry(0.28, 0).translate(-0.28, 0.24, -0.1),
      ),
    );
    make(bush, this.bushes);
  }
}

function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const parts = [a, b].map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    return n;
  });
  return mergeGeometries(parts, false);
}

/** A few stones and tufts of long grass on the little hills: they show the slope up close. Nothing to bump into. */
export function dressKnolls(level: Level, b: Batch): void {
  const stone = [toon(0x7d7c76), toon(0x6c6d68)];
  const blade = [toon(0x6f9a3e), toon(0x86a94a)];
  for (const [n, k] of (level.hills ?? []).entries()) {
    const rand = seededRng(`${level.id}:hill${n}`);
    const spot = (from: number, to: number) => {
      const a = rand() * Math.PI * 2;
      const r = from + rand() * (to - from);
      const x = k.x + Math.cos(a) * r * k.rx;
      const z = k.z + Math.sin(a) * r * k.rz;
      return { x, y: heightAt(level, x, z), z, ry: rand() * 6 };
    };
    for (let i = 0; i < Math.round(k.rx * k.rz * 0.3); i++) {
      const f = spot(0.05, 0.85);
      for (let j = 0; j < 3; j++)
        b.add(
          blade[(i + j) % 2]!,
          new THREE.ConeGeometry(0.045, 0.28 + rand() * 0.2, 3),
          (j - 1) * 0.07,
          0.13,
          (j % 2) * 0.06,
          {
            frame: f,
            rz: (1 - j) * 0.35,
          },
        );
    }
    for (let i = 0; i < 2; i++) {
      const f = spot(0.35, 0.8);
      const s = 0.14 + rand() * 0.2;
      b.add(stone[i]!, new THREE.IcosahedronGeometry(s, 0), 0, s * 0.25, 0, { frame: f, ry: rand() * 6 });
    }
  }
}
