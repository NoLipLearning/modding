import * as THREE from 'three';
import { PartKit } from './partKit';
import type { SetParams } from './setKit';
import { paintTexture } from './signKit';

/**
 * Freight for a storage yard: shipping containers and big wooden crates. `params`: `w`, `h`, `d` (the size
 * of the collision box in the level file, which the piece fills exactly) and `color`; a container's
 * `text` is painted on its long sides. They stood in the cartel's yard as bare coloured boxes.
 */
const size = (p: SetParams, w: number, h: number, d: number): [number, number, number] => [
  Number(p.w ?? w),
  Number(p.h ?? h),
  Number(p.d ?? d),
];
const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

/** Built with its long side along x, the doors at +x; turned when the box is longer the other way. */
function container(p: SetParams): THREE.Group {
  const [w, h, d] = size(p, 6, 2.6, 2.4);
  const [long, deep] = [Math.max(w, d), Math.min(w, d)];
  const color = Number(p.color ?? 0x2a4a7a);
  const [dark, rib, steel] = [shade(color, 0.6), shade(color, 0.82), 0xb4b8c0];
  const k = new PartKit();
  const RIB = 0.05;
  const [hx, hz] = [long / 2, deep / 2];
  k.box(color, [long - 2 * RIB, h - 0.06, deep - 2 * RIB], [0, h / 2, 0]);
  // The frame: a post at every corner, a rail along every edge.
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) k.box(dark, [0.16, h, 0.16], [e * (hx - 0.08), h / 2, s * (hz - 0.08)]);
    for (const y of [0.08, h - 0.07]) {
      k.box(dark, [long - 0.3, 0.14, 0.1], [0, y, s * (hz - 0.05)]);
      k.box(dark, [0.1, 0.14, deep - 0.3], [s * (hx - 0.05), y, 0]);
    }
  }
  // Pressed steel sides and back.
  const high = h - 0.3;
  const across = Math.round((long - 0.5) / 0.3);
  for (let i = 0; i <= across; i++) {
    const x = -hx + 0.25 + (i * (long - 0.5)) / across;
    for (const s of [-1, 1]) k.box(rib, [0.13, high, 0.04], [x, h / 2, s * (hz - RIB + 0.01)]);
  }
  for (let i = 0; i < 6; i++)
    k.box(rib, [0.04, high, 0.13], [-hx + RIB - 0.01, h / 2, -hz + 0.35 + (i * (deep - 0.7)) / 5]);
  // Two doors: the gap, the locking bars and their handles.
  k.box(0x15171c, [0.02, high, 0.03], [hx - RIB + 0.005, h / 2, 0]);
  for (const z of [-0.72, -0.28, 0.28, 0.72]) {
    k.tube(steel, [0.02, 0.02, high], [hx - 0.025, h / 2, (z * deep) / 2.4], [0, 0, 0], 8);
    k.box(steel, [0.03, 0.04, 0.24], [hx - 0.018, h * 0.42, (z * deep) / 2.4 + 0.1]);
  }
  const g = k.build('set:container');
  if (typeof p.text === 'string') {
    const [tw, th] = [long * 0.62, h * 0.3];
    const mat = new THREE.MeshLambertMaterial({
      map: paintTexture(p.text, 0xf0ece0, tw / th),
      transparent: true,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), mat);
      m.position.set(0, h * 0.62, s * (hz + 0.012));
      if (s < 0) m.rotation.y = Math.PI;
      g.add(m);
    }
  }
  if (d > w) for (const c of g.children) c.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  return g;
}

/** A nailed-up crate: planks with gaps, a frame round every side and a brace across it. */
function woodCrate(p: SetParams): THREE.Group {
  const [w, h, d] = size(p, 1.4, 1.3, 1.4);
  const color = Number(p.color ?? 0x9a7448);
  const [gap, frame] = [shade(color, 0.35), shade(color, 0.78)];
  const k = new PartKit();
  k.box(gap, [w - 0.12, h - 0.04, d - 0.12], [0, h / 2, 0]);
  const rows = Math.round(h / 0.22);
  const ph = h / rows;
  for (let i = 0; i < rows; i++) {
    const tone = shade(color, [1, 0.92, 1.06][i % 3]!);
    k.box(tone, [w - 0.07, ph - 0.025, d - 0.07], [0, (i + 0.5) * ph, 0]);
  }
  for (const [across, out, turned] of [
    [w, d / 2, false],
    [d, w / 2, true],
  ] as const)
    for (const s of [-1, 1]) {
      const put = (len: number, tall: number, a: number, y: number, tilt = 0) =>
        turned
          ? k.box(frame, [0.035, tall, len], [s * (out - 0.0175), y, a], [tilt, 0, 0])
          : k.box(frame, [len, tall, 0.035], [a, y, s * (out - 0.0175)], [0, 0, tilt]);
      for (const y of [0.07, h - 0.07]) put(across, 0.14, 0, y);
      for (const e of [-1, 1]) put(0.14, h - 0.28, e * (across / 2 - 0.07), h / 2);
      const [run, rise] = [across - 0.28, h - 0.28];
      put(Math.hypot(run, rise) - 0.12, 0.11, 0, h / 2, Math.atan2(rise, run));
    }
  return k.build('set:woodCrate');
}

export const YARD_PIECES = { container, woodCrate };
