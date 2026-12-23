import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { posed, type JointName } from '@ci/sim';
import { digitsLayout } from '../src/render/handRig';
import { HOLD_KINDS } from '../src/render/carryKit';
import { GRIPS } from '../src/render/grips';
import { createHumanView } from '../src/render/humanView';

/** What Eric saw in the game: a nozzle floating behind the wrist, and arms held out with the wrists crossed. */
const LOOK = { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618 };
const person = (sex: 'm' | 'f' = 'm') => createHumanView({ ...LOOK, sex }, new THREE.Group());
type Person = ReturnType<typeof person>;

/** Each finger is drawn as rings of this many points, then its nail. The first finger is digit 0, the thumb 4. */
const RING = 12;
const THUMB = 4;

/** Somebody holding `kind`, their fingers closed on it: where the drawn fingers are, and how far the thing is. */
function holding(kind: string, sex: 'm' | 'f' = 'm') {
  const h = person(sex);
  h.applyPose(posed({ arms: 'carry', hold: kind }, 0.5));
  const hand = h.pivots.handR!;
  const body = new Set<THREE.Object3D>();
  hand.traverse((o) => void body.add(o));
  h.carry.hold(kind);
  for (let i = 0; i < 60; i++) h.update(i / 30);
  h.root.updateMatrixWorld(true);
  const fingers = hand.getObjectByName('fingersR') as THREE.Mesh;
  expect(fingers.visible).toBe(true);

  const corner = (m: THREE.Mesh, i: number) =>
    new THREE.Vector3()
      .fromBufferAttribute(m.geometry.getAttribute('position'), i)
      .applyMatrix4(m.matrixWorld);
  const faces: THREE.Triangle[] = [];
  hand.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || body.has(o) || m === fingers) return;
    const { index } = m.geometry;
    const n = index?.count ?? m.geometry.getAttribute('position').count;
    const at = (i: number) => corner(m, index ? index.getX(i) : i);
    for (let i = 0; i < n; i += 3) faces.push(new THREE.Triangle(at(i), at(i + 1), at(i + 2)));
  });
  expect(faces.length).toBeGreaterThan(0);

  const { verts, nails } = digitsLayout(false);
  const each = verts / 5;
  const middle = (points: THREE.Vector3[]) =>
    points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
  /** The points of one finger without its nail, knuckle first. */
  const digit = (d: number) =>
    Array.from({ length: each }, (_, i) => d * each + i)
      .filter((i) => !nails[i])
      .map((i) => corner(fingers, i));
  const spot = new THREE.Vector3();
  return {
    /** The gap between the skin of a finger and the thing. */
    touch: (d: number) =>
      Math.min(
        ...digit(d)
          .slice(RING * 6)
          .map(away),
      ),
  };
  function away(p: THREE.Vector3): number {
    return Math.min(...faces.map((f) => f.closestPointToPoint(p, spot).distanceTo(p)));
  }
}

const settle = (h: Person, pose: readonly number[], folded: 'foldArms' | 'hugSelf') => {
  for (let i = 0; i < 60; i++)
    h.applyLivePose([...pose], {
      t: i / 30,
      x: 0,
      z: 0,
      yaw: 0,
      face: 'calm',
      voice: 0,
      lookAt: null,
      folded,
    } as never);
  h.root.updateMatrixWorld(true);
};

describe('holding things and folding arms', () => {
  // Eric, twice: "still doesn't look like they are [holding] things". A bucket hangs between both hands.
  const KINDS = HOLD_KINDS.filter((k) => k !== 'bucket');
  it.each(KINDS.flatMap((k) => [[k, 'm'] as const, [k, 'f'] as const]))(
    'the %s is in the hand (%s): the fingers and the thumb touch it',
    (kind, sex) => {
      expect(GRIPS[kind], 'give it a grip in grips.ts').toBeDefined();
      const h = holding(kind, sex);
      expect(h.touch(0)).toBeLessThan(0.01);
      expect(h.touch(THUMB)).toBeLessThan(0.03);
      // What a fist goes round, the next finger goes round too.
      if (GRIPS[kind]!.as === 'bar') expect(h.touch(1)).toBeLessThan(0.02);
    },
  );

  it.each(['foldArms', 'hugSelf'] as const)('%s: the forearms lie across the chest', (arms) => {
    const h = person();
    settle(h, posed({ arms }, 0.5), arms);
    const at = (n: JointName, y = 0) =>
      h.root.worldToLocal(h.pivots[n]!.localToWorld(new THREE.Vector3(0, y, 0)));
    for (const s of ['L', 'R'] as const) {
      const side = Math.sign(at(`shoulder${s}`).x);
      const elbow = at(`elbow${s}`);
      const tips = at(`hand${s}`, -0.2); // the pivot is the wrist
      // The elbow stays out by the ribs (it was pulled in, 14 cm from the middle)...
      expect(elbow.x * side).toBeGreaterThan(0.2);
      // ...the fingers get to the middle of the chest or past it...
      expect(tips.x * side).toBeLessThan(0.06);
      // ...and the forearm goes across more than it goes out in front.
      expect(Math.abs(tips.x - elbow.x)).toBeGreaterThan(1.2 * Math.abs(tips.z - elbow.z));
    }
  });
});
