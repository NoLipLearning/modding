import * as THREE from 'three';

/**
 * The game-wide "chunky faceted" look: toon-stepped lighting, flat-shaded facets, saturated colour
 * and (in the post pass) thin navy depth-edge outlines. Everything that draws a surface goes through
 * here so the world reads as one piece.
 */

/** Outline colour, also used by the post pass. */
export const OUTLINE_HEX = 0x141a2e;

/** Global night-lighting multipliers (applied to every level's env so levels need no edits). */
export const STYLE_LIGHT = {
  hemiIntensity: 2.6,
  hemiSkyMix: 0.9,
  hemiSky: 0x8fa0e0,
  fogDensity: 0.62,
  /** Levels were authored dark for the old look: surfaces are lifted a little, flattened noise a lot. */
  albedoGain: 1.7,
  flatGain: 4.5,
  albedoCap: 0.6,
};

function steps(values: number[]): THREE.DataTexture {
  const data = new Uint8Array(values.length * 4);
  values.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  const t = new THREE.DataTexture(data, values.length, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

let gradient: THREE.DataTexture | null = null;
/** The shared 3-step toon ramp. */
export function toonGradient(): THREE.DataTexture {
  return (gradient ??= steps([22, 140, 210]));
}

/** three's toon material reads `flatShading` in its program but does not declare it in its types. */
export function setFlat(m: THREE.Material, flat: boolean): void {
  (m as THREE.Material & { flatShading: boolean }).flatShading = flat;
}

/** Saturates a colour the way the style wants (shared by materials, vertex palettes and lights). */
export function saturate(c: THREE.Color): THREE.Color {
  // Greys stay grey (a hue of zero would turn them red).
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  if (hsl.s < 0.06) return c.offsetHSL(0, 0, 0.02);
  return c.offsetHSL(0, 0.22, 0.02);
}

/** Keeps surfaces off pure white so a flashlight or the lifted ambient cannot clip them. */
export function capAlbedo(c: THREE.Color): THREE.Color {
  const m = Math.max(c.r, c.g, c.b);
  if (m > STYLE_LIGHT.albedoCap) c.multiplyScalar(STYLE_LIGHT.albedoCap / m);
  return c;
}

export type ToonOpts = {
  map?: THREE.Texture | null;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  depthWrite?: boolean;
  /** Skips the saturation boost (blood, glass, lights keep their exact colour). */
  raw?: boolean;
  /** Smooth normals instead of facets. */
  smooth?: boolean;
  /** Accepted and ignored so old standard-material parameter bags can be passed as they are. */
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  color?: THREE.ColorRepresentation;
  [k: string]: unknown;
};

/**
 * Builds a fresh (unshared) toon material. Noise textures tagged `userData.flat` are replaced by their
 * mean colour; labelled textures (plates, signs, screens) are kept as they are.
 */
export function toonUnique(opts: ToonOpts & { color?: THREE.ColorRepresentation }): THREE.MeshToonMaterial {
  const { roughness: _r, metalness: _m, envMapIntensity: _e, raw, smooth, map, color, ...rest } = opts;
  void _r;
  void _m;
  void _e;
  const c = new THREE.Color(color ?? 0xffffff);
  if (!raw) capAlbedo(saturate(c).multiplyScalar(STYLE_LIGHT.albedoGain));
  let keep: THREE.Texture | null | undefined = map;
  const mean = map?.userData?.flatMean as [number, number, number] | undefined;
  if (mean) {
    capAlbedo(
      c
        .multiply(new THREE.Color().setRGB(mean[0], mean[1], mean[2], THREE.LinearSRGBColorSpace))
        .multiplyScalar(STYLE_LIGHT.flatGain / STYLE_LIGHT.albedoGain),
    );
    keep = null;
  }
  const m = new THREE.MeshToonMaterial({
    ...(rest as THREE.MeshToonMaterialParameters),
    color: c,
    map: keep ?? null,
    gradientMap: toonGradient(),
  });
  setFlat(m, !smooth);
  return m;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

/** A shared toon material: identical parameters give back the same instance. Do not mutate it. */
export function toon(hex: number, opts: ToonOpts = {}): THREE.MeshToonMaterial {
  const parts: string[] = [String(hex)];
  for (const k of Object.keys(opts).sort()) {
    const v = opts[k];
    if (v === undefined || k === 'roughness' || k === 'metalness' || k === 'envMapIntensity') continue;
    if (v && typeof v === 'object') {
      const id = (v as { uuid?: string }).uuid;
      if (!id) return toonUnique({ ...opts, color: hex });
      parts.push(`${k}:${id}`);
    } else parts.push(`${k}:${String(v)}`);
  }
  const key = parts.join('|');
  let m = cache.get(key);
  if (!m) {
    m = toonUnique({ ...opts, color: hex });
    cache.set(key, m);
  }
  return m;
}

const converted = new WeakMap<THREE.Material, THREE.Material>();

/** Swaps every standard material under `root` (a loaded model) for its toon equivalent, in place. */
export function toonifyTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const swap = (src: THREE.Material): THREE.Material => {
      const s = src as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial) return src;
      let t = converted.get(src);
      if (!t) {
        t = toonUnique({
          color: s.color,
          map: s.map,
          emissive: s.emissive.getHex(),
          emissiveIntensity: s.emissiveIntensity,
          emissiveMap: s.emissiveMap,
          transparent: s.transparent,
          opacity: s.opacity,
          alphaTest: s.alphaTest,
          side: s.side,
        });
        t.name = s.name;
        converted.set(src, t);
      }
      return t;
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
}
