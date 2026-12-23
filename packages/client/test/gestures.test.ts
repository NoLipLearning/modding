import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { HANDS, type HandName } from '@ci/shared';
import {
  bandageLook,
  blendHands,
  commandGesture,
  cuffLook,
  eventGesture,
  GESTURE_IDS,
  gestureContact,
  gestureDur,
  gestureLook,
  HAND_OVER_S,
  RIGHT_HANDED,
  varied,
  type HandPose,
} from '../src/render/gestures';
import { HAND_PROPS } from '../src/render/handProps';
import { createJointedHand, drawDigits, POSE_N } from '../src/render/handRig';
import { POSES } from '../src/render/handPoses';
import { createChestRig } from '../src/render/viewmodel';

const DT = 1 / 60;
const frames = (g: (typeof GESTURE_IDS)[number], armed = false) => {
  const out: HandPose[][] = [];
  for (let t = 0; t <= gestureDur(g); t += DT) out.push(gestureLook(g, t, { armed, seed: 12.4 }));
  return out;
};
const dist = (a: HandPose, b: HandPose) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const turn = (a: HandPose, b: HandPose) =>
  2 * Math.acos(Math.min(1, Math.abs(a.q.reduce((s, v, i) => s + v * b.q[i]!, 0))));

describe("the officer's own hands", () => {
  test.each(GESTURE_IDS.filter((g) => g !== 'bandage'))(
    '%s comes from below the view, moves without a jump and goes back',
    (g) => {
      const all = frames(g);
      for (const hands of [all[0]!, all.at(-1)!])
        for (const h of hands) if (g !== 'mantle' || hands !== all[0]) expect(h.y, g).toBeLessThan(-0.45);
      for (let i = 1; i < all.length; i++)
        for (const h of all[i]!) {
          const was = all[i - 1]!.find((x) => x.side === h.side)!;
          expect([...h.q, ...h.fingers, h.x, h.y, h.z].every(Number.isFinite)).toBe(true);
          expect(h.fingers).toHaveLength(POSE_N);
          // No faster than a thrown punch, no wrist spinning round between two frames.
          expect(dist(h, was), `${g} at ${(i * DT).toFixed(2)}`).toBeLessThan(0.11);
          expect(turn(h, was), `${g} at ${(i * DT).toFixed(2)}`).toBeLessThan(0.5);
        }
      // On screen when it lands.
      const land = gestureLook(g, gestureContact(g));
      expect(land.some((h) => h.y > -0.42)).toBe(true);
      for (const hands of all) for (const h of hands) if (h.holds) expect(HAND_PROPS).toContain(h.holds);
    },
  );

  test.each(GESTURE_IDS)('%s never folds the wrist back on itself', (g) => {
    const rig = { L: createJointedHand('L'), R: createJointedHand('R') };
    const Y = new THREE.Vector3(0, 1, 0);
    for (const hands of frames(g))
      for (const h of hands) {
        if (h.y < -0.4) continue;
        const r = rig[h.side];
        const q = new THREE.Quaternion(...h.q);
        r.pose(h, q, h.fingers);
        // The forearm is the second limb: it runs from the wrist to the elbow.
        const fore = r.group.children[2] as THREE.Mesh;
        const arm = Y.clone().applyQuaternion(fore.quaternion).negate();
        const bend = (arm.angleTo(Y.clone().applyQuaternion(q)) * 180) / Math.PI;
        expect(bend, g).toBeLessThan(100);
      }
  });

  test('a finger keeps its length however it is bent, and a left hand is a right one mirrored', () => {
    const n = 2000 * 3;
    const span = (pose: readonly number[], flip: 1 | -1) => {
      const pos = new Float32Array(n);
      drawDigits(pose, flip, pos, new Float32Array(n));
      return pos;
    };
    for (const p of Object.values(POSES)) {
      const r = span(p, 1);
      const l = span(p, -1);
      for (let i = 0; i < n; i += 3) {
        expect(l[i]).toBeCloseTo(-r[i]!, 5);
        expect(l[i + 1]).toBeCloseTo(r[i + 1]!, 5);
      }
      // Along the middle of the first finger, ring by ring (22 rings of 12 points).
      let long = 0;
      let last: THREE.Vector3 | null = null;
      for (let ring = 0; ring < 22; ring++) {
        const c = new THREE.Vector3();
        for (let j = 0; j < 12; j++) c.add(new THREE.Vector3().fromArray(r, (ring * 12 + j) * 3));
        c.divideScalar(12);
        if (last) long += c.distanceTo(last);
        last = c;
      }
      expect(long).toBeGreaterThan(0.088);
      expect(long).toBeLessThan(0.1);
    }
  });

  test('the same moment of the same call looks the same twice, and two goes are not quite alike', () => {
    expect(gestureLook('point', 0.4, { seed: 9 })).toEqual(gestureLook('point', 0.4, { seed: 9 }));
    expect(gestureLook('point', 0.4, { seed: 9 })).not.toEqual(gestureLook('point', 0.4, { seed: 10 }));
    expect(new Set(Array.from({ length: 60 }, (_, i) => varied('stop', i * 1.7))).size).toBeGreaterThan(1);
  });

  test('with a tool drawn only the left hand moves', () => {
    for (const g of GESTURE_IDS)
      for (const hands of frames(g, true)) for (const h of hands) expect(h.side).toBe('L');
    const free = gestureLook('knock', 0.3)[0]!;
    const armed = gestureLook('knock', 0.3, { armed: true })[0]!;
    expect(RIGHT_HANDED.has('knock')).toBe(true);
    expect(free.side).toBe('R');
    expect(armed.x).toBeCloseTo(-free.x, 1);
  });

  test('a move cut short runs into the next one', () => {
    const from = gestureLook('point', 0.4);
    expect(dist(blendHands(from, gestureLook('stop', 0), 0)[0]!, from[0]!)).toBeLessThan(1e-9);
    let was = from;
    for (let t = DT; t < HAND_OVER_S + DT; t += DT) {
      const now = blendHands(from, gestureLook('stop', t), t / HAND_OVER_S);
      expect(dist(now[0]!, was[0]!)).toBeLessThan(0.11);
      was = now;
    }
    // Nothing next: it drops away.
    expect(blendHands(from, [], 0.9)[0]!.y).toBeLessThan(from[0]!.y - 0.4);
  });

  test('cuffing and bandaging follow the work', () => {
    expect(cuffLook(0, 1)).toEqual([]);
    expect(cuffLook(0.5, 1)).toHaveLength(2);
    expect(bandageLook(0.5, 1)).toHaveLength(2);
    expect(cuffLook(1, 3).every((h) => h.y > -0.42)).toBe(true);
  });

  test('every order has hands of its own', () => {
    const orders =
      'out engine wheel hands stop turn walkback knees ground drop behind comeHere leave getBack';
    for (const o of orders.split(' ')) expect(commandGesture(o), o).not.toBeNull();
    expect(new Set(orders.split(' ').map(commandGesture)).size).toBeGreaterThanOrEqual(10);
    expect(commandGesture('constructor')).toBeNull();
    expect(eventGesture({ type: 'doorLocked' })).toBe('rattle');
  });

  test('a hundred moves leave nothing behind on the camera', () => {
    const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 100);
    const chest = createChestRig(camera);
    const count = () => {
      let n = 0;
      camera.traverse(() => n++);
      return n;
    };
    const all = () => {
      for (const g of GESTURE_IDS)
        for (let t = 0; t < gestureDur(g); t += 0.1) {
          chest.set(0, 0, 0, 0, 0, false, 0, 0.1);
          chest.gesture(gestureLook(g, t));
        }
    };
    all();
    const first = count();
    all();
    all();
    expect(count()).toBe(first);
  });
});

test('every move a line can ask for is drawn, and lands when the game rules say it does', () => {
  for (const [id, lands] of Object.entries(HANDS)) {
    expect(GESTURE_IDS, id).toContain(id);
    expect(gestureContact(id as (typeof GESTURE_IDS)[number]), id).toBe(lands);
    expect(eventGesture({ type: 'beat', hands: id as HandName })).toBe(id);
  }
});
