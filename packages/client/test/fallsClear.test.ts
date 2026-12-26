// The fallen lie on things and on each other, not in them (Eric, Dec 24: nothing passes "through bodies or
// ground"): hats and buns, furniture, two people down on one spot, and getting up again beside a table.
import { P, POSES, applyImpulse, createRagdoll, createRng, forwardKinematics } from '@ci/sim';
import { createWorld, ragdollSkeleton, startRagdoll, stepRagdoll, updateRagdollFollow } from '@ci/sim';
import type { Ragdoll } from '@ci/sim';
import { RagdollStylesSchema, levelGeometry, type Box } from '@ci/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import styles from '../../../content/physics/ragdoll.json';
import { CATALOG } from '../../sim/test/content';
import { setWalls } from '../src/render/offWalls';
import { createHumanView, type HumanColors } from '../src/render/humanView';

const BOUNDS = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const FALLS = Object.values(RagdollStylesSchema.parse(styles)) as Parameters<typeof createRagdoll>[2][];
const person = (look: Partial<HumanColors>) =>
  createHumanView(
    { skin: 0xd9a27a, top: 0x333333, bottom: 0x222222, hair: 0x111111, ...look },
    new THREE.Group(),
  );
const box = (x: number, h: number, z: number, hx: number, hz: number): Box => ({
  center: { x, y: h / 2, z },
  half: { x: hx, y: h / 2, z: hz },
  tag: 'furniture',
});
const settle = (rd: Ragdoll, boxes: Box[] = [], others: Ragdoll[] = [], ticks = 200) => {
  const rng = createRng(2);
  for (let k = 0; k < ticks && !rd.sleeping; k++)
    stepRagdoll(rd, 1 / 30, k / 30, boxes, BOUNDS, rng, undefined, undefined, false, others);
};
const standing = (i: number, yaw: number) => {
  const sk = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, yaw);
  return createRagdoll(sk, sk, FALLS[i % FALLS.length]!);
};
const at = (rd: Ragdoll, i: number) => new THREE.Vector3(...rd.pos.slice(i * 3, i * 3 + 3));

