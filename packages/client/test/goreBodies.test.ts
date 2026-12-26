import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { BODY_SCALE, forwardKinematics, hitVolumes, HIT_PARTS, POSES } from '@ci/sim';
import { holesIn } from '../src/render/clothHoles';
import { createGore } from '../src/render/gore';
import { isCloth } from '../src/render/clothHoles';
import { createGroundLimbs } from '../src/render/groundLimbs';
import { createHumanView, type HumanColors, type HumanView } from '../src/render/humanView';
import { createSculptBody, setSculptQuality, Slot } from '../src/render/sculpt';

// The marks on walls and cars need a browser canvas; bodies do not.
vi.mock('../src/render/impacts', () => ({
  createImpacts: () => ({ count: () => 0, reset: () => {}, update: () => {} }),
}));

/**
 * Eric, Dec 23: "make sure gore works for everything". Every part of every kind of body, shot through the
 * game's own gore code.
 */
const look: HumanColors = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
beforeAll(() => setSculptQuality('low'));
afterAll(() => setSculptQuality('high'));

function person(more: Partial<HumanColors> = {}): { v: HumanView; scene: THREE.Scene } {
  const scene = new THREE.Scene();
  const v = createHumanView({ ...look, ...more }, scene);
  v.applyPose(POSES.idle);
  v.root.updateMatrixWorld(true);
  return { v, scene };
}
const gores = new WeakMap<THREE.Scene, ReturnType<typeof createGore>>();
const goreOf = (scene: THREE.Scene) => {
  let g = gores.get(scene);
  if (!g) gores.set(scene, (g = createGore(scene, () => 1)));
  return g;
};
/** A round from the front at a spot on a part (its own space). */
function shoot(v: HumanView, scene: THREE.Scene, part: number, at: [number, number, number], t = 5): void {
  const spec = HIT_PARTS[part]!;
  const pivot = v.pivots[spec.pivot]!;
  const p = pivot.localToWorld(new THREE.Vector3(...at));
  const local = pivot.worldToLocal(p.clone()).multiplyScalar(BODY_SCALE);
  goreOf(scene).applyEvent(
    {
      t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      o: { x: 0, y: 1, z: 4 },
      dir: { x: 0, y: 0, z: -1 },
      hit: { kind: 'driver', zone: spec.zone, part, local, p, n: { x: 0, y: 0, z: 1 } },
    } as unknown as SimEvent,
    v,
    true,
  );
  v.update(t);
}
const partMesh = (v: HumanView, name: string) =>
  v.pivots[name as 'handL']!.children.find((c) => v.bodyMeshes.includes(c as THREE.Mesh)) as THREE.Mesh;
const corners = (m: THREE.Mesh) => m.geometry.getAttribute('position').count;
const shape = (m: THREE.Mesh) => Array.from(m.geometry.getAttribute('position').array).join();

