import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { forwardKinematics, POSES as BODY_POSES } from '@ci/sim';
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
import { ARMS_SCALE, FORE, SHOULDER, solveArm, UPPER } from '../src/render/handSleeve';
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

  test("the arms are the officer's own: his shoulders, his bones, and hardly ever stretched", () => {
    // In metres, against the skeleton everyone else in the game has (Eric, Dec 23).
    const m = (n: number) => n * ARMS_SCALE;
    const body = forwardKinematics(BODY_POSES.idle, { x: 0, y: 0, z: 0 }, 0);
    const at = (k: 'shoulderL' | 'shoulderR' | 'elbowR') => new THREE.Vector3().copy(body[k].p);
    expect(m(SHOULDER[0])).toBeCloseTo(at('shoulderL').distanceTo(at('shoulderR')) / 2, 1);
    expect(1.35 + m(SHOULDER[1])).toBeCloseTo(at('shoulderR').y, 1);
    expect(m(UPPER)).toBeCloseTo(at('shoulderR').distanceTo(at('elbowR')), 2);
    let longest = 0;
    const [W, S, E, back] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; // prettier-ignore
    for (const g of GESTURE_IDS)
      for (const hands of frames(g))
        for (const h of hands) {
          back.set(0, -1, 0).applyQuaternion(new THREE.Quaternion(...h.q));
          solveArm(h.side === 'R' ? 1 : -1, W.set(h.x, h.y, h.z).addScaledVector(back, 0.03), back, 0, S, E);
          longest = Math.max(longest, (W.distanceTo(E) + E.distanceTo(S)) / (UPPER + FORE));
        }
    expect(longest).toBeLessThan(1.25);
  });

  test('bare hands trail a turn and settle again, and stay put with the camera effects off', () => {
    const turn = (fx: number) => {
      const camera = new THREE.PerspectiveCamera();
      const rig = createChestRig(camera);
      const arms = camera.children.find((c) => Math.abs(c.scale.x - ARMS_SCALE) < 1e-6)!;
      let most = 0;
      for (let i = 0; i < 120; i++) {
        rig.moving({ yaw: Math.min(i, 20) * 0.05, pitch: 0, speed: 0, wall: Infinity, fx });
        rig.set(0, 0, 0, 0, 0, false, 0, 1 / 60);
        most = Math.max(most, Math.abs(arms.rotation.y));
      }
      return { most, end: Math.abs(arms.rotation.y) };
    };
    const on = turn(1);
    expect(on.most).toBeGreaterThan(0.02);
    expect(on.end).toBeLessThan(0.001);
    expect(turn(0).most).toBe(0);
  });

  test('two hands on a pistol: the elbows mirror each other and do not jump about', () => {
    const elbow = (flip: 1 | -1, x: number, y: number, z: number) => {
      const E = new THREE.Vector3();
      solveArm(flip, new THREE.Vector3(x, y, z), null, 0, new THREE.Vector3(), E);
      return E;
    };
    let was = elbow(1, 0.13, -0.2, -0.33);
    for (let i = 0; i <= 40; i++) {
      const k = i / 40;
      const at = [0.13 - 0.11 * k, -0.2 + 0.1 * k, -0.33 - 0.08 * k] as const;
      const right = elbow(1, ...at);
      const left = elbow(-1, -at[0], at[1], at[2]);
      expect(left.setX(-left.x).distanceTo(right)).toBeLessThan(1e-6);
      expect(right.distanceTo(was)).toBeLessThan(0.02);
      was = right;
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
