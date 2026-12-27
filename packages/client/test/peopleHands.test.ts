import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BODY_SCALE, POSES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';
import { drawDigits, digitsLayout } from '../src/render/handRig';
import { POSES as HAND_POSES } from '../src/render/handPoses';
import { createPersonHands } from '../src/render/personHands';
import { lookFrom } from '../src/render/faceRig';
import { SEGMENT_BY_NAME } from '../src/render/sculpt/anatomy';
import { chunkOf, variantFor } from '../src/render/sculpt/body';

const STAND: readonly number[] = POSES.idle ?? Object.values(POSES)[0]!;
const LOOK = { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618 };
/** How deep the deepest corner of the hands is in the head (metres). */
function inHead(h: ReturnType<typeof createHumanView>, big = false): number {
  const variant = variantFor({ ...LOOK, big });
  h.root.updateMatrixWorld(true);
  const seg = SEGMENT_BY_NAME.get('neck')!;
  const [w, tall] = chunkOf('neck', variant.big);
  const v = new THREE.Vector3();
  let deep = 0;
  for (const s of ['handL', 'handR'] as const)
    for (const [y, r] of [
      [-0.05, 0.05],
      [-0.13, 0.06],
      [-0.2, 0.05],
    ] as const) {
      h.pivots.neck!.worldToLocal(h.pivots[s]!.localToWorld(v.set(0, y, 0)));
      deep = Math.max(deep, r - seg.sample(v.x / w, v.y / tall, v.z / w, variant) * w);
    }
  return deep * BODY_SCALE;
}
const life = (t: number) => ({ t, x: 0, z: 0, yaw: 0, face: 'calm', voice: 0, lookAt: null }) as never;
const near = (z: number) => {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(0, 1.4, z);
  cam.updateMatrixWorld();
  lookFrom(cam);
};

describe("people's arms and hands", () => {
  it('a hand sent through the face stops at the face', () => {
    const h = createHumanView(LOOK, new THREE.Group());
    for (const [arm, out, el] of [
      [-1.2, 1.0, -2.3], // hands on the head, as it was
      [-1.4, 0.8, -2.2],
      [-1.7, 0.95, -2.3],
    ] as const) {
      const pose = [...STAND];
      [pose[6], pose[7], pose[8], pose[9], pose[10], pose[11]] = [arm, out, el, arm, -out, el];
      h.applyPose(pose);
      const before = inHead(h);
      for (let i = 0; i < 40; i++) h.applyLivePose(pose, life(i / 30));
      expect(before).toBeGreaterThan(0.03);
      expect(inHead(h), `${arm} ${out} ${el}`).toBeLessThan(0.03);
    }
  });

  it('the arm goes round smoothly: no snap from one picture to the next', () => {
    const h = createHumanView(LOOK, new THREE.Group());
    const at = new THREE.Vector3();
    let was: THREE.Vector3 | null = null;
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const k = 0.5 - 0.5 * Math.cos(i / 9);
      const pose = [...STAND];
      [pose[9], pose[10], pose[11]] = [-2.8 * k, 0, -1.8 * k];
      h.applyLivePose(pose, life(i / 30));
      h.root.updateMatrixWorld(true);
      h.pivots.handR!.getWorldPosition(at);
      if (was && i > 2) most = Math.max(most, at.distanceTo(was));
      was = at.clone();
    }
    expect(most).toBeLessThan(0.16);
  });

  it('close up they have fingers, also on a hand that was shot; far off it is the mitten', () => {
    const h = createHumanView(LOOK, new THREE.Group());
    const fingers = (s: 'L' | 'R') =>
      h.pivots[`hand${s}`]!.children.some((o) => o.name === `fingers${s}` && o.visible);
    const show = (t: number) => {
      h.applyLivePose([...STAND], life(t));
      h.update(t);
    };
    near(3);
    show(1);
    expect([fingers('L'), fingers('R')]).toEqual([true, true]);
    near(30);
    show(1.1);
    expect([fingers('L'), fingers('R')]).toEqual([false, false]);
    near(3);
    show(1.2);
    expect(fingers('R')).toBe(true);
    h.carve('handR', new THREE.Vector3(0, -0.1, 0), 0.03, 1);
    show(1.3);
    expect([fingers('L'), fingers('R')]).toEqual([true, true]);
  });
});

