import { BUILT, EXTRAS } from './streetBuilt';
import * as THREE from 'three';
import { toonifyTree } from './style';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Models unpacked into `public/packs/` by `npm run assets:import`. They are optional: the folder is
 * gitignored, so a missing file only logs a warning and the code-built scene stays as it was.
 */
export const PACKS = {
  city: 'packs/downtown-city/Exports/glTF (Godot)/',
  characters: 'packs/base-characters/Base Characters/Godot - UE/',
  animations: 'packs/animation-library/Unreal-Godot/',
} as const;

export type AssetStatus = 'loading' | 'loaded' | 'missing';
/** Per-URL load state, readable from tests via `window.__ci.assets()`. */
export const assetStatus: Record<string, AssetStatus> = {};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF | null>>();

/** Loads a glTF once per URL; resolves null (with a console warning) if it is absent or broken. */
export function loadGltf(url: string): Promise<GLTF | null> {
  let p = cache.get(url);
  if (!p) {
    assetStatus[url] = 'loading';
    p = loader.loadAsync(encodeURI(url)).then(
      (gltf) => {
        assetStatus[url] = 'loaded';
        toonifyTree(gltf.scene);
        return gltf;
      },
      (e: unknown) => {
        assetStatus[url] = 'missing';
        console.warn(`asset not loaded (${url}); run \`npm run assets:import\`.`, e);
        return null;
      },
    );
    cache.set(url, p);
  }
  return p;
}

function forEachMaterial(root: THREE.Object3D, f: (m: THREE.MeshToonMaterial) => void): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) f(mat as THREE.MeshToonMaterial);
  });
}

export function setAnisotropy(root: THREE.Object3D, maxAniso: number): void {
  forEachMaterial(root, (m) => {
    for (const tex of [m.map, m.normalMap, m.emissiveMap]) if (tex) tex.anisotropy = maxAniso;
  });
}

const prepared = new WeakSet<THREE.Object3D>();

/**
 * A copy of a Downtown City kit piece (e.g. `Building_Small_1`) that casts and receives shadows.
 * The kit's fake-interior window materials glow so facades read at night.
 */
export async function loadCityModel(name: string, maxAniso: number): Promise<THREE.Group | null> {
  const gltf = await loadGltf(`${PACKS.city}${name}.gltf`);
  if (!gltf) return null;
  const src = gltf.scene;
  if (!prepared.has(src)) {
    prepared.add(src);
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    forEachMaterial(src, (m) => {
      if (/FakeInterior/.test(m.name) && m.map) {
        m.emissive.set(0xffffff);
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.9;
      }
    });
    setAnisotropy(src, maxAniso);
  }
  return src.clone();
}

/** Paid Leave PD's own Blender street props (tools/blender/street-props.py), committed in public/models/street. */
export const STREET_PROPS = [
  'bench',
  'bus_stop',
  'news_box',
  'vending',
  'stop_sign',
  'traffic_light',
  'parking_meter',
  'picnic_table',
  'barrel',
  'porta_potty',
  'shopping_cart',
  'payphone',
  'atm',
  'pallets',
] as const;
export type StreetProp = (typeof STREET_PROPS)[number];

const propReady = new WeakSet<THREE.Object3D>();

/** A copy of one street prop; lamp and screen materials glow so they read at night. */
export async function loadStreetProp(name: string, maxAniso: number): Promise<THREE.Group | null> {
  const built = BUILT[name];
  if (built) return built();
  const gltf = await loadGltf(`${import.meta.env.BASE_URL}models/street/${name}.glb`);
  if (!gltf) return null;
  const src = gltf.scene;
  if (!propReady.has(src)) {
    propReady.add(src);
    const extra = EXTRAS[name];
    if (extra) src.add(extra());
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    forEachMaterial(src, (m) => {
      if (/^(lamp_|screen)/.test(m.name)) {
        m.emissive.copy(m.color);
        m.emissiveIntensity = 1.2;
      }
      if (m.name === 'glass') {
        m.transparent = true;
        m.opacity = 0.35;
        m.depthWrite = false;
      }
    });
    setAnisotropy(src, maxAniso);
  }
  return src.clone();
}
