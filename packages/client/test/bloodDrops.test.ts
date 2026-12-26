import * as THREE from 'three';
import { expect, test } from 'vitest';
import { roundDrops } from '../src/render/gore';

/** On the log's list of known problems (Dec 26): blood close to the lens showed as big red squares. */
test('drops of blood in the air are cut round, and never fill the lens', () => {
  const m = new THREE.PointsMaterial();
  roundDrops(m);
  const s = { ...THREE.ShaderLib.points, uniforms: {} };
  m.onBeforeCompile(s as never, null as never);
  expect(s.fragmentShader).toContain('length(gl_PointCoord - 0.5) > 0.5) discard');
  expect(s.vertexShader).toMatch(/gl_PointSize = min\(gl_PointSize, scale/);
});
