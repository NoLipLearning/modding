import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DOG, RACCOON, type Stance } from '@ci/sim';
import { dogFall, dogRest, type DogHit } from '../src/render/dogFall';
import { readDog } from '../src/render/dogView';
import { Flop, FP, flopReader, flopSpec, type FlopPart, type FlopSpec } from '../src/render/flop';
import { dogMotion } from '../src/render/k9Motion';
import { LOOKS, joints } from '../src/render/raccoonMesh';
import { createRaccoonFlock } from '../src/render/raccoonRig';

const file = readFileSync(new URL('../public/models/k9.bin', import.meta.url));
const k9 = readDog(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
const flock = createRaccoonFlock(new THREE.Scene(), Object.values(LOOKS)[0]!, 2, [3.2, 3.2, 3.2]);
const PARTS: FlopPart[] = ['head', 'body', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'];
const BODIES: [string, FlopSpec, number, number][] = [
  ['raccoon', flock.spec, 1.12, 5.2],
  ['dog', flopSpec(dogRest(k9.head.joints)), 1.118, 6.5],
];
const startOf = (s: FlopSpec) => Float64Array.from(s.rest.flatMap((p) => p.toArray()));

describe.each(BODIES)('a %s that is hit', (_name, spec, size, hard) => {
  it('falls, stays in one piece and comes to rest on the ground, thirty times', () => {
    for (let n = 0; n < 30; n++) {
      const f = new Flop(spec, size, n * 77 + 5);
      f.start(startOf(spec), [Math.sin(n) * 3, 0, Math.cos(n) * 3]);
      f.hit(PARTS[n % 7]!, { x: Math.sin(n * 2.4), y: -0.1, z: Math.cos(n * 2.4) }, n % 2 ? hard : 2);
      let worst = 0;
      let i = 0;
      for (; i < 240 && !f.asleep; i++) {
        f.step(1 / 30, 0, 0);
        for (const [a, b, lo, hi, k] of spec.ties) {
          if (k < 0.9) continue;
          const d = Math.hypot(...[0, 1, 2].map((c) => f.p[a * 3 + c]! - f.p[b * 3 + c]!));
          worst = Math.max(worst, d - hi, lo - d);
        }
      }
      expect(f.asleep).toBe(true);
      expect(i).toBeLessThan(200);
      expect(worst).toBeLessThan(0.1);
      expect([...f.p].every(Number.isFinite)).toBe(true);
      // Lying down, not standing: the middle is on the ground, and nothing is under it.
      expect(f.middle(new THREE.Vector3()).y).toBeLessThan(0.24);
      for (let a = 0; a < f.p.length; a += 3) expect(f.p[a + 1]).toBeGreaterThan(0);
      const pose = flopReader(spec, new THREE.Vector3(0, 0.3, 0)).read(f.p);
      for (const m of [pose.hips, pose.chest, pose.head, ...pose.upper, ...pose.lower])
        expect(m.elements.every(Number.isFinite)).toBe(true);
    }
  });
  it('goes head over heels when it is hit hard, and starts from the pose it was in', () => {
    const f = new Flop(spec, size, 3);
    f.start(startOf(spec), [0, 0, 0]);
    f.hit('body', { x: 0, y: 0, z: -1 }, hard);
    const before = [...f.p];
    f.step(1 / 120, 0, 0);
    expect(Math.max(...before.map((v, i) => Math.abs(v - f.p[i]!)))).toBeLessThan(0.2);
    let top = 0;
    let upside = false;
    for (let i = 0; i < 40; i++) {
      f.step(1 / 30, 0, 0);
      top = Math.max(top, f.middle(new THREE.Vector3()).y);
      upside ||= f.p[(FP.front + 2) * 3 + 1]! < f.p[(FP.front + 3) * 3 + 1]!;
    }
    expect(top).toBeGreaterThan(0.55);
    expect(upside).toBe(true);
  });
  it('tased, it shakes all over on the spot and never goes up in the air, thirty times', () => {
    for (let n = 0; n < 30; n++) {
      const f = new Flop(spec, size, n * 77 + 5);
      f.start(startOf(spec), [0, 0, 0]);
      const from = f.middle(new THREE.Vector3()).y;
      f.hit(PARTS[n % 7]!, { x: Math.sin(n), y: 0, z: Math.cos(n) }, 0.7, true);
      let top = 0;
      let shaken = 0;
      let still = 0;
      let was = [...f.p];
      for (let i = 0; i < 240 && !f.asleep; i++) {
        f.step(1 / 30, 0, 0);
        top = Math.max(top, f.middle(new THREE.Vector3()).y);
        const moved = f.p.reduce((a, v, k) => a + Math.abs(v - was[k]!), 0) / was.length;
        if (i > 18 && i < 42) shaken += moved / 23;
        if (i > 80 && i < 90) still += moved / 9;
        was = [...f.p];
      }
      expect(top).toBeLessThan(from + 0.15);
      expect(shaken).toBeGreaterThan(0.012);
      expect(still).toBeLessThan(0.002);
      expect(f.asleep).toBe(true);
    }
  });
});

/** How far a point is from the nearest capsule of its part (0: inside it), in the animal's own lengths. */
function outside(shape: (typeof DOG)['stand'], part: string, p: THREE.Vector3): number {
  const at = new THREE.Vector3();
  return Math.min(
    ...shape
      .filter(([n]) => n === part)
      .map(([, a, b, r]) => {
        const l = new THREE.Line3(new THREE.Vector3(...a), new THREE.Vector3(...b));
        return Math.max(0, l.closestPointToPoint(p, true, at).distanceTo(p) - r);
      }),
  );
}
const partOf = (i: number) =>
  i >= FP.tail
    ? 'tail'
    : i >= FP.paw
      ? `leg${i - FP.paw}`
      : i >= FP.knee
        ? `leg${i - FP.knee}`
        : i >= FP.skull
          ? 'head'
          : 'body';

describe('where the rules say an animal can be hit is where it is drawn', () => {
  const check = (points: ArrayLike<number>, shape: (typeof DOG)['stand']) => {
    const off: string[] = [];
    // The neck and the tail root belong to two parts each; the nose tip may stick out a little.
    for (let i = 0; i < points.length / 3; i++) {
      if (i === FP.front + 4 || i === FP.back + 4) continue;
      const d = outside(shape, partOf(i), new THREE.Vector3().fromArray(points as number[], i * 3));
      if (d > 0.05) off.push(`${partOf(i)}#${i} ${d.toFixed(2)}`);
    }
    return off;
  };
  it('the dog, on his feet', () => {
    expect(check(startOf(BODIES[1]![1]), DOG.stand)).toEqual([]);
  });
  it('the raccoon, on its feet', () => {
    expect(check(startOf(flock.spec), RACCOON.stand)).toEqual([]);
  });
  it('every stance has a head, a body and a tail', () => {
    for (const s of ['stand', 'sit', 'down'] satisfies Stance[])
      expect(new Set(DOG[s].map(([p]) => p))).toEqual(
        new Set(
          s === 'down' ? ['head', 'body', 'tail'] : ['head', 'body', 'tail', 'leg0', 'leg1', 'leg2', 'leg3'],
        ),
      );
    expect(joints(Object.values(LOOKS)[0]!).at.length).toBeGreaterThan(0);
  });
});

describe('the K9 in the picture', () => {
  const make = () => {
    const dog = dogMotion(k9.head.joints, k9.head.size * 1.3);
    return { dog, fall: dogFall(k9.head.joints, dog, k9.head.size * 1.3, k9.geos[0]!) };
  };
  const at = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0.7 };
  const hit = (t: number, part: DogHit['part'], dead: boolean): DogHit =>
    ({ t, type: 'k9Hit', by: 'gun', from: 'officer', dead, part, p: { x: 0.1, y: 0.4, z: 0 }, dir: { x: 1, y: 0, z: 0 } }); // prettier-ignore
  it('is knocked down, gets up again without a jump, and holds up the leg', () => {
    const { dog, fall } = make();
    let was: THREE.Vector3[] | null = null;
    let jump = 0;
    let fell = false;
    const names = ['pelvis', 'chest', 'head', 'fcL', 'hdR', 't2'];
    for (let i = 0; i < 200; i++) {
      const t = i / 60;
      if (i === 30) fall.hit(hit(t, 'leg1', false));
      const down = i >= 30 && i < 100;
      if (!fall.before(t, down, at, i === 0)) dog.step(1 / 60, { move: 'stand', hurt: fall.lame() });
      fall.after(t, 1 / 60, at, down);
      dog.root.position.set(fall.lying ? fall.from.x : at.x, 0, fall.lying ? fall.from.z : at.z);
      dog.root.rotation.y = fall.lying ? 0 : at.yaw;
      dog.root.updateMatrixWorld(true);
      const now = names.map((n) => dog.bone[n]!.getWorldPosition(new THREE.Vector3()));
      if (was && i > 5) now.forEach((p, k) => (jump = Math.max(jump, p.distanceTo(was![k]!))));
      was = now;
      fell ||= fall.lying && now[0]!.y < 0.25;
    }
    expect(fell).toBe(true);
    expect(fall.lying).toBe(false);
    // 0.2 m in a sixtieth of a second is 12 m/s: a thrown paw, not a cut.
    expect(jump).toBeLessThan(0.2);
    expect(fall.lame()).toBe(1);
    expect(fall.holes()).toHaveLength(1);
    expect(dog.bone.fcL!.position.y - dog.bone.fcR!.position.y).toBeGreaterThan(0.04);
  });
  it('has a hole for each round, forgets them for a new call, and takes them back in a rewind', () => {
    const { dog, fall } = make();
    dog.step(0.05, { move: 'stand' });
    fall.before(1, false, at, true);
    fall.hit(hit(1, 'body', false));
    fall.hit(hit(1, 'body', false));
    fall.hit(hit(1.1, 'head', true));
    expect(fall.holes()).toHaveLength(2);
    fall.before(1.2, false, at, false);
    fall.before(1.05, false, at, true);
    expect(fall.holes()).toHaveLength(1);
    fall.clear();
    expect(fall.holes()).toHaveLength(0);
  });
});
