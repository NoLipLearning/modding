import { CRITTER_POSE, CRITTER_STRIDE } from '@ci/sim';
import type { Frame } from '@ci/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toonUnique } from './style';

/**
 * The raccoons (sim `critters.ts`): fat little bandits with a black mask, white brows and a ringed
 * tail. An original design. A hundred of them are five draws: one mesh for each part of the body, with
 * a place in it for every raccoon.
 */
const MAX = 160;
const P = CRITTER_POSE;

const FUR = 0x8d8478;
const BACK = 0x5d554d;
const PALE = 0xe9e2d2;
const MASK = 0x1c1917;
const PAW = 0x2a2522;
const RED = 0x9c0f12;

type Piece = {
  geo: THREE.BufferGeometry;
  hex: number;
  at?: readonly [number, number, number];
  scale?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  /** Another colour for what faces up. */
  top?: number;
};

/** Everything of one part in a single mesh, painted corner by corner. */
function build(pieces: Piece[]): THREE.BufferGeometry {
  const parts = pieces.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...(p.at ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
        new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
      ),
    );
    g.deleteAttribute('uv');
    const n = g.attributes.normal!;
    const out = new Float32Array(n.count * 3);
    const base = new THREE.Color(p.hex);
    const top = new THREE.Color(p.top ?? p.hex);
    for (let i = 0; i < n.count; i++) (n.getY(i) > 0.45 ? top : base).toArray(out, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    return g;
  });
  return mergeGeometries(parts, false)!;
}
const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

const bodyGeo = () =>
  build([
    { geo: ball(1, 14, 10), hex: FUR, top: BACK, scale: [0.165, 0.15, 0.25], at: [0, 0.23, -0.02] },
    // The behind: most of it is behind.
    { geo: ball(1, 12, 9), hex: FUR, top: BACK, scale: [0.18, 0.165, 0.17], at: [0, 0.22, -0.11] },
    { geo: ball(1, 10, 7), hex: PALE, scale: [0.115, 0.1, 0.2], at: [0, 0.165, 0.02] },
  ]);
const headGeo = () =>
  build([
    { geo: ball(1, 14, 10), hex: FUR, top: BACK, scale: [0.135, 0.105, 0.11] },
    // Cheek ruffs, brows, then the mask over them.
    ...[-1, 1].flatMap((s): Piece[] => [
      {
        geo: new THREE.ConeGeometry(0.06, 0.13, 5),
        hex: PALE,
        at: [s * 0.125, -0.02, 0.02],
        rot: [0, 0, s * -1.9],
      },
      {
        geo: ball(1, 8, 6),
        hex: PALE,
        scale: [0.055, 0.022, 0.035],
        at: [s * 0.055, 0.06, 0.082],
        rot: [0, 0, s * -0.35],
      },
      {
        geo: ball(1, 9, 7),
        hex: MASK,
        scale: [0.066, 0.036, 0.04],
        at: [s * 0.06, 0.016, 0.083],
        rot: [0, 0, s * -0.35],
      },
      { geo: ball(0.019, 8, 6), hex: 0x050505, at: [s * 0.052, 0.022, 0.122] },
      { geo: ball(0.0085, 5, 4), hex: 0xffffff, at: [s * 0.046, 0.031, 0.137] },
      {
        geo: new THREE.ConeGeometry(0.042, 0.075, 6),
        hex: MASK,
        at: [s * 0.086, 0.108, -0.01],
        rot: [0, 0, s * -0.35],
      },
      {
        geo: new THREE.ConeGeometry(0.027, 0.055, 5),
        hex: PALE,
        at: [s * 0.084, 0.103, 0.013],
        rot: [0.1, 0, s * -0.35],
      },
    ]),
    {
      geo: new THREE.ConeGeometry(0.056, 0.12, 8),
      hex: PALE,
      at: [0, -0.025, 0.125],
      rot: [Math.PI / 2, 0, 0],
    },
    { geo: new THREE.BoxGeometry(0.02, 0.018, 0.09), hex: MASK, at: [0, 0.018, 0.115], rot: [0.3, 0, 0] },
    { geo: ball(0.02, 7, 5), hex: 0x0a0a0a, at: [0, -0.02, 0.187] },
  ]);
