import * as THREE from 'three';
import { toonUnique } from '../style';
import type { WaterGrid } from './waterGrid';

/** Deeper than it is, so a hand's depth of water can be seen from standing height. */
const TALLER = 2.2;
/** Thinner than this is a damp patch and is not drawn. */
const EDGE = 0.0042;

export type WaterSurface = { mesh: THREE.Mesh; draw(): void };

/** Draws a `WaterGrid`: one sheet of see-through toon water with a bright rim, and foam where it rushes. */
export function createWaterSurface(grid: WaterGrid, lift = 0.03): WaterSurface {
  const { n, cell } = grid;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const wet = new Float32Array(n * n * 2);
  const index: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = j * n + i;
      pos[c * 3] = (i + 0.5) * cell;
      pos[c * 3 + 2] = (j + 0.5) * cell;
      nor[c * 3 + 1] = 1;
      if (i < n - 1 && j < n - 1) index.push(c, c + n, c + 1, c + 1, c + n, c + n + 1);
    }
  geo.setIndex(index);
  const attr = (name: string, a: Float32Array, size: number) => {
    const b = new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, b);
    return b;
  };
  const attrs = [attr('position', pos, 3), attr('normal', nor, 3), attr('wet', wet, 2)];
  const mat = toonUnique({ color: 0x466c82, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 wet;\nvarying vec2 vWet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWet;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vWet.x < ${EDGE}) discard;
        float rim = 1.0 - smoothstep(1.0, 2.6, (vWet.x - ${EDGE}) / max(fwidth(vWet.x), 1e-6));
        float foam = max(rim * 0.6, smoothstep(0.7, 1.5, vWet.y) * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.94, 0.97), foam);
        diffuseColor.a = mix(0.5 + min(0.25, vWet.x * 7.0), 0.85, foam);`,
      );
  };
  mat.customProgramCacheKey = () => 'waterSurface';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'water';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return {
    mesh,
    draw() {
      mesh.visible = !grid.dry;
      if (!mesh.visible) return;
      mesh.position.set(grid.x0, lift, grid.z0);
      const { depth, floor, rush, wall } = grid;
      // A wall has no water in it: the water next to it is drawn running on into it, not down to nothing.
      const d = (c: number, from: number) => (wall[c] ? depth[from]! : depth[c]!);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const c = j * n + i;
          const e = d(i < n - 1 ? c + 1 : c, c);
          const w = d(i ? c - 1 : c, c);
          const s = d(j < n - 1 ? c + n : c, c);
          const o = d(j ? c - n : c, c);
          const h = wall[c] ? Math.max(e, w, s, o) : depth[c]! * 0.36 + (e + w + s + o) * 0.16; // a little smoothed, for a round edge
          pos[c * 3 + 1] = floor[c]! + h * TALLER;
          // Steeper than it is, so the light breaks up on every ripple.
          const nx = ((w - e) * 9) / cell;
          const nz = ((o - s) * 9) / cell;
          const l = 1 / Math.hypot(nx, 1, nz);
          nor[c * 3] = nx * l;
          nor[c * 3 + 1] = l;
          nor[c * 3 + 2] = nz * l;
          wet[c * 2] = h;
          wet[c * 2 + 1] = rush[c]!;
        }
      for (const a of attrs) a.needsUpdate = true;
    },
  };
}
