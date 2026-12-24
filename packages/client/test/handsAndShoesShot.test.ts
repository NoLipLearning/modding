import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { BODY_SCALE, forwardKinematics, hitVolumes, HIT_PARTS, POSES } from '@ci/sim';
import { lookFrom } from '../src/render/faceRig';
import { createGore } from '../src/render/gore';
import { createHumanView, type HumanView } from '../src/render/humanView';

// The marks on walls and cars need a browser canvas; bodies do not.
vi.mock('../src/render/impacts', () => ({
  createImpacts: () => ({ count: () => 0, reset: () => {}, update: () => {} }),
}));

/**
 * Eric, Dec 24: "are fingers and shoes also able to get shot, and are the bullet holes in people really
 * proportional to a handgun?" Rounds went through raised fingers, and a pistol dug a hole 20 cm wide.
 */
const LOOK = { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618 };
const live = (t: number) => ({ t, x: 0, z: 0, yaw: 0, face: 'calm', voice: 0, lookAt: null }) as never;
function person(pose: readonly number[], inCar = false): { v: HumanView; scene: THREE.Scene } {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(0, 1.4, 4);
  cam.updateMatrixWorld();
  lookFrom(cam);
  const scene = new THREE.Scene();
  const v = createHumanView(LOOK, scene);
  for (let i = 0; i < 20; i++) {
    v.applyLivePose([...pose], live(i / 30));
    v.root.position.y = 0;
    if (inCar) v.fitRoof(i / 30, true);
    v.update(i / 30);
  }
  v.root.updateMatrixWorld(true);
  return { v, scene };
}
const fingersOf = (v: HumanView, s: 'L' | 'R') =>
  v.pivots[`hand${s}`]!.children.find((o) => o.name === `fingers${s}`) as THREE.Mesh;
const shoeOf = (v: HumanView, s: 'L' | 'R') =>
  v.pivots[`knee${s}`]!.children.find((o) => v.bodyMeshes.includes(o as THREE.Mesh)) as THREE.Mesh;

/** How much of what is drawn a round along `d` would hit, 0 to 1. */
function covered(m: THREE.Mesh, pose: readonly number[], d: THREE.Vector3, below = Infinity): number {
  const vols = hitVolumes(forwardKinematics(pose, { x: 0, y: 0, z: 0 }, 0)).map((h) => ({
    a: new THREE.Vector3().copy(h.a as THREE.Vector3),
    b: new THREE.Vector3().copy(h.b as THREE.Vector3),
    r: h.r,
  }));
  const pos = m.geometry.getAttribute('position');
  const p = new THREE.Vector3();
  const ray = new THREE.Ray(new THREE.Vector3(), d);
  let [hit, all] = [0, 0];
  for (let i = 0; i < pos.count; i += 3) {
    if (pos.getY(i) > below) continue;
    all++;
    ray.origin.copy(p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)).addScaledVector(d, -3);
    if (vols.some((h) => ray.distanceSqToSegment(h.a, h.b) < h.r * h.r)) hit++;
  }
  return hit / all;
}
const FRONT = new THREE.Vector3(0, 0, -1);
const SIDE = new THREE.Vector3(-1, 0, 0);

const shot = (
  v: HumanView,
  gore: ReturnType<typeof createGore>,
  part: number,
  p: THREE.Vector3,
  t: number,
  gun?: string,
) => {
  const spec = HIT_PARTS[part]!;
  const local = v.pivots[spec.pivot]!.worldToLocal(p.clone()).multiplyScalar(BODY_SCALE);
  gore.applyEvent(
    {
      t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      ...(gun ? { gun } : {}),
      o: { x: 0, y: 1.3, z: 4 },
      dir: { x: 0, y: 0, z: -1 },
      hit: { kind: 'driver', zone: spec.zone, part, local, p, n: { x: 0, y: 0, z: 1 } },
    } as unknown as SimEvent,
    v,
    false,
  );
};

describe('hands and shoes can be shot', () => {
  it('a round at the fingers or the shoe meets the body', () => {
    for (const pose of [POSES.idle, POSES.handsUp, POSES.sit]) {
      const { v } = person(pose, pose === POSES.sit);
      for (const s of ['L', 'R'] as const)
        for (const d of [FRONT, SIDE]) {
          expect(covered(fingersOf(v, s), pose, d), `fingers ${s}, arm ${pose.slice(6, 9)}`).toBeGreaterThan(
            0.84,
          );
          expect(covered(shoeOf(v, s), pose, d, -0.36), `shoe ${s}`).toBeGreaterThan(0.84);
        }
    }
  });

  it('a finger that is hit goes, the others stay, and it is back after a reset', () => {
    const { v, scene } = person(POSES.handsUp);
    const m = fingersOf(v, 'L');
    const pos = m.geometry.getAttribute('position');
    /** How long the first finger is drawn (its rings are the first corners). */
    const long = (digit: number) => {
      const a = new THREE.Vector3().fromBufferAttribute(pos, digit * 320 + 108);
      return a.distanceTo(new THREE.Vector3().fromBufferAttribute(pos, digit * 320 + 290));
    };
    const before = [0, 1, 2, 3, 4].map(long);
    const at = new THREE.Vector3().fromBufferAttribute(pos, 14 * 12).applyMatrix4(m.matrixWorld);
    const gore = createGore(scene, () => 1);
    shot(v, gore, 4, at.setZ(at.z + 0.1), 5);
    v.applyLivePose([...POSES.handsUp], live(5));
    v.update(5);
    const after = [0, 1, 2, 3, 4].map(long);
    expect(after.filter((l, i) => l < before[i]! * 0.8)).toHaveLength(1);
    expect(m.visible).toBe(true);
    gore.reset();
    v.applyLivePose([...POSES.handsUp], live(6));
    v.update(6);
    [0, 1, 2, 3, 4].forEach((i) => expect(long(i)).toBeCloseTo(before[i]!, 2));
  });
});

describe('a handgun makes a handgun-sized hole', () => {
  const biggest = (gun: string | undefined, rounds: number, part = 1) => {
    const { v, scene } = person(POSES.idle);
    const gore = createGore(scene, () => 1);
    const real = v.carve.bind(v);
    let r = 0;
    v.carve = (...a) => {
      r = Math.max(r, a[2]);
      real(...a);
    };
    const p = v.pivots[HIT_PARTS[part]!.pivot]!.localToWorld(new THREE.Vector3(0.05, 0.1, 0.26));
    for (let i = 0; i < rounds; i++) shot(v, gore, part, p, 5 + i, gun);
    return r * 2;
  };
  it('one round leaves less than 7 cm, a shotgun and more rounds in one place far more', () => {
    expect(biggest(undefined, 1)).toBeLessThan(0.07);
    expect(biggest('shotgun', 1)).toBeGreaterThan(0.15);
    expect(biggest(undefined, 5)).toBeGreaterThan(0.12);
  });
});
