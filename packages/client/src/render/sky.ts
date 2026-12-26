import * as THREE from 'three';
import type { NightLook } from './style';

/**
 * The sky (night, or a shift's day and dusk): a gradient from a deep blue overhead to a hazy horizon with a warm band of town
 * glow, stars, the moon with its halo, and a far-off tree line with the odd building, water tower
 * and lit window on it. All one shader on one inside-out sphere that sits on the far plane and
 * moves with the camera, so the town never ends in a black void. The fog uses the horizon colour,
 * so streets fade into the haze instead of into black.
 */
export type SkyColors = {
  zenith: number;
  horizon: number;
  /** The warm light-pollution band just above the horizon. */
  glow: number;
  /** The distant tree line and skyline. */
  ridge: number;
  moon: number;
  /** 0-1: how many stars show (rain hides them). */
  stars: number;
  /** 0-2: moon disc and halo brightness. */
  moonGain: number;
  /** The disc is the sun (bigger, with a wide glare) rather than the moon. */
  sun?: boolean;
  /** 0-1: chunky clouds drifting across the sky, and their colour. */
  clouds?: number;
  cloud?: number;
  /** 0-1: how many windows on the far skyline are lit. */
  lit?: number;
};

/** The usual night. */
export const NIGHT_SKY: SkyColors = {
  zenith: 0x03050f,
  horizon: 0x131a33,
  glow: 0x46302f,
  ridge: 0x080b18,
  moon: 0xdfe6ff,
  stars: 1,
  moonGain: 1,
};

/** About 2 p.m.: a clear blue sky, white clouds, a pale haze at the horizon and the sun. */
export const DAY_SKY: SkyColors = {
  zenith: 0x2d72d2,
  horizon: 0xb4d6f0,
  glow: 0x000000,
  ridge: 0x5e7a72,
  moon: 0xfff6e0,
  stars: 0,
  moonGain: 1.3,
  sun: true,
  clouds: 0.85,
  cloud: 0xf4f6fa,
  lit: 0,
};

/** About 7 p.m.: orange at the horizon going purple overhead, the town a dark shape against it. */
export const DUSK_SKY: SkyColors = {
  zenith: 0x2c2a5e,
  horizon: 0xf0925a,
  glow: 0x7a2a20,
  ridge: 0x1c1626,
  moon: 0xffb070,
  stars: 0.15,
  moonGain: 1.5,
  sun: true,
  clouds: 0.6,
  cloud: 0xc47a86,
  lit: 0.6,
};

