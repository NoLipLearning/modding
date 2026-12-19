import { expect, test } from 'vitest';
import { buildPalette, Slot, soakColors } from '../src/render/sculpt';
const palette = buildPalette({ skin: 0xc08a66, top: 0xd8b879, bottom: 0x333333, hair: 0x221100 });
const dye = (t: number, x: number, y: number, down = { x: 0, y: -1, z: 0 }) => {
  const color = new Float32Array([0.48, 0.32, 0.13]);
  soakColors(
    color,
    new Float32Array([x, y, 0]),
    new Float32Array([Slot.top, 0, 0]),
    [{ x: 0, y: 0, z: 0, t0: 1 }],
    palette,
    t,
    down,
  );
  return color;
};
test('no color change before the event when scrubbing', () => expect(dye(0.5, 0, 0)[0]).toBeCloseTo(0.48));
test('a wet center reads red on a light shirt and does not grow indefinitely', () => {
  const c = dye(5, 0, -0.05);
  expect(c[0]!).toBeGreaterThan(c[1]! * 4);
  expect(dye(11, 0, -0.05)).toEqual(dye(50, 0, -0.05));
});
test('spread follows local gravity and remains narrow across the fabric', () => {
  expect(dye(11, 0, -0.22)[1]!).toBeLessThan(0.2);
  expect(dye(11, 0.22, 0)[1]!).toBeCloseTo(0.32);
  expect(dye(11, 0.22, 0, { x: 1, y: 0, z: 0 })[1]!).toBeLessThan(0.2);
});

import * as THREE from 'three';
import { createFabricFlecks } from '../src/render/fabricFlecks';
test('cloth flecks stay pooled, fade and reset', () => {
  const scene = new THREE.Scene(),
    fx = createFabricFlecks(scene);
  const mesh = scene.children[0] as THREE.InstancedMesh;
  const fire = (amount: number) =>
    fx.start(new THREE.Vector3(), new THREE.Vector3(0, 0, 1), 5, 0xffcc00, amount);
  fire(0);
  fx.update(0.01);
  expect(mesh.count).toBe(0);
  for (let i = 0; i < 200; i++) fire(1);
  fx.update(0.01);
  expect(mesh.count).toBe(48);
  fx.update(0.4);
  expect(mesh.count).toBe(0);
  fire(1);
  fx.update(0.01);
  expect(mesh.count).toBe(10);
  fx.reset();
  expect(mesh.count).toBe(0);
});

import { createSculptBody, SEGMENTS } from '../src/render/sculpt';
import { createDetail, fabricMask, MAX_DETAIL, supportsDetail } from '../src/render/sculpt/clothDetail';
test('fabric coverage interpolates across the edge but leaves bare skin alone', () => {
  expect([...fabricMask(new Float32Array([Slot.top, Slot.skin, 0.25, Slot.skin, Slot.skin, 0]))]).toEqual([
    0.75, 0,
  ]);
  expect(supportsDetail(MAX_DETAIL)).toBe(true);
  expect(supportsDetail(MAX_DETAIL + 1)).toBe(false);
});
test('one detail material per affected torso is reused and released on healing', () => {
  const pivots: Record<string, THREE.Object3D> = {};
  for (const s of SEGMENTS) pivots[s.name] = new THREE.Group();
  const b = createSculptBody({ skin: 0xc68c64, top: 0xd8b879, bottom: 0x333333, hair: 0x221100 }, pivots);
  const torso = b.meshes[1]!;
  const original = torso.material;
  for (let i = 0; i < 12; i++) {
    b.carve('spine', new THREE.Vector3(0.07, 0.3, 0.14), 0.04, i);
    const mat = torso.material as THREE.Material;
    expect(mat).not.toBe(original);
    let disposed = 0;
    mat.addEventListener('dispose', () => disposed++);
    b.carve('spine', new THREE.Vector3(-0.07, 0.29, 0.13), 0.03, i + 41);
    expect(torso.material).toBe(mat);
    expect(torso.geometry.getAttribute('pdMask').count).toBe(torso.geometry.getAttribute('position').count);
    b.heal();
    expect(torso.material).toBe(original);
    expect(disposed).toBe(1);
  }
});
test('replay time drives stain ages and respects the shader budget', () => {
  const detail = createDetail(new THREE.MeshToonMaterial());
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>',
  };
  detail.material.onBeforeCompile(shader as never, {} as THREE.WebGLRenderer);
  const marks = Array.from({ length: 30 }, (_, i) => ({ x: i, y: 0, z: 0, t0: 4 }));
  for (const [t, age] of [
    [20, 1],
    [3, -1],
    [9, 0.5],
  ] as const) {
    detail.update(marks, t, new THREE.Vector3(0, -1, 0));
    expect(shader.uniforms.pdCount!.value).toBe(MAX_DETAIL);
    expect((shader.uniforms.pdCenters!.value as THREE.Vector4[])[0]!.w).toBe(age);
  }
});
