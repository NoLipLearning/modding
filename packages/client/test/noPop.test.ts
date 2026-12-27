import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createNoPop, createTwistEase } from '../src/render/noPop';

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const DT = 1 / 60;

/** The fastest the joint is seen to go (rad/s) when it is told to be at `want(t)`. */
function fastest(want: (t: number) => number, ease = true): { most: number; end: number } {
  const j = new THREE.Object3D();
  const noPop = createNoPop([j]);
  const was = new THREE.Quaternion();
  let most = 0;
  for (let i = 0; i < 90; i++) {
    const t = i * DT;
    j.quaternion.setFromAxisAngle(X, want(t));
    if (ease) noPop.apply(t);
    if (i) most = Math.max(most, j.quaternion.angleTo(was) / DT);
    was.copy(j.quaternion);
  }
  return { most, end: 2 * Math.atan2(was.x, was.w) };
}

describe('arms never jump from one picture to the next', () => {
  it('an arm told to be somewhere else at once takes a moment to get there', () => {
    const jump = (t: number) => (t < 0.5 ? 0 : 2.2);
    expect(fastest(jump, false).most).toBeGreaterThan(100);
    const seen = fastest(jump);
    expect(seen.most).toBeLessThan(16);
    expect(seen.end).toBeCloseTo(2.2, 3);
  });

  it('a second jump half way through the first is taken up too', () => {
    const seen = fastest((t) => (t < 0.5 ? 0 : t < 0.6 ? 2 : -0.5));
    expect(seen.most).toBeLessThan(25);
    expect(seen.end).toBeCloseTo(-0.5, 3);
  });

  it('a fast swing is left exactly as it is', () => {
    const swing = (t: number) => Math.sin(t * 15);
    expect(fastest(swing).most).toBeCloseTo(fastest(swing, false).most, 6);
  });
});

describe('a limp arm turning about its own length', () => {
  it('takes a moment, and leaves the elbow and the hand where they are', () => {
    const sh = new THREE.Object3D();
    const el = new THREE.Object3D();
    const hand = new THREE.Object3D();
    el.position.set(0, -0.2, 0);
    hand.position.set(0, -0.2, 0);
    sh.add(el);
    el.add(hand);
    const twist = createTwistEase([{ sh, el }]);
    const was = new THREE.Quaternion();
    for (let i = 0; i < 40; i++) {
      // The same bend all along; from the tenth picture on the upper arm is turned half way round.
      const half = i < 10 ? 0 : 3;
      const set = () => {
        sh.quaternion.setFromAxisAngle(X, 0.4).multiply(new THREE.Quaternion().setFromAxisAngle(Y, half));
        el.quaternion
          .setFromAxisAngle(Y, -half)
          .multiply(new THREE.Quaternion().setFromAxisAngle(X, -0.8))
          .multiply(new THREE.Quaternion().setFromAxisAngle(Y, half));
      };
      set();
      const at = hand.getWorldPosition(new THREE.Vector3());
      twist.apply(i * DT);
      expect(hand.getWorldPosition(new THREE.Vector3()).distanceTo(at)).toBeLessThan(1e-6);
      if (i) expect(sh.quaternion.angleTo(was) / DT).toBeLessThan(11.5);
      was.copy(sh.quaternion);
    }
    expect(sh.quaternion.angleTo(new THREE.Quaternion().setFromAxisAngle(X, 0.4).multiply(new THREE.Quaternion().setFromAxisAngle(Y, 3)))).toBeLessThan(1e-3); // prettier-ignore
  });
});