describe('gore on every body', () => {
  it('a round in the hand leaves a hole in the hand', () => {
    const { v, scene } = person();
    const before = shape(partMesh(v, 'handL'));
    shoot(v, scene, 4, [0, -0.29, 0.1]);
    expect(shape(partMesh(v, 'handL'))).not.toBe(before);
  });

  it('a round in the shoe marks the shoe, whatever shoe it is, and a second one there digs it', () => {
    for (const more of [{}, { outfit: 'suit' }, { outfit: 'robe', sex: 'f' }, { barefoot: true }] as const) {
      const { v, scene } = person(more);
      const shoe = partMesh(v, 'kneeL');
      const [paint, before] = [shoe.material, shape(shoe)];
      shoot(v, scene, 8, [0, -0.25, 0.24]);
      // One handgun hole is too small to dig: it is drawn on (dots.ts).
      expect(shoe.material, JSON.stringify(more)).not.toBe(paint);
      for (let i = 0; i < 3; i++) shoot(v, scene, 8, [0, -0.25, 0.24], 6 + i);
      expect(shape(shoe), JSON.stringify(more)).not.toBe(before);
      v.heal();
      expect(shoe.material).toBe(paint);
      expect(shape(shoe)).toBe(before);
    }
  });

  it('a hole in a leg is round, not a slit', () => {
    const pivots = { neck: new THREE.Group(), kneeL: new THREE.Group() };
    const body = createSculptBody(look, pivots);
    const mesh = body.meshes.find((m) => m.parent === pivots.kneeL)!;
    const whole = new Set<string>();
    const key = (p: THREE.BufferAttribute, i: number) =>
      [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(4)).join();
    const was = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < was.count; i++) whole.add(key(was, i));
    const skin = body.probe('kneeL', { x: 0, y: -0.1, z: 0.5 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    body.carve('kneeL', skin, 0.05, 3);
    const box = new THREE.Box3();
    const now = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < now.count; i++)
      if (!whole.has(key(now, i))) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(now, i));
    const size = box.getSize(new THREE.Vector3()).multiply(mesh.scale);
    expect(size.y / size.x).toBeGreaterThan(0.7);
    expect(size.y / size.x).toBeLessThan(1.4);
  });

  it('a robe or an apron keeps its skirt when it is shot, with a hole in it', () => {
    for (const more of [{ outfit: 'robe', sex: 'f' }, { outfit: 'apron' }] as const) {
      const { v, scene } = person(more);
      const skirt = v.pivots.hips!.children.find(
        (c) => isCloth(c as THREE.Mesh) && v.bodyMeshes.includes(c as THREE.Mesh),
      ) as THREE.Mesh;
      const plain = skirt.material;
      shoot(v, scene, 2, [0.04, -0.12, 0.25]);
      expect(skirt.scale.x, more.outfit).toBeGreaterThan(0.5);
      expect(skirt.material, more.outfit).not.toBe(plain);
      v.heal();
      expect(skirt.material).toBe(plain);
    }
  });

  it('a lost leg lies there with its own shoe on, and the stump is at the knee', () => {
    const scene = new THREE.Scene();
    const ground = createGroundLimbs(scene);
    ground.apply([{ limb: 'legL', at: { x: 1, z: 2 }, ry: 0.4, look: { ...look, outfit: 'suit' } }]);
    const box = new THREE.Box3().setFromObject(ground.group);
    expect(box.min.y).toBeGreaterThan(-0.02);
    let corners = 0;
    ground.group.traverse((o) => {
      const p = (o as THREE.Mesh).geometry?.getAttribute('position');
      if (p) corners = Math.max(corners, p.count);
    });
    expect(corners).toBeGreaterThan(400); // the sculpted leg, not a plain capsule
    ground.apply([]);
    expect(ground.group.children.length).toBe(0);

    const { v } = person();
    v.setLost([{ limb: 'legL' }]);
    const stump = v.pivots.hipL!.children.find((c) => c.name === 'stump')!;
    expect(stump.position.y).toBeLessThan(-0.2);
  });

  it('what flies off has the colour of what was hit', () => {
    const { v } = person();
    const spot = v.probe('kneeL', { x: 0, y: -0.27, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    const thigh = v.probe('hipL', { x: 0, y: -0.1, z: 0.6 }, { x: 0, y: 0, z: -1 }, 1).enter!;
    expect(v.colorAt('kneeL', spot)).not.toBeNull();
    expect(v.colorAt('kneeL', spot)).not.toBe(v.colorAt('hipL', thigh));
  });

  it('thirty rounds in one body, then a new body: nothing is left over', () => {
    const { v, scene } = person({ outfit: 'robe', sex: 'f' });
    // The face is left out: it is alive, and changes shape by itself.
    const body = () => v.bodyMeshes.slice(0, 13).map(corners);
    const before = body();
    for (let i = 0; i < 30; i++) shoot(v, scene, i % HIT_PARTS.length, [0.02, -0.06, 0.12], 5 + i);
    v.heal();
    expect(body()).toEqual(before);
  });
});

describe('shoes', () => {
  it('the toes can be shot', () => {
    const vol = hitVolumes(forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0));
    for (const part of [8, 10]) {
      const shoe = vol.filter((h) => h.part === part);
      const front = Math.max(...shoe.map((h) => Math.max(h.a.z, h.b.z) + h.r));
      expect(front).toBeGreaterThan(0.23);
    }
  });

  it('sandals, flip-flops and a sock are part of the foot, and come off again', () => {
    const { v } = person({ barefoot: true });
    const bare = corners(partMesh(v, 'kneeL'));
    const other = corners(partMesh(v, 'kneeR'));
    v.carry.wear(['flipFlopL']);
    expect(corners(partMesh(v, 'kneeL'))).not.toBe(bare);
    expect(corners(partMesh(v, 'kneeR'))).toBe(other);
    v.carry.wear(undefined);
    expect(corners(partMesh(v, 'kneeL'))).toBe(bare);
    expect(Slot.strap).toBeGreaterThan(0);
  });

  // Found by a second pair of eyes on Dec 23: holes wait their turn to be drawn, one part a frame.
  it('healed right after a hit, the holes do not grow back', () => {
    const { v, scene } = person();
    const body = () => v.bodyMeshes.slice(0, 13).map(corners);
    const before = body();
    for (const part of [1, 2, 7, 8]) shoot(v, scene, part, [0.02, -0.05, 0.2]);
    v.heal();
    for (let i = 0; i < 12; i++) v.update(6 + i / 30);
    expect(body()).toEqual(before);
  });

  it('jumping the video to after a shot shows every hole at once', () => {
    const { v } = person();
    const parts = ['spine', 'hips', 'hipL', 'hipR', 'kneeL'] as const;
    v.update(5);
    v.heal();
    const before = parts.map((n) => shape(partMesh(v, n)));
    for (const n of parts) v.carve(n, { x: 0, y: n === 'spine' ? 0.1 : -0.1, z: 0.12 }, 0.07, 3, true);
    v.update(9);
    parts.forEach((n, i) => expect(shape(partMesh(v, n)), n).not.toBe(before[i]));
  });

  it('taking off headphones leaves the wounds alone', () => {
    const { v, scene } = person();
    v.carry.wear(['sandalL', 'headphones']);
    shoot(v, scene, 1, [0.02, 0.1, 0.25]);
    const mesh = partMesh(v, 'spine');
    v.carry.wear(['sandalL']);
    expect(partMesh(v, 'spine')).toBe(mesh);
  });

  it('a hole in an apron keeps its size and place when the heads go big', () => {
    const { v, scene } = person({ outfit: 'apron' });
    shoot(v, scene, 7, [0.02, -0.12, 0.25]);
    const cloth = () => v.bodyMeshes.filter((m) => holesIn(m));
    expect(cloth()).toHaveLength(1);
    v.setBig(true);
    const m = cloth()[0]!;
    const s = {
      uniforms: {} as Record<string, { value: THREE.Vector3 }>,
      vertexShader: '',
      fragmentShader: '',
    };
    (m.material as THREE.Material).onBeforeCompile(s as never, null as never);
    expect(s.uniforms.uHoleSize!.value.toArray()).toEqual(m.scale.toArray());
  });
});