it('fingers show their outside, not their inside', () => {
  for (const left of [true, false]) {
    const d = digitsLayout(left);
    const p = new Float32Array(d.verts * 3);
    const n = new Float32Array(d.verts * 3);
    drawDigits(Float32Array.from(HAND_POSES.open), left ? -1 : 1, p, n);
    const at = (a: Float32Array, i: number) => new THREE.Vector3().fromArray(a, i * 3);
    let out = 0;
    for (let i = 0; i < d.index.length; i += 3) {
      const a = at(p, d.index[i]!);
      const face = at(p, d.index[i + 1]!).sub(a).cross(at(p, d.index[i + 2]!).sub(a)); // prettier-ignore
      if (face.dot(at(n, d.index[i]!)) >= 0) out++;
    }
    expect(out / (d.index.length / 3)).toBeGreaterThan(0.95);
  }
});

it('a body that is swapped for a model leaves no mittens behind', () => {
  const joint = { L: new THREE.Group(), R: new THREE.Group() };
  const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(72).fill(0.5), 3));
  const mitt = { L: new THREE.Mesh(geo), R: new THREE.Mesh(geo) };
  const hands = createPersonHands(joint, (s) => mitt[s], () => false); // prettier-ignore
  hands.step(0, true, { bent: [0, 0] });
  expect(mitt.L.visible).toBe(false);
  hands.step(0.1, false, { bent: [0, 0] }, false);
  expect([mitt.L.visible, mitt.R.visible, joint.L.children[0]!.visible]).toEqual([false, false, false]);
});

it('no fingernails show through a black glove', () => {
  const shades = (skin: number) => {
    const joint = { L: new THREE.Group(), R: new THREE.Group() };
    const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(72).fill(skin), 3));
    const mitt = { L: new THREE.Mesh(geo), R: new THREE.Mesh(geo) };
    const hands = createPersonHands(joint, (s) => mitt[s], () => false); // prettier-ignore
    hands.step(0, true, { bent: [0, 0] });
    const c = (joint.L.children[0] as THREE.Mesh).geometry.getAttribute('color');
    return new Set(Array.from({ length: c.count }, (_, i) => c.getX(i).toFixed(3))).size;
  };
  expect(shades(0.026)).toBe(1);
  expect(shades(0.1)).toBe(2);
});

it('winding the replay back puts the arms straight where they belong', () => {
  const pose = [...STAND];
  [pose[6], pose[7], pose[8]] = [-1.4, 0.8, -2.2];
  const h = createHumanView(LOOK, new THREE.Group());
  for (let i = 0; i < 40; i++) h.applyLivePose(pose, life(20 + i / 30));
  h.applyLivePose(pose, life(3));
  expect(inHead(h)).toBeLessThan(0.03);
});

it('a big head (the grill trip) keeps its fingers, has no second pair of hands, and keeps its hands out', () => {
  const pose = [...STAND];
  [pose[6], pose[7], pose[8]] = [-1.4, 0.8, -2.2];
  const h = createHumanView(LOOK, new THREE.Group());
  near(3);
  const hands = () =>
    h.pivots.handL!.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible).map((o) => o.name);
  h.applyLivePose(pose, life(1));
  h.update(1);
  const before = hands();
  expect(before).toContain('fingersL');
  h.setBig(true);
  expect(hands()).toEqual(before);
  for (let i = 0; i < 30; i++) h.applyLivePose(pose, life(1 + i / 30));
  h.update(2);
  expect(hands()).toEqual(before);
  expect(inHead(h, true)).toBeLessThan(0.04);
  h.setBig(false);
  h.applyLivePose(pose, life(3));
  h.update(3);
  expect(hands()).toEqual(before);
});
