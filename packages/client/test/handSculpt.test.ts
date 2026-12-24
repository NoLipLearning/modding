import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { HAND_SHAPES, sculptHand, type HandShape } from '../src/render/handSculpt';
import { buildHands, HAND_PLACES } from '../src/render/handGrips';
import { FORE_END } from '../src/render/longGunModel';
import { stillHand } from '../src/render/handRig';
import { GRIP } from '../src/render/weaponModels';

const SHAPES = Object.entries(HAND_SHAPES) as [string, HandShape][];

describe('sculpted hands', () => {
  test('every hand shape meshes as one closed skin, within the triangle budget', () => {
    for (const [name, shape] of SHAPES) {
      const m = sculptHand(shape, false);
      expect(m.triangles, name).toBeGreaterThan(2000);
      expect(m.triangles, name).toBeLessThan(14000);
      // Closed: no edge belongs to just one triangle (a hole in the skin).
      const edges = new Map<number, number>();
      const n = m.position.length / 3;
      for (let t = 0; t < m.index.length; t += 3)
        for (let e = 0; e < 3; e++) {
          const a = m.index[t + e]!;
          const b = m.index[t + ((e + 1) % 3)]!;
          const key = Math.min(a, b) * n + Math.max(a, b);
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      let open = 0;
      for (const c of edges.values()) if (c === 1) open++;
      expect(open, `${name}: open edges`).toBe(0);
      // Glove and bare fingers are both there.
      expect(m.slot.includes(0), name).toBe(true);
      expect(m.slot.includes(1), name).toBe(true);
    }
  });

  test('a left hand is the mirror image of the right, facing outward the same way', () => {
    const r = sculptHand(HAND_SHAPES.open, false);
    const l = sculptHand(HAND_SHAPES.open, true);
    expect(l.triangles).toBe(r.triangles);
    for (let i = 0; i < r.position.length; i += 3) {
      expect(l.position[i]).toBeCloseTo(-r.position[i]!, 6);
      expect(l.position[i + 1]).toBeCloseTo(r.position[i + 1]!, 6);
    }
    // Outward-facing triangles: the signed volume is positive for both.
    const volume = (m: typeof r) => {
      let v = 0;
      const p = m.position;
      for (let t = 0; t < m.index.length; t += 3) {
        const a = m.index[t]! * 3;
        const b = m.index[t + 1]! * 3;
        const c = m.index[t + 2]! * 3;
        v +=
          p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) -
          p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) +
          p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!);
      }
      return v / 6;
    };
    expect(volume(r)).toBeGreaterThan(0);
    expect(volume(l)).toBeCloseTo(volume(r), 8);
  });

  test('no finger runs through the tool it holds', () => {
    // The solid parts of each tool, as boxes in tool space: [centre, half size, tilted with the grip?].
    type Box = { c: [number, number, number]; h: [number, number, number]; tilt?: boolean };
    const grip: Box = { c: [0, GRIP.y, GRIP.z], h: [0.015, 0.0525, 0.023], tilt: true };
    const pistol: Box[] = [
      { c: [0, 0.03, -0.035], h: [0.015, 0.018, 0.1] },
      { c: [0, 0, -0.025], h: [0.014, 0.013, 0.085] },
      grip,
    ];
    const taser: Box[] = [{ c: [0, 0.02, -0.03], h: [0.021, 0.025, 0.075] }, grip];
    const fore: Box[] = [
      { c: [...FORE_END.at], h: [FORE_END.r * 0.7, FORE_END.r * 0.7, 0.075] },
      { c: [0, FORE_END.at[1] + 0.036, FORE_END.at[2]], h: [0.012, 0.012, 0.19] },
    ];
    const can: Box[] = [{ c: [0, GRIP.y, GRIP.z], h: [0.018, 0.05, 0.018], tilt: true }];
    const untilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-GRIP.tilt, 0, 0));
    const inside = (p: THREE.Vector3, b: Box, shrink: number): boolean => {
      const q = p.clone().sub(new THREE.Vector3(...b.c));
      if (b.tilt) q.applyQuaternion(untilt);
      return (
        Math.abs(q.x) < b.h[0] - shrink && Math.abs(q.y) < b.h[1] - shrink && Math.abs(q.z) < b.h[2] - shrink
      );
    };
    const cases = [
      ['pistol, right hand', HAND_SHAPES.gripRight, false, HAND_PLACES.rightGrip, pistol],
      ['pistol, left hand', HAND_SHAPES.supportLeft, true, HAND_PLACES.leftJoined, pistol],
      ['taser', HAND_SHAPES.gripRight, false, HAND_PLACES.rightGrip, taser],
      ['long gun, right hand', HAND_SHAPES.gripRight, false, HAND_PLACES.rightGrip, [grip]],
      ['long gun, left hand', HAND_SHAPES.foreLeft, true, HAND_PLACES.leftFore, fore],
      ['pepper spray', HAND_SHAPES.can, false, HAND_PLACES.rightCan, can],
    ] as const;
    for (const [name, shape, left, place, boxes] of cases) {
      let worst = 0;
      // The middle line of every finger as it is drawn: the average of each ring round it.
      const p = stillHand(shape, left)[1]!.getAttribute('position');
      const DIGIT = p.count / 5;
      for (let f = 0; f < 5; f++)
        for (let r = 0; r < 22; r++) {
          const c = new THREE.Vector3();
          for (let k = 0; k < 12; k++)
            c.add(new THREE.Vector3().fromBufferAttribute(p, f * DIGIT + r * 12 + k));
          c.divideScalar(12).applyQuaternion(place.quat).add(place.pos);
          // It must not be more than a few millimetres under the tool's surface.
          for (const b of boxes) if (inside(c, b, 0.004)) worst++;
        }
      expect(worst, name).toBe(0);
    }
  });

  // Eric, Dec 24: "make sure the hands, especially the officer's hands are of good quality". The long guns were
  // a black block on one hand.
  test('a long gun is held in both hands, the left one round the front of it', () => {
    const hands = buildHands();
    const left = hands.group.children[hands.group.children.length - 1]!;
    hands.pose(4, 1);
    expect(left.visible).toBe(true);
    const p = stillHand(HAND_SHAPES.foreLeft, true)[1]!.getAttribute('position');
    const at = new THREE.Vector3();
    const place = HAND_PLACES.leftFore;
    const near = [0, 1, 2, 3, 4].map((f) => {
      let best = Infinity;
      for (let i = 0; i < 264; i++) {
        at.fromBufferAttribute(p, (f * p.count) / 5 + i)
          .applyQuaternion(place.quat)
          .add(place.pos);
        best = Math.min(best, Math.hypot(at.x, at.y - FORE_END.at[1]) - FORE_END.r);
      }
      return best;
    });
    for (const gap of near) expect(gap).toBeLessThan(0.012);
  });
});
