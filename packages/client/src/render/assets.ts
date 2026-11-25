import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * glTF models unpacked into `public/packs/` by `npm run assets:import`. They are optional: the
 * folder is gitignored, so a missing file only logs a warning and the procedural scene stays as is.
 */
export const ASSET_URLS = {
  buildingSmall: 'packs/downtown-city/Exports/glTF (Godot)/Building_Small_1.gltf',
} as const;

export type AssetStatus = 'loading' | 'loaded' | 'missing';
/** Per-URL load state, readable from tests via `window.__ci.assets()`. */
export const assetStatus: Record<string, AssetStatus> = {};

const loader = new GLTFLoader();

/** Loads a glTF scene; resolves null (with a console warning) if the file is absent or broken. */
export async function loadModel(url: string, maxAniso: number): Promise<THREE.Group | null> {
  assetStatus[url] = 'loading';
  try {
    const gltf = await loader.loadAsync(encodeURI(url));
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const std = mat as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.normalMap, std.roughnessMap, std.emissiveMap])
          if (tex) tex.anisotropy = maxAniso;
      }
    });
    assetStatus[url] = 'loaded';
    return gltf.scene;
  } catch (e) {
    assetStatus[url] = 'missing';
    console.warn(`asset not loaded (${url}); run \`npm run assets:import\`.`, e);
    return null;
  }
}