/** The sky for a shift modifier's night (heatwave, rain, full moon). */
export function skyFor(look: NightLook | null | undefined): SkyColors {
  if (!look) return NIGHT_SKY;
  const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
  const rain = !!look.rain;
  return {
    zenith: mix(NIGHT_SKY.zenith, look.background, 0.7),
    horizon: mix(NIGHT_SKY.horizon, look.fog, 0.75),
    glow: mix(NIGHT_SKY.glow, look.sky, rain ? 0.2 : 0.45),
    ridge: mix(NIGHT_SKY.ridge, look.background, 0.5),
    moon: look.moon,
    stars: rain ? 0 : look.moonGain > 2.5 ? 0.6 : 1,
    moonGain: rain ? 0.15 : Math.min(2, look.moonGain / 1.6),
  };
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 300.0, 1.0);
  gl_Position = p.xyww;
  gl_Position.z = p.w * 0.99999;
}`;

const FRAG = /* glsl */ `
uniform vec3 uZenith, uHorizon, uGlow, uRidge, uMoon, uMoonDir, uCloud;
uniform float uStars, uMoonGain, uSun, uClouds, uLit, uTime;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float hash1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
// Both noises start again after laps cells, so a pattern that goes round the whole sky meets itself without a cut.
float vnoise(vec2 p, float laps) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, laps), x1 = mod(i.x + 1.0, laps);
  float a = hash(vec3(x0, i.y, 0.0)), b = hash(vec3(x1, i.y, 0.0));
  float c = hash(vec3(x0, i.y + 1.0, 0.0)), e = hash(vec3(x1, i.y + 1.0, 0.0));
  return mix(mix(a, b, f.x), mix(c, e, f.x), f.y);
}
float noise1(float x, float laps) {
  float i = floor(x); float f = fract(x);
  return mix(hash1(mod(i, laps)), hash1(mod(i + 1.0, laps)), f * f * (3.0 - 2.0 * f));
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  // Which way we look, 0 to 1 all the way round. Only ever multiply it by whole numbers: anything else leaves a cut.
  float turn = atan(d.z, d.x) / 6.28318530718 + 0.5;
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.6, h));
  col += uGlow * exp(-max(h, 0.0) * 9.0) * 0.9;
  // Stars: a few cells of a 3D grid on the sphere hold one; fewer near the hazy horizon.
  vec3 p = d * 220.0;
  vec3 cell = floor(p);
  float r = hash(cell);
  if (r > 0.993 && h > 0.06) {
    float s = smoothstep(0.32, 0.0, length(fract(p) - 0.5));
    col += vec3(0.85, 0.9, 1.0) * s * uStars * (0.35 + 1.3 * (r - 0.993) / 0.007) * smoothstep(0.06, 0.3, h);
  }
  // Chunky clouds in two flat tones (toon), drifting slowly; thinner near the horizon.
  if (uClouds > 0.0 && h > 0.02) {
    float up = h * 4.5 / (h + 0.3);
    float n = vnoise(vec2(turn * 22.0 + uTime * 0.0048, up * 1.6), 22.0) * 0.62
      + vnoise(vec2(turn * 59.0 + uTime * 0.0129, up * 4.3) + 7.0, 59.0) * 0.38;
    float m = smoothstep(0.62, 0.65, n) * smoothstep(0.02, 0.14, h) * (1.0 - smoothstep(0.55, 0.85, h));
    vec3 cc = uCloud * mix(0.84, 1.0, step(0.72, n));
    col = mix(col, cc, m * uClouds);
  }
  // The moon (a disc with a soft halo), or the sun (bigger, with a wide glare).
  float md = dot(d, uMoonDir);
  if (uSun > 0.5)
    col += uMoon * uMoonGain * (smoothstep(0.9988, 0.9992, md) * 2.2 + pow(max(md, 0.0), 160.0) * 0.6 + pow(max(md, 0.0), 8.0) * 0.18);
  else
    col += uMoon * uMoonGain * (smoothstep(0.99955, 0.99975, md) * 1.6 + pow(max(md, 0.0), 400.0) * 0.5 + pow(max(md, 0.0), 24.0) * 0.12);
  // The far tree line, with blocks of buildings, a water tower and lit windows here and there.
  float seg = floor(turn * 239.0);
  float tree = 0.022 + 0.014 * noise1(turn * 57.0, 57.0) + 0.008 * noise1(turn * 195.0, 195.0) + 0.004 * noise1(turn * 609.0, 609.0);
  float b = hash1(seg + 17.0);
  float bldg = b > 0.86 ? 0.026 + 0.034 * hash1(seg + 3.0) : 0.0;
  float ridge = max(tree, bldg);
  float tower = 0.0;
  float ta = fract(turn * 8.0 + 0.2);
  if (abs(ta - 0.5) < 0.004) tower = 0.075;
  if (abs(ta - 0.5) < 0.012 && h > 0.068 && h < 0.09) tower = 0.09;
  ridge = max(ridge, tower);
  if (h < ridge) {
    vec3 rc = mix(uRidge, uHorizon, 0.25);
    if (bldg > tree && h < bldg) {
      vec2 w = vec2(fract(turn * 1673.0), fract(h * 160.0));
      float lit = step(0.8, hash(vec3(floor(turn * 1673.0), floor(h * 160.0), seg)));
      if (w.x > 0.3 && w.x < 0.7 && w.y > 0.35 && w.y < 0.7) rc += vec3(1.0, 0.75, 0.4) * lit * 0.35 * uLit;
    }
    col = rc;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/** The sky dome, and the colour the fog should use so the town fades into the horizon. */
export function buildSky(
  c: SkyColors,
  moonPos: { x: number; y: number; z: number },
): { mesh: THREE.Mesh; fog: THREE.Color } {
  const col = (hex: number) => new THREE.Color(hex);
  const moonDir = new THREE.Vector3(moonPos.x, Math.max(moonPos.y, 8), moonPos.z).normalize();
  // Keep the moon (or the sun) low enough to see from the street.
  moonDir.y = Math.min(moonDir.y, c.sun ? 0.55 : 0.42);
  moonDir.normalize();
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uZenith: { value: col(c.zenith) },
      uHorizon: { value: col(c.horizon) },
      uGlow: { value: col(c.glow) },
      uRidge: { value: col(c.ridge) },
      uMoon: { value: col(c.moon) },
      uMoonDir: { value: moonDir },
      uStars: { value: c.stars },
      uMoonGain: { value: c.moonGain },
      uSun: { value: c.sun ? 1 : 0 },
      uClouds: { value: c.clouds ?? 0 },
      uCloud: { value: col(c.cloud ?? 0xffffff) },
      uLit: { value: c.lit ?? 1 },
      uTime: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  if (c.clouds) mesh.onBeforeRender = () => (mat.uniforms.uTime!.value = performance.now() / 1000);
  // The haze matches the sky just above the horizon (at night with a little of the town glow in it).
  const fog = c.sun ? col(c.horizon) : col(c.horizon).lerp(col(c.glow), 0.18);
  return { mesh, fog };
}
