// Nobody is sunk in the ground (Eric, Dec 24: "make sure stuff doesn't merge through bodies or ground").
// Measured on the drawn skin: people who fell, and people lying, kneeling and crawling.
import { P, POSES, applyImpulse, createRagdoll, createRng, forwardKinematics } from '@ci/sim';
import { ragdollSkeleton, stepRagdoll } from '@ci/sim';
import { RagdollStylesSchema } from '@ci/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import styles from '../../../content/physics/ragdoll.json';
import { createHumanView, type HumanColors, type HumanView } from '../src/render/humanView';

const PARTS = ['hips', 'spine', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR'] as const;
const LEGS = ['hipL', 'kneeL', 'hipR', 'kneeR'] as const;
const LOOKS: Partial<HumanColors>[] = [{}, { build: 'heavy' }, { sex: 'f' }];
const BOUNDS = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };

/** Metres under the ground of the lowest bit of skin on each part. */
function sunk(h: HumanView): Map<string, number> {
  h.root.updateMatrixWorld(true);
  const out = new Map<string, number>();
  const v = new THREE.Vector3();
  for (const part of [...PARTS, ...LEGS]) {
    let low = 0;
    for (const c of h.pivots[part]!.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || !h.bodyMeshes.includes(m) || !m.geometry.attributes.color) continue;
      const n = m.geometry.attributes.position!.count;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 150)))
        low = Math.min(low, m.localToWorld(m.getVertexPosition(i, v)).y);
    }
    out.set(part, -low);
  }
  return out;
}
const person = (look: Partial<HumanColors>) =>
  createHumanView(
    { skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111, ...look },
    new THREE.Group(),
  );

describe('off the floor', () => {
  beforeAll(() => {
    const g: object = new Proxy(
      {},
      { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true },
    );
    const el = () => ({ width: 0, height: 0, getContext: () => g });
    vi.stubGlobal('document', { createElement: el, createElementNS: el });
  });

  // Found while filming the stretcher (Dec 25): lifted back out of the ground, everybody the ambulance had taken
  // was still lying where it left.
  it('somebody taken away by the ambulance is not put back on the ground', () => {
    const h = person({});
    h.root.position.set(0, -20, 0);
    h.applyLivePose(POSES.down, { t: 1, x: 0, z: 0, yaw: 0, voice: 0, lookAt: null } as never);
    h.update(1);
    h.root.updateMatrixWorld(true);
    expect(h.pivots.hips!.getWorldPosition(new THREE.Vector3()).y).toBeLessThan(-15);
  });

  it('the fallen lie on the ground, not in it, whatever their build', () => {
    const falls = Object.values(RagdollStylesSchema.parse(styles)) as Parameters<typeof createRagdoll>[2][];
    const all = new Map<string, number[]>();
    for (const look of LOOKS) {
      const h = person(look);
      const rng = createRng(5);
      for (let i = 0; i < 15; i++) {
        const sk = forwardKinematics([POSES.idle, POSES.kneel, POSES.down][i % 3]!, { x: 0, y: 0, z: 0 }, 0);
        const rd = createRagdoll(sk, sk, falls[i % falls.length]!);
        const push = { x: rng.range(-1, 1), y: rng.range(-0.2, 0.3), z: rng.range(-1, 1) };
        applyImpulse(rd, i % 2 ? P.head : P.pelvis, push, 4);
        for (let k = 0; k < 130; k++) {
          stepRagdoll(rd, 1 / 30, k / 30, [], BOUNDS, rng);
          if (k > 100) h.applySkeleton(ragdollSkeleton(rd), k / 30);
        }
        for (const [part, d] of sunk(h)) all.set(part, [...(all.get(part) ?? []), d]);
      }
    }
    for (const [part, d] of all) {
      d.sort((a, b) => a - b);
      expect(d[d.length >> 1], `${part}, most falls`).toBeLessThan(0.05);
      // (A woman flat on her front: her chest gives, the body does not go in.)
      expect(d.at(-1), `${part}, the worst fall`).toBeLessThan(0.125);
    }
  });

  it.each(['prone', 'kneel', 'crawl', 'down'] as const)('%s: hands, knees and feet stay above it', (name) => {
    const h = person({});
    for (let k = 0; k < 30; k++)
      h.applyLivePose(POSES[name], { t: k / 30, x: 0, z: 0, yaw: 0, lookAt: null });
    for (const [part, d] of sunk(h)) expect(d, part).toBeLessThan(0.075);
  });
});