describe('falls stay clear', () => {
  beforeAll(() => {
    const g: object = new Proxy(
      {},
      { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true },
    );
    const el = () => ({ width: 0, height: 0, getContext: () => g });
    vi.stubGlobal('document', { createElement: el, createElementNS: el });
  });

  it('on their backs a bun is not in the ground, and a cap hardly', () => {
    const rds = Array.from({ length: 8 }, (_, i) => {
      const rd = standing(i, 0);
      applyImpulse(rd, P.neck, { x: 0.1 * (i - 4), y: 0, z: -1 }, 4);
      settle(rd);
      return rd;
    });
    const v = new THREE.Vector3();
    for (const look of [{ sex: 'f', hairdo: 'bun' }, { hat: 'cap' }] as Partial<HumanColors>[]) {
      const h = person(look);
      for (const rd of rds) {
        for (let k = 0; k < 15; k++) h.applySkeleton(ragdollSkeleton(rd), k / 30);
        h.root.updateMatrixWorld(true);
        let low = 0;
        h.pivots.neck!.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.visible) return;
          const n = m.geometry.attributes.position!.count;
          for (let i = 0; i < n; i += Math.max(1, n >> 9))
            low = Math.min(low, m.localToWorld(m.getVertexPosition(i, v)).y);
        });
        expect(-low, JSON.stringify(look)).toBeLessThan(look.hat ? 0.08 : 0.04);
      }
    }
  });

  it('no fingers, back or thigh in a table, a sofa or a counter, also where two stand close', () => {
    const rooms = [
      [box(1.1, 0.76, 0, 0.7, 0.4)],
      [box(0.8, 1, 0, 0.3, 2)],
      [box(0.9, 0.84, 0, 0.45, 1), box(-0.7, 0.76, 0, 0.7, 0.4)],
    ];
    const between: [string, number, number, number][] = [
      ['back', P.neck, P.pelvis, 0.5],
      ['left thigh', P.hipL, P.kneeL, 0.5],
      ['right thigh', P.hipR, P.kneeR, 0.5],
      ['left fingers', P.elbowL, P.handL, 2.2],
      ['right fingers', P.elbowR, P.handR, 2.2],
    ];
    const rng = createRng(9);
    rooms.forEach((boxes, r) => {
      for (let i = 0; i < 12; i++) {
        const rd = standing(i, rng.range(0, 6.28));
        applyImpulse(rd, [P.head, P.neck, P.pelvis][i % 3]!, { x: 1, y: 0.1, z: rng.range(-0.5, 0.5) }, 4);
        settle(rd, boxes);
        for (const [what, a, b, k] of between) {
          const p = at(rd, a).lerp(at(rd, b), k);
          for (const { center: c, half: h } of boxes) {
            const deep = Math.min(
              h.x - Math.abs(p.x - c.x),
              h.y - Math.abs(p.y - c.y),
              h.z - Math.abs(p.z - c.z),
            );
            expect(deep, `${what}, room ${r}, fall ${i}`).toBeLessThan(0.02);
          }
        }
      }
    });
  });

  // Eric's yes, Dec 25: "Feet and hands in furniture". The deepest was 15 cm: a foot in a table, and one in a chair.
  it('hands and shoes bend out of the furniture somebody fell beside', () => {
    const level = CATALOG.levels['apartment']!;
    const all = levelGeometry(level).colliders;
    const low = (b: Box) => b.center.y - b.half.y;
    const kit = all.filter(
      (b) => b.tag?.startsWith('furniture') && Math.abs(low(b)) < 0.12 && b.half.y > 0.15 && b.half.y < 0.6,
    );
    setWalls(level);
    const h = person({});
    const rng = createRng(4);
    const v = new THREE.Vector3();
    let falls = 0;
    const sunk: string[] = [];
    for (let i = 0; i < 160 && falls < 50; i++) {
      const c = kit[Math.floor(rng.range(0, kit.length))]!;
      const a = rng.range(0, 6.28);
      const x = c.center.x + Math.sin(a) * (c.half.x + 0.45);
      const z = c.center.z + Math.cos(a) * (c.half.z + 0.45);
      const by = (b: Box, r: number) =>
        Math.abs(b.center.x - x) < b.half.x + r && Math.abs(b.center.z - z) < b.half.z + r;
      const near = all.filter((b) => by(b, 3));
      if (near.some((b) => by(b, 0.25) && low(b) < 1.4 && b.center.y + b.half.y > 0.1)) continue;
      falls++;
      const sk = forwardKinematics(POSES.idle, { x, y: 0, z }, rng.range(0, 6.28));
      const rd = createRagdoll(sk, sk, FALLS[i % FALLS.length]!);
      applyImpulse(rd, [P.head, P.neck, P.pelvis][i % 3]!, { x: -Math.sin(a), y: 0.1, z: -Math.cos(a) }, 4);
      const wide = { minX: -400, maxX: 400, minZ: -400, maxZ: 400 };
      for (let k = 0; k < 200 && !rd.sleeping; k++) stepRagdoll(rd, 1 / 30, k / 30, near, wide, rng);
      h.applySkeleton(ragdollSkeleton(rd), 1);
      h.root.updateMatrixWorld(true);
      for (const part of ['handL', 'handR', 'kneeL', 'kneeR'] as const) {
        let deep = 0;
        h.pivots[part]!.traverseVisible((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const n = m.geometry.attributes.position!.count;
          for (let j = 0; j < n; j += Math.max(1, n >> 6)) {
            m.localToWorld(m.getVertexPosition(j, v));
            for (const { center: q, half: r } of near)
              deep = Math.max(
                deep,
                Math.min(r.x - Math.abs(v.x - q.x), r.y - Math.abs(v.y - q.y), r.z - Math.abs(v.z - q.z)),
              );
          }
        });
        if (deep > 0.085) sunk.push(`${part} ${deep.toFixed(2)}, fall ${i} by ${c.tag}`);
      }
    }
    expect(falls).toBe(50);
    expect(sunk).toEqual([]);
  }, 30000);

  it('two people down on the very same spot come to lie on each other, and at rest', () => {
    for (let i = 0; i < 4; i++) {
      const under = standing(i, i);
      settle(under);
      const over = standing(i, i);
      settle(over, [], [under], 400);
      expect(over.sleeping).toBe(true);
      const trunk = (rd: Ragdoll) => new THREE.Line3(at(rd, P.neck), at(rd, P.pelvis));
      const [a, b] = [trunk(under), trunk(over)];
      let gap = 9;
      const [p, q] = [new THREE.Vector3(), new THREE.Vector3()];
      for (let k = 0; k <= 10; k++)
        gap = Math.min(gap, b.closestPointToPoint(a.at(k / 10, p), true, q).distanceTo(p));
      expect(gap, `fall ${i}`).toBeGreaterThan(0.2);
    }
  });

  it('felled in his diner booth he slumps on the seat, not thrown out of the sofa into the table', () => {
    const call = CATALOG.incidents.find((i) => i.id === 'free-refill')!;
    const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 77, driverMode: 'comply' });
    const from = { ...w.driver.pos };
    expect(startRagdoll(w, 'takedown')).toBe(true);
    const rd = w.driver.ragdoll!;
    let fastest = 0;
    for (let k = 0; k < 300; k++) {
      const was = at(rd, P.pelvis);
      updateRagdollFollow(w);
      w.t += 1 / 30;
      fastest = Math.max(fastest, at(rd, P.pelvis).distanceTo(was) * 30);
    }
    const hips = at(rd, P.pelvis);
    expect(Math.hypot(hips.x - from.x, hips.z - from.z)).toBeLessThan(0.6);
    // On the cushion (its top is at 0.46), or slid off it to the floor: not up on the back or the table.
    expect(hips.y).toBeLessThan(0.75);
    expect(fastest).toBeLessThan(3.5);
  });
});
