import * as THREE from 'three';
import type { Level } from '@ci/shared';

/**
 * Turns the glow down for the time of day: lamps, lit signs, windows and the fake light pools are
 * built for the night, so by day they are switched off (and at dusk half on). Lit signs become
 * painted signs (the same lettering, lit by the sun). Run once after the level is built; `skip`
 * holds materials something else drives every frame (the light bar).
 */
export function dimLit(root: THREE.Object3D, lit: number, skip: Set<THREE.Material>): void {
  if (lit >= 1) return;
  const done = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === 'sky') return;
    const swap = (m: THREE.Material): THREE.Material => {
      if (skip.has(m)) return m;
      const had = done.get(m);
      if (had) return had;
      let out = m;
      const e = m as THREE.MeshStandardMaterial;
      if (e.emissive && e.emissiveIntensity > 0) e.emissiveIntensity *= lit;
      else if (m instanceof THREE.MeshBasicMaterial) {
        if (m.blending === THREE.AdditiveBlending) m.opacity *= lit;
        else if (m.map) {
          // A lit sign: the lettering painted on, glowing a little at dusk.
          out = new THREE.MeshLambertMaterial({
            map: m.map,
            emissive: 0xffffff,
            emissiveMap: m.map,
            emissiveIntensity: lit * 0.8,
          });
        }
      }
      done.set(m, out);
      return out;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    if (lit === 0) {
      const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (ms.every((m) => m instanceof THREE.MeshBasicMaterial && m.blending === THREE.AdditiveBlending))
        mesh.visible = false;
    }
  });
}

/** 2D convex hull (monotone chain). */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * Flat dark shapes on the ground on the side away from the sun, for when there is no shadow map
 * (the Low preset). The sun never moves during a shift, so they are worked out once.
 */
export function flatShadows(level: Level, sun: { x: number; y: number; z: number }): THREE.Mesh {
  const k = 1 / Math.max(sun.y, 1);
  const dx = -sun.x * k;
  const dz = -sun.z * k;
  const pos: number[] = [];
  const add = (foot: [number, number][], h: number) => {
    const pts: [number, number][] = [
      ...foot,
      ...foot.map(([x, z]) => [x + dx * h, z + dz * h] as [number, number]),
    ];
    const hl = hull(pts);
    for (let i = 1; i + 1 < hl.length; i++)
      for (const q of [hl[0]!, hl[i + 1]!, hl[i]!]) pos.push(q[0], 0.025, q[1]);
  };
  for (const c of level.colliders) {
    const h = c.center.y + c.half.y;
    if (h < 1.2 || c.half.x * c.half.z < 0.05) continue;
    const { x, z } = c.center;
    const hx = c.half.x;
    const hz = c.half.z;
    add(
      [
        [x - hx, z - hz],
        [x + hx, z - hz],
        [x + hx, z + hz],
        [x - hx, z + hz],
      ],
      h,
    );
  }
  const ih = level.interior?.height ?? 3;
  for (const w of level.interior?.walls ?? []) {
    const len = Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z) || 1;
    const nx = (-(w.to.z - w.from.z) / len) * 0.12;
    const nz = ((w.to.x - w.from.x) / len) * 0.12;
    add(
      [
        [w.from.x + nx, w.from.z + nz],
        [w.to.x + nx, w.to.z + nz],
        [w.to.x - nx, w.to.z - nz],
        [w.from.x - nx, w.from.z - nz],
      ],
      ih,
    );
  }
  for (const p of level.props) {
    const r = p.kind === 'tree' ? 2 : p.kind === 'house' ? 0 : -1;
    if (r > 0) {
      const ring: [number, number][] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ring.push([p.pos.x + dx * 4.5 + Math.cos(a) * r, p.pos.z + dz * 4.5 + Math.sin(a) * r]);
      }
      add(ring, 0.01);
    } else if (r === 0) {
      const prm = (p.params ?? {}) as { w?: number; d?: number };
      const hw = (prm.w ?? 8) / 2;
      const hd = (prm.d ?? 8) / 2;
      const { x, z } = p.pos;
      add(
        [
          [x - hw, z - hd],
          [x + hw, z - hd],
          [x + hw, z + hd],
          [x - hw, z + hd],
        ],
        5,
      );
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      color: 0x101828,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      // Each pixel darkens once, however many shapes overlap there.
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    }),
  );
  m.name = 'flatShadows';
  m.renderOrder = 1;
  return m;
}
