import * as THREE from 'three';
import { LIQUID, liquidMaterial } from '../liquid';
import { waterHost, type WaterGrid } from './waterGrid';

/** Deeper than it is, so a hand's depth of water can be seen from standing height. */
const TALLER = 1.6;
/** Thinner than this is a damp patch and is not drawn. */
const EDGE = 0.0042;

export type WaterSurface = { mesh: THREE.Mesh; draw(): void };

/**
 * Draws a `WaterGrid` the way every liquid is drawn (`liquid.ts`): one solid glossy sheet with a round
 * lumpy edge. The grid's cells are coarse, so the edge is not cut along them: each pixel reads the depth
 * through a smooth curve, which turns the steps into the same soft lobes a blood pool has.
 */
export function createWaterSurface(
  grid: WaterGrid,
  lift = 0.022,
  color: THREE.ColorRepresentation = LIQUID.water.pool,
): WaterSurface {
  if (waterHost) return elsewhereDrawn(waterHost, grid, lift, color);
  const { n, cell } = grid;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const at = new Float32Array(n * n * 2);
  const index: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = j * n + i;
      pos[c * 3] = (i + 0.5) * cell;
      pos[c * 3 + 2] = (j + 0.5) * cell;
      nor[c * 3 + 1] = 1;
      at[c * 2] = i + 0.5;
      at[c * 2 + 1] = j + 0.5;
      if (i < n - 1 && j < n - 1) index.push(c, c + n, c + 1, c + 1, c + n, c + n + 1);
    }
  geo.setIndex(index);
  const attr = (name: string, a: Float32Array, size: number) => {
    const b = new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, b);
    return b;
  };
  attr('cellAt', at, 2);
  const attrs = [attr('position', pos, 3), attr('normal', nor, 3)];
  const half = new Uint16Array(n * n);
  const depths = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType);
  depths.minFilter = depths.magFilter = THREE.LinearFilter;
  const mat = liquidMaterial(color, true);
  mat.onBeforeCompile = (s) => {
    s.uniforms.uDepths = { value: depths };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cellAt;\nvarying vec2 vCell;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = cellAt;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vCell;
        uniform sampler2D uDepths;
        // A smooth curve through 4 x 4 cells in four reads.
        float depthHere(vec2 p) {
          vec2 i = floor(p - 0.5) + 0.5;
          vec2 f = p - i;
          vec2 g = 1.0 - f;
          vec2 a = g * g * g / 6.0;
          vec2 b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
          vec2 c = (4.0 - 6.0 * g * g + 3.0 * g * g * g) / 6.0;
          vec2 d = f * f * f / 6.0;
          vec2 lo = (i - 1.0 + b / (a + b)) / ${n.toFixed(1)};
          vec2 hi = (i + 1.0 + d / (c + d)) / ${n.toFixed(1)};
          vec2 k = c + d;
          return mix(
            mix(texture2D(uDepths, lo).r, texture2D(uDepths, vec2(hi.x, lo.y)).r, k.x),
            mix(texture2D(uDepths, vec2(lo.x, hi.y)).r, texture2D(uDepths, hi).r, k.x), k.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float lobes = 1.0 + 0.22 * sin(vCell.x * 1.9 + sin(vCell.y * 1.3)) + 0.22 * sin(vCell.y * 2.1 + sin(vCell.x * 1.1));
        if (depthHere(vCell) < ${EDGE} * lobes) discard;`,
      );
  };
  mat.customProgramCacheKey = () => 'waterSurface2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'water';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return {
    mesh,
    draw() {
      mesh.visible = !grid.dry;
      if (!mesh.visible) return;
      mesh.position.set(grid.x0, lift, grid.z0);
      const { depth, floor, wall } = grid;
      // A wall has no water in it: the water next to it is drawn running on into it, not down to nothing.
      const d = (c: number, from: number) => (wall[c] ? depth[from]! : depth[c]!);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const c = j * n + i;
          const e = d(i < n - 1 ? c + 1 : c, c);
          const w = d(i ? c - 1 : c, c);
          const s = d(j < n - 1 ? c + n : c, c);
          const o = d(j ? c - n : c, c);
          const h = wall[c] ? Math.max(e, w, s, o) : depth[c]! * 0.36 + (e + w + s + o) * 0.16;
          pos[c * 3 + 1] = floor[c]! + h * TALLER;
          // Steeper than it is, so the gloss breaks up where it is moving and lies flat where it is not.
          const nx = ((w - e) * 5) / cell;
          const nz = ((o - s) * 5) / cell;
          const l = 1 / Math.hypot(nx, 1, nz);
          nor[c * 3] = nx * l;
          nor[c * 3 + 1] = l;
          nor[c * 3 + 2] = nz * l;
          half[c] = THREE.DataUtils.toHalfFloat(h);
        }
      depths.needsUpdate = true;
      for (const a of attrs) a.needsUpdate = true;
    },
  };
}

/** The Unity version draws it itself (WaterUnity.cs): what hangs in the scene only says that it is in the picture, and where. */
function elsewhereDrawn(
  host: NonNullable<typeof waterHost>,
  grid: WaterGrid,
  lift: number,
  color: THREE.ColorRepresentation,
): WaterSurface {
  const c = new THREE.Color(color);
  host.Surface(grid.pool, lift, c.r, c.g, c.b);
  const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 0);
  mesh.name = 'water';
  mesh.frustumCulled = false;
  mesh.visible = false;
  const at = new Float64Array(16);
  mesh.onBeforeRender = () => {
    at.set(mesh.matrixWorld.elements);
    host.Seen(grid.pool, at);
  };
  return {
    mesh,
    draw() {
      mesh.visible = !grid.dry;
      if (!mesh.visible) return;
      mesh.position.set(grid.x0, lift, grid.z0);
      host.Draw(grid.pool);
    },
  };
}
