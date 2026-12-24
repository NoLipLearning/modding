import { expect, test } from 'vitest';
import * as THREE from 'three';
import { bodyLit, KNEE, rollOff, TOP } from '../src/render/bodyLight';

/** Dec 24: at dusk and at night the patrol car's lamps burned faces out to plain white. */
test('light on people is left alone when it is dim, and never reaches white however strong it is', () => {
  for (const x of [0, 0.1, KNEE]) expect(rollOff(x)).toBe(x);
  let last = 0;
  for (let x = 0.01; x < 60; x *= 1.2) {
    // Still brighter in more light, so a face keeps its shape.
    expect(rollOff(x)).toBeGreaterThanOrEqual(last);
    expect(rollOff(x)).toBeLessThanOrEqual(TOP);
    last = rollOff(x);
  }
  expect(TOP).toBeLessThan(0.8);
});

test('the roll-off is in what people are drawn with, as the last thing done to the light', () => {
  const shader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: '',
    fragmentShader: 'void main() {\n#include <opaque_fragment>\n}',
  };
  const mat = bodyLit(new THREE.MeshToonMaterial());
  mat.onBeforeCompile(shader as never, null as never);
  expect(shader.uniforms.uBodyCam).toBeDefined();
  const f = shader.fragmentShader;
  expect(f.indexOf('* uBodyCam')).toBeGreaterThan(f.indexOf('outgoingLight +='));
  expect(f.indexOf('#include <opaque_fragment>')).toBeGreaterThan(f.indexOf('outgoingLight *='));
});