const TAIL = [0.05, 0.068, 0.074, 0.07, 0.058, 0.036];
/** Built along -z from its root, a ring at a time. */
const tailGeo = () =>
  build(
    TAIL.map((r, i) => ({
      geo: new THREE.CylinderGeometry(r, TAIL[i - 1] ?? 0.035, 0.068, 8),
      hex: i % 2 ? MASK : FUR,
      at: [0, 0.008 * i * i, -0.034 - i * 0.062] as const,
      rot: [-Math.PI / 2 + i * 0.13, 0, 0] as const,
    })),
  );
/** Hangs from its top. */
const legGeo = () =>
  build([
    { geo: new THREE.CylinderGeometry(0.048, 0.03, 0.13, 7), hex: BACK, at: [0, -0.055, 0] },
    { geo: ball(1, 8, 6), hex: PAW, scale: [0.038, 0.022, 0.052], at: [0, -0.125, 0.018] },
  ]);
/** What a shotgun leaves. */
const meatGeo = () =>
  build([
    { geo: new THREE.DodecahedronGeometry(0.12), hex: RED, scale: [1.2, 0.5, 1.4], at: [0, 0.05, -0.06] },
    {
      geo: new THREE.DodecahedronGeometry(0.07),
      hex: 0xc22a26,
      scale: [1, 0.7, 1.2],
      at: [0.09, 0.05, 0.08],
    },
    { geo: new THREE.DodecahedronGeometry(0.06), hex: 0x6e0a0d, at: [-0.1, 0.04, 0.05] },
    ...[-1, 0, 1].map((i): Piece => ({
      geo: new THREE.CylinderGeometry(0.008, 0.008, 0.13, 5),
      hex: PALE,
      at: [i * 0.045, 0.1, -0.05],
      rot: [0.5, 0, i * 0.5],
    })),
    { geo: ball(1, 9, 6), hex: FUR, top: BACK, scale: [0.12, 0.06, 0.1], at: [0, 0.05, -0.17] },
  ]);

type Seen = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  ph: number;
  t: number;
  pose: number;
  since: number;
};

export type RaccoonView = {
  apply(c: Frame['critters'], t: number): void;
  dispose(): void;
};

