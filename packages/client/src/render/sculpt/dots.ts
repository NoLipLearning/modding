import * as THREE from 'three';
import { BODY_SCALE } from '@ci/sim';

/**
 * Handgun holes on arms, legs and hips. Those parts are sculpted too coarsely for a hole of a few
 * centimetres to be dug (it came out as a square red patch), so it is drawn on the skin or the cloth pixel
 * by pixel: a dark hole, a wet ring, a ragged stain and a run toward the ground. Once rounds in the same
 * place make it big enough it is dug like any other wound (`carve` in body.ts).
 */
const MAX = 8;
/** Holes nearer than this are one hole (metres). */
const SAME = 0.03;
/** How long the blood takes to soak out and run (seconds). */
const SPREAD = 8;

export type Dots = {
  material: THREE.MeshToonMaterial;
  /** `at` on the part as sculpted, `r` in metres. */
  add(at: THREE.Vector3Like, r: number, t: number): void;
  update(t: number, down: THREE.Vector3): void;
  count(): number;
};

export function createDots(material: THREE.MeshToonMaterial, scale: THREE.Vector3): Dots {
  const at = Array.from({ length: MAX }, () => new THREE.Vector4());
  const age = new Float32Array(MAX).fill(-1);
  const born = new Float32Array(MAX);
  const count = { value: 0 };
  const gravity = new THREE.Vector3(0, -1, 0);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  let next = 0;
  material.onBeforeCompile = (s, r) => {
    before.call(material, s, r);
    s.uniforms.dotAt = { value: at };
    s.uniforms.dotAge = { value: age };
    s.uniforms.dotN = count;
    s.uniforms.dotDown = { value: gravity };
    s.uniforms.dotScale = { value: scale }; // live: a big head's body is scaled after this
    s.vertexShader =
      'varying vec3 vDot;\nuniform vec3 dotScale;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n vDot = position * dotScale * ${BODY_SCALE.toFixed(5)};`,
      );
    s.fragmentShader =
      HEAD +
      s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + DRAW);
  };
  material.customProgramCacheKey = () => key + '/dots';
  const p = new THREE.Vector3();
  return {
    material,
    add(spot, r, t) {
      p.set(spot.x, spot.y, spot.z).multiply(scale).multiplyScalar(BODY_SCALE);
      for (let i = 0; i < count.value; i++) {
        const o = at[i]!;
        if (Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) > SAME) continue;
        o.w = Math.max(o.w, r);
        return;
      }
      const i = next++ % MAX;
      at[i]!.set(p.x, p.y, p.z, r);
      born[i] = t;
      age[i] = 0;
      count.value = Math.min(MAX, next);
    },
    update(t, down) {
      gravity.copy(down);
      for (let i = 0; i < count.value; i++)
        age[i] = t < born[i]! - 0.01 ? -1 : Math.min(1, (t - born[i]!) / SPREAD);
    },
    count: () => count.value,
  };
}

const HEAD = `
varying vec3 vDot;
uniform vec4 dotAt[${MAX}];
uniform float dotAge[${MAX}];
uniform int dotN;
uniform vec3 dotDown;
float dotRnd(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float dotNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(dotRnd(i), dotRnd(i + vec3(1,0,0)), f.x), mix(dotRnd(i + vec3(0,1,0)), dotRnd(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(dotRnd(i + vec3(0,0,1)), dotRnd(i + vec3(1,0,1)), f.x), mix(dotRnd(i + vec3(0,1,1)), dotRnd(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
`;
const DRAW = `
{ float hole = 0., ring = 0., soak = 0.;
  float rag = dotNoise(vDot * 170.) - .5, wide = dotNoise(vDot * 60.) - .5;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= dotN) break;
    if (dotAge[i] < 0.) continue;
    float r = dotAt[i].w, old = sqrt(dotAge[i]);
    vec3 q = vDot - dotAt[i].xyz;
    float d = length(q);
    if (d > .4) continue;
    float e = d / r + rag * .5;
    hole = max(hole, 1. - smoothstep(.62, .8, e));
    ring = max(ring, 1. - smoothstep(1.15, 1.45, e));
    soak = max(soak, 1. - smoothstep(.85, 1.1, (d / r + wide * 1.1) / (1.5 + .9 * old)));
    // One run of blood, thinner as it goes.
    float along = dot(q, dotDown), far = r * (1.5 + 7. * old);
    if (along > 0. && along < far) {
      float off = length(q - dotDown * along) + wide * .006;
      soak = max(soak, 1. - smoothstep(.75, 1., off / (r * .42 * (1. - .6 * along / far))));
    }
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .006, .008), soak * .92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .012, .012), ring);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .001, .001), hole); }
`;
