import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { posed, type JointName } from '@ci/sim';
import { digitsLayout } from '../src/render/handRig';
import { createHumanView } from '../src/render/humanView';

/** What Eric saw in the game: a nozzle floating behind the wrist, and arms held out with the wrists crossed. */
const LOOK = { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618 };
const person = () => createHumanView(LOOK, new THREE.Group());
type Person = ReturnType<typeof person>;

/** Each finger is drawn as rings of this many points, then its nail. The first finger is digit 0, the thumb 4. */
const RING = 12;
const THUMB = 4;

/** Somebody holding `kind`, their fingers closed on it: where the drawn fingers are, and how far the thing is. */
function holding(kind: string) {
  const h = person();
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
    /** From the end of a finger to the thing's surface. */
    tip: (d: number) => away(middle(digit(d).slice(-RING))),
    /** From the middle of the four curled fingers to the thing's surface. */
    fist: () => away(middle([0, 1, 2, 3].flatMap(digit))),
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
  it.each(['nozzle', 'glass', 'cup'])('the %s is inside the closed fist', (kind) => {
    // Beside the wrist, as it was, it was 3.7 cm or more from the curled fingers.
    expect(holding(kind).fist()).toBeLessThan(0.028);
  });

  it.each(['ticket', 'insurance', 'licence', 'ticketBook'])(
    'the %s is between the first finger and the thumb',
    (kind) => {
      const h = holding(kind);
      // Against the back of the hand, as they were, both fingertips are 6 cm or more away.
      expect(h.tip(0)).toBeLessThan(0.05);
      expect(h.tip(THUMB)).toBeLessThan(0.07);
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
