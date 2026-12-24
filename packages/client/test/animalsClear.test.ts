import { readFileSync } from 'node:fs';
import type { Level } from '@ci/shared';
import { CRITTER_POSE as P } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createDogView, loadDog, type DogMode, type DogView } from '../src/render/dogView';
import { createRaccoonView, type RaccoonView } from '../src/render/raccoonView';
import { groundY, setTerrain } from '../src/render/terrain';

/** Eric, Dec 24: nothing goes through the ground. Measured on the skin that is drawn, not on the joints. */
const v = new THREE.Vector3();
/** How far the deepest corner of the dog's drawn skin is under the ground (cm). */
function dogDeep(root: THREE.Object3D): number {
  let deep = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    m.skeleton.update();
    for (let i = 0; i < m.geometry.attributes.position!.count; i += 9) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      deep = Math.max(deep, groundY(v.x, v.z) - v.y);
    }
  });
  return deep * 100;
}
/** The same for every raccoon, worked out from the table of bones the graphics card reads. */
function raccoonsDeep(scene: THREE.Object3D, burst: boolean): number {
  let deep = 0;
  for (const c of scene.children) {
    if (c.name !== 'raccoons') continue;
    const m = c as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '' };
    m.material.onBeforeCompile(shader as never, null as never);
    const { data, width } = (shader.uniforms.bones!.value as THREE.DataTexture).image as unknown as {
      data: Float32Array;
      width: number;
    };
    const a = m.geometry.attributes;
    for (let n = 0; n < m.geometry.instanceCount; n++)
      for (let i = 0; i < a.position!.count; i += 7) {
        // Blown apart, the body itself is not drawn.
        if (burst && a.kind!.getX(i) < 0.5) continue;
        const at = [0, 0, 0];
        for (let k = 0; k < 4; k++)
          for (let r = 0; r < 3; r++) {
            const s = (a.iRow!.getX(n) * width + a.bone!.getComponent(i, k) * 3 + r) * 4;
            v.fromBufferAttribute(a.position!, i);
            const y = data[s]! * v.x + data[s + 1]! * v.y + data[s + 2]! * v.z + data[s + 3]!;
            at[r]! += a.boneW!.getComponent(i, k) * y;
          }
        deep = Math.max(deep, groundY(at[0]!, at[2]!) - at[1]!);
      }
  }
  return deep * 100;
}

const hill = CATALOG.levels.hillside!;
/** A gentle slope on the hillside level (7 in 100). */
const SLOPE = { x: 14, z: 10 };
const flat = {} as Level;

describe('the animals stay out of the ground', () => {
  let scene: THREE.Scene;
  let raccoons: RaccoonView;
  beforeAll(async () => {
    const f = readFileSync(new URL('../public/models/k9.bin', import.meta.url));
    const buf = f.buffer.slice(f.byteOffset, f.byteOffset + f.length);
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(buf) }));
    const pen: object = new Proxy({}, { get: () => () => pen, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    await loadDog();
    scene = new THREE.Scene();
    raccoons = createRaccoonView(scene);
  }, 60_000);
  afterAll(() => {
    raccoons.dispose();
    setTerrain(flat);
    vi.unstubAllGlobals();
  });
  const dogAt = async (level: Level): Promise<DogView> => {
    setTerrain(level);
    const d = createDogView();
    await new Promise((r) => setTimeout(r, 0));
    return d;
  };
  /** As `views.ts` does it: the view, then the lift to the ground where the rules have him. */
  const put = (d: DogView, t: number, mode: DogMode, x: number, z: number) => {
    d.update(t, mode, { x, z, yaw: 0 });
    d.root.position.y += groundY(x, z);
  };

  // Before the fix, in this order: 4.4 cm, 15.5 (his nose, following a trail), 1.1, 10.3 and 2.9.
  it.each([
    ['sniff', 1.1, flat, 1],
    ['sniff', 3, flat, 2],
    ['walk', 2.6, flat, 1],
    ['walk', 6.6, hill, 3],
    ['sit', 0, hill, 2],
  ] as const)('the K9: %s at %s m/s', async (mode, speed, level, most) => {
    const d = await dogAt(level);
    let deep = 0;
    for (let i = 0; i < 180; i++) {
      put(d, i / 60, mode, SLOPE.x, SLOPE.z + speed * (i / 60 - 1.5));
      if (i > 20 && i % 6 === 0) deep = Math.max(deep, dogDeep(d.root));
    }
    d.dispose();
    expect(deep).toBeLessThan(most);
  });

  // Before: 13.5 cm on flat ground (his head), 14.8 cm on the slope.
  it.each([
    ['flat ground', flat],
    ['a slope', hill],
  ] as const)('the K9 falls and lies on %s', async (_n, level) => {
    let deep = 0;
    for (const [part, by] of [
      ['leg3', 'car'],
      ['leg0', 'gun'],
      ['head', 'gun'],
      ['body', 'shotgun'],
    ] as const) {
      const d = await dogAt(level);
      for (let i = 0; i < 300; i++) {
        const t = i / 60;
        if (i === 31)
          d.hit({ type: 'k9Hit', t, by, part, from: 'officer', dead: true, p: { ...SLOPE, y: 0.4 }, dir: { x: 0.8, y: 0, z: 0.6 } }); // prettier-ignore
        put(d, t, i > 30 ? 'dead' : 'stand', SLOPE.x, SLOPE.z);
        if (i > 31 && i % 10 === 0) deep = Math.max(deep, dogDeep(d.root));
      }
      d.dispose();
    }
    expect(deep).toBeLessThan(2.6);
  });

  // Before, in this order: 2.1 cm, 4.4, 3.8, 11.3, 10.8 and 7.2.
  it.each([
    ['run', flat, 1],
    ['run', hill, 3],
    ['wind', flat, 2],
    ['dead', flat, 1.5],
    ['dead', hill, 1.5],
    ['burst', flat, 2],
  ] as const)('raccoons: %s', (pose, level, most) => {
    setTerrain(level);
    // eslint-disable-next-line prefer-spread -- the view has a method of that name
    raccoons.apply(undefined, 0);
    const lying = pose === 'dead' || pose === 'burst';
    let deep = 0;
    for (let i = 0; i < 200; i++) {
      const t = i / 60;
      const up: number[] = [];
      for (let id = 0; id < 6; id++) {
        const z = SLOPE.z + (pose === 'run' ? 4 * (Math.floor(i / 6) / 10 - 1.5) : 0);
        const x = SLOPE.x + id * 0.7 - 2;
        up.push(id, x, 0, z, 1.57 * (id % 2), lying && t < 0.5 ? P.sit : P[pose], 0.82 + id * 0.08);
        if (lying && i === 30)
          raccoons.hit({ type: 'critterHit', n: id, t, by: 'car', dead: true, p: { x, y: 0.2, z }, dir: { x: 0.8, y: 0.1, z: 0.6 }, size: 1 }); // prettier-ignore
      }
      raccoons.apply({ up, dead: [] }, t);
      if (i > 20 && i % 8 === 0) deep = Math.max(deep, raccoonsDeep(scene, pose === 'burst'));
    }
    expect(deep).toBeLessThan(most);
  });
});
