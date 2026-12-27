import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { crewPose, posed, type JointName } from '@ci/sim';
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
  // The way the game holds it: a bag on its handles hangs beside the leg.
  h.applyPose(posed({ arms: GRIPS[kind]?.hangs ? 'free' : 'carry', hold: kind, busy: false }, 0.5));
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

const meshesIn = (o: THREE.Object3D) => {
  const all: THREE.Mesh[] = [];
  o.traverse((m) => void ((m as THREE.Mesh).isMesh && all.push(m as THREE.Mesh)));
  return all;
};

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

  // Eric, Dec 27: "items people hold and how they hold them". The left hand floated beside a long gun, and went
  // through the water in a bucket.
  describe('what takes two hands is in both', () => {
    const BUCKET = crewPose('bucketRun', 0.4);
    it.each(['shotgun', 'rifle', 'lmg', 'bucket'].flatMap((k) => [[k, 'm'] as const, [k, 'f'] as const]))(
      'the left hand is on the %s (%s)',
      (kind, sex) => {
        const h = person(sex);
        h.carry.hold(kind);
        for (let i = 0; i < 60; i++) {
          h.applyPose(kind === 'bucket' ? BUCKET : posed({ arms: 'free', hold: kind, busy: false }, 0.5));
          h.update(i / 30);
        }
        h.root.updateMatrixWorld(true);
        // A finger's width out from the palm, straight away from it: the thing is there.
        const { spot } = h.carry.inBoth()!;
        const palm = new THREE.Vector3(-0.03, -0.18, 0).applyMatrix4(h.pivots.handL!.matrixWorld);
        const near = Math.min(
          ...meshesIn(spot).map((m) => {
            const at = m.worldToLocal(palm.clone());
            m.geometry.computeBoundingBox();
            return m.geometry.boundingBox!.distanceToPoint(at) * m.getWorldScale(new THREE.Vector3()).x;
          }),
        );
        expect(near).toBeLessThan(0.03);
        // The wrist is where the arm ends: nothing was stretched.
        expect(h.pivots.handL!.position.length()).toBeCloseTo(0.209, 3);
      },
    );
    it('lets go when the arms are somewhere else', () => {
      const h = person();
      h.carry.hold('shotgun');
      const arms = posed({ arms: 'handsBack' }, 0.5);
      h.applyPose(arms);
      const was = h.pivots.shoulderL!.quaternion.clone();
      h.update(1);
      expect(h.pivots.shoulderL!.quaternion.angleTo(was)).toBeLessThan(1e-6);
    });
  });

  // Eric, Dec 23: "make sure animations fluid". Things used to pop in and out of the hand in one frame.
  describe('what is held never jumps', () => {
    const size = (h: Person) => {
      const box = new THREE.Box3();
      h.root.updateMatrixWorld(true);
      h.pivots.handR!.traverseVisible((o) => {
        if (o.name === 'spot') box.expandByObject(o);
      });
      return box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length();
    };
    /** How big it is, frame by frame, while `act` happens at frame 5. */
    const film = (h: Person, act: () => void) =>
      Array.from({ length: 30 }, (_, i) => {
        if (i === 5) act();
        h.update(1 + i / 60);
        return size(h);
      });
    it.each(HOLD_KINDS.filter((k) => k !== 'bucket'))('%s comes into the hand and leaves it', (kind) => {
      const h = person();
      h.applyPose(posed({ arms: 'carry' }, 0.5));
      const come = film(h, () => h.carry.hold(kind));
      const full = come.at(-1)!;
      expect(full).toBeGreaterThan(0.05);
      expect(come[4]).toBe(0);
      expect(come[5]!).toBeLessThan(full * 0.4);
      const gone = film(h, () => {});
      expect(gone.at(-1)!).toBeCloseTo(full, 2);
      h.carry.hold(undefined);
      h.update(1.52);
      expect(size(h)).toBeGreaterThan(0);
      for (let i = 0; i < 30; i++) h.update(1.52 + i / 60);
      expect(size(h)).toBe(0);
    });

    it('a phone going up to the ear stays the one phone and turns over', () => {
      const h = person();
      const spots = () => {
        const all: THREE.Object3D[] = [];
        h.pivots.handR!.traverseVisible((o) => void (o.name === 'spot' && all.push(o)));
        return all;
      };
      h.applyPose(posed({ arms: 'free' }, 0.5));
      h.carry.hold('phone');
      let was: THREE.Quaternion | undefined;
      for (let i = 0; i < 60; i++) {
        if (i === 20) h.carry.hold('phoneEar');
        h.update(1 + i / 60);
        const [spot, ...more] = spots();
        expect(more).toEqual([]);
        expect(spot!.scale.x).toBeGreaterThan(0.9);
        if (was) expect(spot!.quaternion.angleTo(was)).toBeLessThan(0.3);
        was = spot!.quaternion.clone();
      }
    });

    it('a grocery bag hangs straight down, whatever the hand does, and swings', () => {
      const h = person();
      h.carry.hold('foodBag');
      const lean = () => {
        let spot: THREE.Object3D;
        h.pivots.handR!.traverseVisible((o) => void (o.name === 'spot' && (spot = o)));
        h.root.updateMatrixWorld(true);
        const up = new THREE.Vector3(0, 1, 0).transformDirection(spot!.matrixWorld);
        return up.angleTo(new THREE.Vector3(0, 1, 0));
      };
      for (const arms of ['free', 'carry'] as const) {
        h.applyPose(posed({ arms, hold: 'foodBag' }, 0.5));
        for (let i = 0; i < 300; i++) h.update(i / 60);
        expect(lean()).toBeLessThan(0.05);
      }
      // Off they go, and stop.
      let most = 0;
      for (let i = 0; i < 300; i++) {
        h.root.position.z = Math.min(1, i / 60) * 1.4;
        h.update(5 + i / 60);
        most = Math.max(most, lean());
      }
      expect(most).toBeGreaterThan(0.1);
      expect(most).toBeLessThan(1.2);
      expect(lean()).toBeLessThan(0.05);
    });
  });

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
