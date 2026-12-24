/**
 * A soft light on people from the bodycam itself, so the face you are talking to can be read at night.
 * It is worked out in the material (no real light, no shadow map, nothing else in the scene changes):
 * from up and to the left of the lens, in the same hard steps as every other light, gone by nine metres.
 * By day it only lifts the side in shade a little.
 *
 * `noSelfShadow` is for heads: hair, brows and hats threw the whole face into their own shadow. Things
 * further off than half a metre (a wall, a roof, another person) still do.
 */
import * as THREE from 'three';
import { setFlat } from './style';
import { litLevel } from './timeOfDay';

const fill = { value: 0 };
const NIGHT = 0.32;
const DAY = 0.1;
/** Once per picture: how strong it is for the time of day being drawn. */
export function setBodyLight(on = true): void {
  fill.value = on ? DAY + (NIGHT - DAY) * litLevel() : 0;
}

/**
 * How far the bodycam has turned itself up. In a dark street that is a lot, and a face in a lamp or the
 * flashlight then went past white and lost its eyes and mouth. What people wear and are is rolled off
 * softly below white instead (from KNEE, never over TOP), with its colour kept.
 */
const camera = { value: 0 };
export function setBodyExposure(exposure: number): void {
  camera.value = exposure;
}
export const KNEE = 0.4;
export const TOP = 0.75;
/** The same sum as the shader's: how bright `x` (already times the exposure) may come out. */
export const rollOff = (x: number): number =>
  x <= KNEE ? x : KNEE + (TOP - KNEE) * (1 - Math.exp(-(x - KNEE) / (TOP - KNEE)));

/** Puts the bodycam's light on a material only people wear. Call it once, before the first picture. */
export function bodyLit<T extends THREE.Material>(mat: T): T {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.uniforms.uBodyLight = fill;
    s.uniforms.uBodyCam = camera;
    s.fragmentShader =
      'uniform float uBodyLight, uBodyCam;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{ float far = length(vViewPosition);
  float d = dot(normalize(normal), normalize(vec3(-.55, .5, .15) + vViewPosition));
  float step3 = .35 + .4 * smoothstep(.05, .09, d) + .25 * smoothstep(.55, .59, d);
  outgoingLight += diffuseColor.rgb * vec3(1., .93, .84) * uBodyLight * step3 * (1. - smoothstep(2.5, 9., far));
  float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) * uBodyCam;
  if (top > ${KNEE.toFixed(3)}) outgoingLight *= (${TOP.toFixed(3)} - ${(TOP - KNEE).toFixed(3)} * exp((${KNEE.toFixed(3)} - top) / ${(TOP - KNEE).toFixed(3)})) / top; }
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => key + '/lit';
  return mat;
}

/** The same for a material the town may share: a copy of its own, for people only. */
export function ownLit(mat: THREE.MeshToonMaterial): THREE.MeshToonMaterial {
  const own = mat.clone();
  setFlat(own, !!(mat as THREE.Material & { flatShading?: boolean }).flatShading); // clone() leaves this out
  return bodyLit(own);
}

const REACH = 0.45;
/** The biggest step the sun's shadow box takes from near to far (levelView.ts). */
const SUN_BOX = 259;
/** Vertex code that brings a spot on the head `REACH` metres nearer every light when it looks for shadow. */
export const noSelfShadow = (vertexShader: string): string =>
  vertexShader.replace(
    '#include <shadowmap_vertex>',
    `#include <shadowmap_vertex>
#if defined( USE_SHADOWMAP )
  #if NUM_DIR_LIGHT_SHADOWS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      vDirectionalShadowCoord[ i ].z -= ${(REACH / SUN_BOX).toFixed(6)};
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHT_SHADOWS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
      vPointShadowCoord[ i ].xyz *= max( .1, 1. - ${REACH} / max( .01, length( vPointShadowCoord[ i ].xyz ) ) );
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHT_COORDS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
      vSpotLightCoord[ i ].z -= ${(0.5 * REACH).toFixed(4)} / max( .3, vSpotLightCoord[ i ].w );
    }
    #pragma unroll_loop_end
  #endif
#endif`,
  );