export function createRaccoonView(scene: THREE.Object3D): RaccoonView {
  const mat = toonUnique({ vertexColors: true, raw: true });
  const inst = (g: THREE.BufferGeometry, n: number, shadow = true) => {
    const m = new THREE.InstancedMesh(g, mat, n);
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.name = 'raccoons';
    scene.add(m);
    return m;
  };
  const body = inst(bodyGeo(), MAX);
  const head = inst(headGeo(), MAX);
  const tail = inst(tailGeo(), MAX, false);
  const legs = inst(legGeo(), MAX * 4, false);
  const meat = inst(meatGeo(), MAX, false);
  const all = [body, head, tail, legs, meat];

  const seen = new Map<number, Seen>();
  const root = new THREE.Matrix4();
  const hips = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const at = (
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    k = 1,
    out: THREE.Matrix4 = m,
  ): THREE.Matrix4 => out.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.setScalar(k));
  const put = (mesh: THREE.InstancedMesh, parent: THREE.Matrix4) =>
    mesh.setMatrixAt(mesh.count++, m.premultiply(parent));

  function draw(d: readonly number[], i: number, t: number): void {
    const id = d[i]!;
    const pose = d[i + 5]!;
    const size = Math.abs(d[i + 6]!);
    const stump = d[i + 6]! < 0;
    const x = d[i + 1]!;
    const y = d[i + 2]!;
    const z = d[i + 3]!;
    const yaw = d[i + 4]!;
    let c = seen.get(id);
    // The rules send where they are ten times a second: glide between, unless it is a jump in the video.
    if (!c || Math.hypot(x - c.x, z - c.z) > 1.6 || t < c.t || t - c.t > 0.5) {
      c = { x, y, z, yaw, ph: id * 1.7, t, pose, since: t - 1 };
      seen.set(id, c);
    }
    const dt = t - c.t;
    const k = 1 - Math.exp(-dt * 16);
    const px = c.x;
    const pz = c.z;
    c.x += (x - c.x) * k;
    c.y += (y - c.y) * (1 - Math.exp(-dt * 24));
    c.z += (z - c.z) * k;
    c.yaw += Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * k;
    c.ph += Math.min(0.5, Math.hypot(c.x - px, c.z - pz)) * 13;
    c.t = t;
    if (c.pose !== pose) {
      c.pose = pose;
      c.since = t;
    }
    const own = id * 2.399;
    if (pose === P.burst) {
      at(c.x, c.y, c.z, 0, c.yaw, 0, size, root);
      at(0, 0, 0);
      put(meat, root);
      at(0.16 * Math.sin(own), 0.09, 0.27, 0.2, own, 1.35);
      put(head, root);
      if (!stump) {
        at(-0.12, 0.06, -0.28, 0, own, 0.5);
        put(tail, root);
      }
      for (let j = 0; j < 2; j++) {
        at(0.24 * Math.cos(own + j * 3), 0.05, 0.24 * Math.sin(own + j * 3), 1.4, own + j, 0);
        put(legs, root);
      }
      return;
    }
    const run = pose === P.run;
    const moving = run || pose === P.walk;
    const dead = pose === P.dead;
    const up = pose === P.beg;
    // Dead ones go over on a side, or every third one flat on its back with its feet in the air.
    const over = dead ? Math.min(1, (t - c.since) * 5) : 0;
    const roll = over * (id % 3 ? (id % 2 ? 1.45 : -1.45) : Math.PI);
    const lift = over * (id % 3 ? 0.15 : 0.37);
    const bob = moving ? Math.abs(Math.sin(c.ph)) * (run ? 0.05 : 0.018) : 0;
    at(c.x, c.y + (lift + bob) * size, c.z, 0, c.yaw, roll, size, root);

    // The whole animal tips about its hind feet: sat up to beg, crouched to spring, stretched in a leap.
    let tip = 0;
    if (up) tip = -1.05 + Math.sin(t * 2.2 + own) * 0.05;
    else if (pose === P.wind) tip = 0.2 + Math.sin(t * 40) * 0.03;
    else if (pose === P.leap) tip = -0.45;
    else if (run) tip = Math.sin(c.ph) * 0.13;
    at(0, up ? 0.17 : pose === P.wind ? -0.05 : 0, up ? -0.12 : 0, 0, 0, 0, 1, hips);
    hips.multiply(m.makeRotationX(tip));
    hips.premultiply(root);
    at(0, 0, 0);
    put(body, hips);

    const nose =
      pose === P.eat
        ? 0.75 + Math.sin(t * 13 + own) * 0.14
        : up
          ? 0.95
          : pose === P.leap
            ? 0.35
            : pose === P.sit
              ? 0.25 + Math.sin(t * 0.9 + own) * 0.3
              : 0.05;
    const look = moving || dead || pose === P.leap || pose === P.wind ? 0 : Math.sin(t * 0.7 + own) * 0.5;
    at(0, pose === P.eat ? 0.2 : 0.3, 0.23, nose, look, dead ? 0.3 : 0);
    put(head, hips);
    if (!stump) {
      const wag = dead ? 0 : Math.sin(t * (run ? 9 : 2) + own) * 0.25;
      at(0, 0.24, -0.25, up ? 1.15 : run ? 0.15 : -0.3, wag, 0);
      put(tail, hips);
    }
    for (let j = 0; j < 4; j++) {
      const front = j < 2;
      const side = j % 2 ? 1 : -1;
      let swing = 0;
      if (dead) swing = (front ? -0.5 : 0.5) + side * 0.15;
      else if (run) swing = Math.sin(c.ph + (front ? 0 : 2.4) + side * 0.3) * 0.95;
      else if (moving) swing = Math.sin(c.ph + (front === side > 0 ? 0 : Math.PI)) * 0.6;
      else if (pose === P.leap) swing = front ? -1.7 : 1.1;
      // Begging, or with its hands in the kibble: the little hands never stop.
      else if (up) swing = front ? -0.35 + Math.sin(t * 7 + own + side) * 0.35 : 1;
      else if (pose === P.eat && front) swing = -0.7 + Math.sin(t * 15 + own + side * 1.5) * 0.35;
      at(side * 0.095, 0.145, front ? 0.13 : -0.15, swing, 0, dead ? side * 0.2 : 0);
      put(legs, hips);
    }
  }

  return {
    apply(c, t) {
      for (const mesh of all) mesh.count = 0;
      if (c)
        for (const list of [c.up, c.dead])
          for (
            let i = 0;
            i + CRITTER_STRIDE <= list.length && body.count + meat.count < MAX;
            i += CRITTER_STRIDE
          )
            draw(list, i, t);
      for (const mesh of all) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of all) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
      mat.dispose();
      seen.clear();
    },
  };
}
