import * as THREE from 'three';
import type { ModId } from '@ci/sim';

/**
 * The game-wide "chunky faceted" look: toon-stepped lighting, flat-shaded facets, saturated colour
 * and (in the post pass) thin navy depth-edge outlines. Everything that draws a surface goes through
 * here so the world reads as one piece.
 */

/** Outline colour, also used by the post pass. */
export const OUTLINE_HEX = 0x141a2e;

/** Global night-lighting multipliers (applied to every level's env so levels need no edits). */
export const STYLE_LIGHT = {
  hemiIntensity: 2.0,
  hemiSkyMix: 0.9,
  hemiSky: 0x8fa0e0,
  fogDensity: 0.62,
  /** Levels were authored dark for the old look: surfaces are lifted a little, flattened noise a lot. */
  albedoGain: 1.7,
  flatGain: 4.5,
  albedoCap: 0.6,
};

/**
 * A shift modifier's night: colours and gains applied on top of a level's own (and the chunky
 * style's) lighting. Same lights, different numbers, so no new shader programs.
 */
export type NightLook = {
  background: number;
  fog: number;
  /** 0-1: how far the fog colour moves toward `fog`. */
  fogMix: number;
  fogGain: number;
  sky: number;
  skyMix: number;
  hemiGain: number;
  moon: number;
  moonGain: number;
  /** Falling rain streaks around the camera. */
  rain?: boolean;
};
export const NIGHT_LOOKS = {
  /** Heatwave: a brighter, hazy orange night. */
  heat: {
    background: 0x1c0d07,
    fog: 0x4a2410,
    fogMix: 0.8,
    fogGain: 0.8,
    sky: 0xffa869,
    skyMix: 0.72,
    hemiGain: 1.3,
    moon: 0xffbe85,
    moonGain: 2.2,
  },
  /** Full Moon: a big silver moon, cold and bright. */
  moon: {
    background: 0x050a1a,
    fog: 0x16213d,
    fogMix: 0.6,
    fogGain: 0.85,
    sky: 0xb4c6ff,
    skyMix: 0.6,
    hemiGain: 1.2,
    moon: 0xe3ecff,
    moonGain: 3.1,
  },
  /** Rain Night: a low, wet, blue-grey night with thick haze and no moon to speak of. */
  rain: {
    background: 0x0a0f16,
    fog: 0x2a3644,
    fogMix: 0.85,
    fogGain: 1.45,
    sky: 0x7d8ea6,
    skyMix: 0.55,
    hemiGain: 0.95,
    moon: 0x9fb0c8,
    moonGain: 0.9,
    rain: true,
  },
} satisfies Record<string, NightLook>;

/** The night a set of shift modifiers asks for: heatwave, then rain, then a full moon. */
export const lookFor = (mods: readonly ModId[] | undefined): NightLook | null =>
  mods?.includes('heatwave')
    ? NIGHT_LOOKS.heat
    : mods?.includes('rain')
      ? NIGHT_LOOKS.rain
      : mods?.includes('fullMoon')
        ? NIGHT_LOOKS.moon
        : null;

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
